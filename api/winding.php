<?php
// ================================================================
// api/winding.php — CRUD API untuk Material Winding Motor
// GET    ?action=jobs             → list semua job
// GET    ?action=job&id=N         → detail job + items
// GET    ?action=materials        → master material (untuk dropdown)
// GET    ?action=next_no          → generate nomor job berikutnya
// POST   body{action:'save_job'}  → simpan/update job + items sekaligus
// DELETE ?action=job&id=N         → hapus job
// ================================================================

require_once __DIR__ . '/config.php';
$db     = getDB();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? ($_POST['action'] ?? '');
$id     = isset($_GET['id']) ? (int)$_GET['id'] : null;

// ─── GET ─────────────────────────────────────────────────────

if ($method === 'GET') {

    // List semua job dengan filter
    if ($action === 'jobs') {
        $where = []; $params = [];
        $deptId = getDeptId();
        if ($deptId) { $where[] = 'j.dept_id=?'; $params[] = $deptId; }
        if (!empty($_GET['status'])) { $where[] = 'j.status=?'; $params[] = $_GET['status']; }
        if (!empty($_GET['search'])) {
            $where[] = '(j.no_job LIKE ? OR j.nama_motor LIKE ? OR j.teknisi LIKE ?)';
            $s = '%'.$_GET['search'].'%'; $params[] = $s; $params[] = $s; $params[] = $s;
        }
        $sql = "SELECT j.id, j.no_job, j.nama_motor, j.id_motor_ext,
                       COALESCE(m.id_motor, j.id_motor_ext) motor_label,
                       j.tgl_masuk, j.tgl_selesai, j.teknisi,
                       j.status, j.total_biaya, j.keterangan,
                       COUNT(wi.id) item_count
                FROM winding_job j
                LEFT JOIN motor m ON m.id = j.motor_id
                LEFT JOIN winding_item wi ON wi.job_id = j.id
                ".($where ? 'WHERE '.implode(' AND ',$where) : '')."
                GROUP BY j.id ORDER BY j.created_at DESC";
        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        jsonResponse(true, $stmt->fetchAll());
    }

    // Detail job + semua item
    if ($action === 'job' && $id) {
        $stmt = $db->prepare("
            SELECT j.*, COALESCE(m.id_motor, j.id_motor_ext) motor_label
            FROM winding_job j LEFT JOIN motor m ON m.id = j.motor_id WHERE j.id=?");
        $stmt->execute([$id]);
        $job = $stmt->fetch();
        if (!$job) jsonResponse(false, null, 'Job tidak ditemukan', 404);

        $items = $db->prepare("
            SELECT wi.*, COALESCE(r.nama, wi.nama_custom) nama_display, r.satuan ref_satuan
            FROM winding_item wi
            LEFT JOIN ref_material_winding r ON r.id = wi.material_id
            WHERE wi.job_id = ? ORDER BY wi.urutan, wi.id");
        $items->execute([$id]);
        $job['items'] = $items->fetchAll();
        jsonResponse(true, $job);
    }

    // Master material aktif (untuk dropdown dan tabel winding)
    if ($action === 'materials') {
        $rows = $db->query("
            SELECT id, nama, satuan, harga_satuan, keterangan, aktif, urutan
            FROM ref_material_winding ORDER BY urutan, nama")->fetchAll();
        jsonResponse(true, $rows);
    }

    // Nomor job otomatis
    if ($action === 'next_no') {
        $yr     = date('Y');
        $deptId = getDeptId();
        if ($deptId) {
            $stmt = $db->prepare("SELECT COUNT(*) c FROM winding_job WHERE YEAR(tgl_masuk)=? AND dept_id=?");
            $stmt->execute([$yr, $deptId]);
        } else {
            $stmt = $db->prepare("SELECT COUNT(*) c FROM winding_job WHERE YEAR(tgl_masuk)=?");
            $stmt->execute([$yr]);
        }
        $n = (int)$stmt->fetch()['c'] + 1;
        jsonResponse(true, ['no_job' => sprintf('WND-%s-%03d', $yr, $n)]);
    }

    // Summary statistik
    if ($action === 'summary') {
        $deptId = getDeptId();
        $where  = $deptId ? "WHERE dept_id=$deptId" : "";
        $row = $db->query("
            SELECT COUNT(*) total_job,
              SUM(CASE WHEN status='Proses'  THEN 1 ELSE 0 END) on_progress,
              SUM(CASE WHEN status='Selesai' THEN 1 ELSE 0 END) selesai,
              SUM(CASE WHEN status='Draft'   THEN 1 ELSE 0 END) draft,
              SUM(total_biaya) total_nilai
            FROM winding_job $where")->fetch();
        jsonResponse(true, $row);
    }

    jsonResponse(false, null, 'Action tidak dikenal', 400);
}

// ─── POST (save job + items dalam 1 transaksi) ─────────────────

if ($method === 'POST') {
    $body = json_decode(file_get_contents('php://input'), true) ?? [];
    $act  = $body['action'] ?? $action;

    // ── Simpan/Update Job lengkap ──────────────────────────────
    if ($act === 'save_job') {
        $required = ['no_job','tgl_masuk'];
        foreach ($required as $f) {
            if (empty($body[$f])) jsonResponse(false, null, "Field '$f' wajib diisi", 400);
        }

        $jobId  = isset($body['id']) ? (int)$body['id'] : null;
        $items  = $body['items'] ?? [];

        // Hitung total dari items
        $total = 0;
        foreach ($items as $it) {
            $total += (int)round((float)($it['qty']??0) * (int)($it['harga_satuan']??0));
        }

        $db->beginTransaction();
        try {
            if ($jobId) {
                // Update header
                $stmt = $db->prepare("UPDATE winding_job SET
                    no_job=?,motor_id=?,id_motor_ext=?,nama_motor=?,tgl_masuk=?,
                    tgl_selesai=?,teknisi=?,keterangan=?,status=?,total_biaya=?
                    WHERE id=?");
                $stmt->execute([
                    $body['no_job'],
                    $body['motor_id']   ? (int)$body['motor_id'] : null,
                    $body['id_motor_ext'] ?? null,
                    $body['nama_motor'] ?? null,
                    $body['tgl_masuk'],
                    $body['tgl_selesai'] ?: null,
                    $body['teknisi']    ?? null,
                    $body['keterangan'] ?? null,
                    $body['status']     ?? 'Draft',
                    $total,
                    $jobId,
                ]);
                // Hapus items lama lalu insert ulang
                $db->prepare("DELETE FROM winding_item WHERE job_id=?")->execute([$jobId]);
            } else {
                // Cek duplikat no_job
                $chk = $db->prepare("SELECT id FROM winding_job WHERE no_job=?");
                $chk->execute([$body['no_job']]);
                if ($chk->fetch()) {
                    $db->rollBack();
                    jsonResponse(false, null, "No. job '{$body['no_job']}' sudah ada", 409);
                }
                $deptId = getDeptId();
                // Insert header
                $stmt = $db->prepare("INSERT INTO winding_job
                    (no_job,motor_id,id_motor_ext,nama_motor,tgl_masuk,tgl_selesai,teknisi,keterangan,status,total_biaya,dept_id)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?)");
                $stmt->execute([
                    $body['no_job'],
                    $body['motor_id']    ? (int)$body['motor_id'] : null,
                    $body['id_motor_ext'] ?? null,
                    $body['nama_motor']  ?? null,
                    $body['tgl_masuk'],
                    $body['tgl_selesai'] ?: null,
                    $body['teknisi']     ?? null,
                    $body['keterangan']  ?? null,
                    $body['status']      ?? 'Draft',
                    $total,
                    $deptId ?: null,
                ]);
                $jobId = (int)$db->lastInsertId();
            }

            // Insert items
            $stmtItem = $db->prepare("INSERT INTO winding_item
                (job_id,material_id,nama_custom,satuan,qty,harga_satuan,urutan)
                VALUES (?,?,?,?,?,?,?)");
            foreach ($items as $i => $it) {
                $qty = (float)($it['qty'] ?? 0);
                if ($qty <= 0) continue;
                $stmtItem->execute([
                    $jobId,
                    $it['material_id'] ? (int)$it['material_id'] : null,
                    $it['nama_custom'] ?? null,
                    $it['satuan']      ?? 'pcs',
                    $qty,
                    (int)($it['harga_satuan'] ?? 0),
                    $i,
                ]);
            }

            $db->commit();
            jsonResponse(true, ['id' => $jobId, 'total_biaya' => $total],
                $body['id'] ? 'Job berhasil diperbarui' : 'Job berhasil disimpan', 201);

        } catch (Exception $e) {
            $db->rollBack();
            jsonResponse(false, null, 'Error: ' . $e->getMessage(), 500);
        }
    }

    jsonResponse(false, null, 'Action tidak dikenal', 400);
}

// ─── DELETE ───────────────────────────────────────────────────

if ($method === 'DELETE') {
    if (!$id) jsonResponse(false, null, 'ID diperlukan', 400);
    $stmt = $db->prepare("SELECT no_job FROM winding_job WHERE id=?");
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) jsonResponse(false, null, 'Job tidak ditemukan', 404);
    $db->prepare("DELETE FROM winding_job WHERE id=?")->execute([$id]);
    jsonResponse(true, null, "Job {$row['no_job']} berhasil dihapus");
}

jsonResponse(false, null, 'Method tidak didukung', 405);
