<?php
// ================================================================
// api/material_perbaikan.php — CRUD API untuk Material Perbaikan
// Format berdasarkan Breakdown_SparePartJasa_Lengkap_2026
// GET    ?action=jobs             → list semua job perbaikan
// GET    ?action=job&id=N         → detail job + items
// GET    ?action=next_no          → generate nomor job berikutnya
// GET    ?action=summary          → statistik ringkas
// POST   body{action:'save_job'}  → simpan/update job + items
// DELETE ?action=job&id=N         → hapus job
// ================================================================

require_once __DIR__ . '/config.php';
$db     = getDB();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? ($_POST['action'] ?? '');
$id     = isset($_GET['id']) ? (int)$_GET['id'] : null;

// ─── GET ─────────────────────────────────────────────────────

if ($method === 'GET') {

    // List semua job perbaikan
    if ($action === 'jobs') {
        $where = []; $params = [];
        $deptId = getDeptId();
        if ($deptId) { $where[] = 'j.dept_id=?'; $params[] = $deptId; }
        if (!empty($_GET['status']))  { $where[] = 'j.status=?'; $params[] = $_GET['status']; }
        if (!empty($_GET['kondisi'])) { $where[] = 'j.kondisi=?'; $params[] = $_GET['kondisi']; }
        if (!empty($_GET['search'])) {
            $where[] = '(j.no_job LIKE ? OR j.nama_motor LIKE ? OR j.teknisi LIKE ? OR j.kondisi LIKE ?)';
            $s = '%'.$_GET['search'].'%';
            $params[] = $s; $params[] = $s; $params[] = $s; $params[] = $s;
        }
        $sql = "SELECT j.id, j.no_job, j.nama_motor, j.kondisi, j.daya_kw,
                       j.tgl_masuk, j.tgl_selesai, j.teknisi,
                       j.status, j.total_biaya, j.keterangan,
                       COUNT(pi.id) item_count
                FROM perbaikan_job j
                LEFT JOIN perbaikan_item pi ON pi.job_id = j.id
                ".($where ? 'WHERE '.implode(' AND ',$where) : '')."
                GROUP BY j.id ORDER BY j.created_at DESC";
        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        jsonResponse(true, $stmt->fetchAll());
    }

    // Detail job + items
    if ($action === 'job' && $id) {
        $stmt = $db->prepare("SELECT * FROM perbaikan_job WHERE id=?");
        $stmt->execute([$id]);
        $job = $stmt->fetch();
        if (!$job) jsonResponse(false, null, 'Job tidak ditemukan', 404);

        $items = $db->prepare("
            SELECT pi.*
            FROM perbaikan_item pi
            WHERE pi.job_id = ? ORDER BY pi.kategori, pi.urutan, pi.id");
        $items->execute([$id]);
        $job['items'] = $items->fetchAll();
        jsonResponse(true, $job);
    }

    // Nomor job otomatis
    if ($action === 'next_no') {
        $yr     = date('Y');
        $deptId = getDeptId();
        if ($deptId) {
            $stmt = $db->prepare("SELECT COUNT(*) c FROM perbaikan_job WHERE YEAR(tgl_masuk)=? AND dept_id=?");
            $stmt->execute([$yr, $deptId]);
        } else {
            $stmt = $db->prepare("SELECT COUNT(*) c FROM perbaikan_job WHERE YEAR(tgl_masuk)=?");
            $stmt->execute([$yr]);
        }
        $n = (int)$stmt->fetch()['c'] + 1;
        jsonResponse(true, ['no_job' => sprintf('PRB-%s-%03d', $yr, $n)]);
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
              SUM(total_biaya) total_nilai,
              SUM(CASE WHEN kategori_item='Spare Part' THEN total_biaya ELSE 0 END) total_sparepart,
              SUM(CASE WHEN kategori_item='Jasa'       THEN total_biaya ELSE 0 END) total_jasa,
              SUM(CASE WHEN kategori_item='Material'   THEN total_biaya ELSE 0 END) total_material
            FROM perbaikan_job $where")->fetch();
        jsonResponse(true, $row);
    }

    jsonResponse(false, null, 'Action tidak dikenal', 400);
}

// ─── POST ─────────────────────────────────────────────────────

if ($method === 'POST') {
    $body = json_decode(file_get_contents('php://input'), true) ?? [];
    $act  = $body['action'] ?? $action;

    if ($act === 'save_job') {
        $required = ['no_job','tgl_masuk'];
        foreach ($required as $f) {
            if (empty($body[$f])) jsonResponse(false, null, "Field '$f' wajib diisi", 400);
        }

        $jobId = isset($body['id']) ? (int)$body['id'] : null;
        $items = $body['items'] ?? [];

        // Hitung total & kategori dominan
        $total = 0; $catTotals = [];
        foreach ($items as $it) {
            $sub = (int)round((float)($it['qty']??0) * (int)($it['harga_satuan']??0));
            $total += $sub;
            $cat = $it['kategori'] ?? 'Material';
            $catTotals[$cat] = ($catTotals[$cat] ?? 0) + $sub;
        }
        arsort($catTotals);
        $kategoriDominan = key($catTotals) ?? 'Material';

        $db->beginTransaction();
        try {
            if ($jobId) {
                $stmt = $db->prepare("UPDATE perbaikan_job SET
                    no_job=?, nama_motor=?, kondisi=?, daya_kw=?, tgl_masuk=?,
                    tgl_selesai=?, teknisi=?, keterangan=?, status=?, total_biaya=?, kategori_item=?
                    WHERE id=?");
                $stmt->execute([
                    $body['no_job'],
                    $body['nama_motor']  ?? null,
                    $body['kondisi']     ?? null,
                    $body['daya_kw']     ? (float)$body['daya_kw'] : null,
                    $body['tgl_masuk'],
                    $body['tgl_selesai'] ?: null,
                    $body['teknisi']     ?? null,
                    $body['keterangan']  ?? null,
                    $body['status']      ?? 'Draft',
                    $total,
                    $kategoriDominan,
                    $jobId,
                ]);
                $db->prepare("DELETE FROM perbaikan_item WHERE job_id=?")->execute([$jobId]);
            } else {
                $chk = $db->prepare("SELECT id FROM perbaikan_job WHERE no_job=?");
                $chk->execute([$body['no_job']]);
                if ($chk->fetch()) {
                    $db->rollBack();
                    jsonResponse(false, null, "No. job '{$body['no_job']}' sudah ada", 409);
                }
                $deptId = getDeptId();
                $stmt = $db->prepare("INSERT INTO perbaikan_job
                    (no_job, nama_motor, kondisi, daya_kw, tgl_masuk, tgl_selesai, teknisi, keterangan, status, total_biaya, kategori_item, dept_id)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)");
                $stmt->execute([
                    $body['no_job'],
                    $body['nama_motor']  ?? null,
                    $body['kondisi']     ?? null,
                    $body['daya_kw']     ? (float)$body['daya_kw'] : null,
                    $body['tgl_masuk'],
                    $body['tgl_selesai'] ?: null,
                    $body['teknisi']     ?? null,
                    $body['keterangan']  ?? null,
                    $body['status']      ?? 'Draft',
                    $total,
                    $kategoriDominan,
                    $deptId ?: null,
                ]);
                $jobId = (int)$db->lastInsertId();
            }

            // Insert items
            $stmtItem = $db->prepare("INSERT INTO perbaikan_item
                (job_id, nama_item, qty, satuan, harga_satuan, subtotal, kategori, keterangan, urutan)
                VALUES (?,?,?,?,?,?,?,?,?)");
            foreach ($items as $i => $it) {
                $qty = (float)($it['qty'] ?? 0);
                if ($qty <= 0) continue;
                $sub = (int)round($qty * (int)($it['harga_satuan']??0));
                $stmtItem->execute([
                    $jobId,
                    $it['nama_item']     ?? '',
                    $qty,
                    $it['satuan']        ?? 'pcs',
                    (int)($it['harga_satuan'] ?? 0),
                    $sub,
                    $it['kategori']      ?? 'Material',
                    $it['keterangan']    ?? null,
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
    $stmt = $db->prepare("SELECT no_job FROM perbaikan_job WHERE id=?");
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) jsonResponse(false, null, 'Job tidak ditemukan', 404);
    $db->prepare("DELETE FROM perbaikan_job WHERE id=?")->execute([$id]);
    jsonResponse(true, null, "Job {$row['no_job']} berhasil dihapus");
}

jsonResponse(false, null, 'Method tidak didukung', 405);
