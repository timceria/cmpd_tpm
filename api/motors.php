<?php
// ================================================================
// api/motors.php — CRUD API untuk data motor
// Endpoint: GET|POST /api/motors.php
//           GET|PUT|DELETE /api/motors.php?id=N
// ================================================================

require_once __DIR__ . '/config.php';

$db     = getDB();
$method = $_SERVER['REQUEST_METHOD'];
$id     = isset($_GET['id']) ? (int)$_GET['id'] : null;

// ─── GET: list atau single ────────────────────────────────────
if ($method === 'GET') {
    // Dashboard summary
    if (isset($_GET['summary'])) {
        $deptId = getDeptId(); $deptCond = $deptId ? "AND dept_id=$deptId" : "";
        $row = $db->query("
            SELECT
              COUNT(*) total_motor,
              SUM(CASE WHEN ket_asal <> 'Normal' THEN 1 ELSE 0 END) total_kasus,
              SUM(cm_total_cost)  total_cm,
              SUM(pdm_total_cost) total_pdm,
              SUM(saving_rp)      total_saving,
              ROUND(AVG(saving_pct),2) avg_saving_pct,
              SUM(daya_kw) total_kw
            FROM motor WHERE 1=1 $deptCond
        ")->fetch();
        jsonResponse(true, $row);
    }

    // Rekap per area
    if (isset($_GET['rekap_area'])) {
        $deptId   = getDeptId();
        $deptCond = $deptId ? "AND m.dept_id=$deptId" : "";
        $rows = $db->query("
            SELECT a.nama area,
              COUNT(CASE WHEN m.ket_asal <> 'Normal' THEN 1 END) kasus,
              ROUND(SUM(m.daya_kw),2) total_kw,
              SUM(m.cm_total_cost)  cm_total,
              SUM(m.pdm_total_cost) pdm_total,
              SUM(m.saving_rp)      saving,
              ROUND(SUM(m.saving_rp)/NULLIF(SUM(m.cm_total_cost),0)*100,2) saving_pct
            FROM motor m
            JOIN ref_area a ON a.id = m.area_id
            WHERE 1=1 $deptCond
            GROUP BY a.id, a.nama
            ORDER BY a.nama
        ")->fetchAll();
        jsonResponse(true, $rows);
    }

    // Rekap per kerusakan
    if (isset($_GET['rekap_kerusakan'])) {
        $deptId   = getDeptId();
        $deptCond = $deptId ? "AND m.dept_id=$deptId" : "";
        $rows = $db->query("
            SELECT
              m.ket_asal jenis,
              COUNT(*) kasus,
              SUM(m.cm_biaya_perbaikan)  cm_repair,
              SUM(m.cm_biaya_downtime)   cm_dt,
              SUM(m.cm_energy_loss_thn)  cm_el,
              SUM(m.cm_total_cost)       cm_total,
              SUM(m.pdm_biaya_intervensi) pdm_repair,
              SUM(m.pdm_biaya_downtime)  pdm_dt,
              SUM(m.pdm_energy_loss_thn) pdm_el,
              SUM(m.pdm_total_cost)      pdm_total,
              SUM(m.saving_rp)           saving,
              ROUND(SUM(m.saving_rp)/NULLIF(SUM(m.cm_total_cost),0)*100,2) saving_pct
            FROM motor m
            WHERE m.ket_asal <> 'Normal' $deptCond
            GROUP BY m.ket_asal
            ORDER BY saving DESC
        ")->fetchAll();
        jsonResponse(true, $rows);
    }

    // Action plan PdM
    if (isset($_GET['action_plan'])) {
        $deptId   = getDeptId();
        $deptCond = $deptId ? "AND m.dept_id=$deptId" : "";
        $rows = $db->query("
            SELECT m.id_motor, a.nama area, m.ket_asal jenis_kerusakan,
                   k.aksi_pdm, k.tools_sensor, k.frekuensi, k.prioritas,
                   m.saving_rp
            FROM motor m
            JOIN ref_area a ON a.id = m.area_id
            LEFT JOIN ref_kerusakan k ON k.nama = m.ket_asal
            WHERE m.ket_asal <> 'Normal' $deptCond
            ORDER BY FIELD(k.prioritas,'CRITICAL','HIGH','MEDIUM','LOW'), m.saving_rp DESC
        ")->fetchAll();
        jsonResponse(true, $rows);
    }

    // Chart data: CM vs PdM per area
    if (isset($_GET['chart_area'])) {
        $deptId = getDeptId(); $deptCond = $deptId ? "AND m.dept_id=$deptId" : "";
        $rows = $db->query("
            SELECT a.nama label,
              SUM(m.cm_total_cost)  cm,
              SUM(m.pdm_total_cost) pdm,
              SUM(m.saving_rp)      saving
            FROM motor m JOIN ref_area a ON a.id=m.area_id
            WHERE 1=1 $deptCond
            GROUP BY a.id,a.nama ORDER BY a.nama
        ")->fetchAll();
        jsonResponse(true, $rows);
    }

    // Chart data: distribusi kerusakan
    if (isset($_GET['chart_kerusakan'])) {
        $deptId = getDeptId();
        $cond   = "ket_asal <> 'Normal'" . ($deptId ? " AND dept_id=$deptId" : "");
        $rows = $db->query("
            SELECT ket_asal label, COUNT(*) jumlah, SUM(saving_rp) saving
            FROM motor WHERE $cond
            GROUP BY ket_asal ORDER BY jumlah DESC
        ")->fetchAll();
        jsonResponse(true, $rows);
    }

    // Activity log
    if (isset($_GET['log'])) {
        $deptId = getDeptId();
        $where  = $deptId ? "WHERE (l.dept_id=$deptId OR (l.dept_id IS NULL AND m.dept_id=$deptId))" : "";
        $rows = $db->query("
            SELECT l.*, m.id_motor FROM activity_log l
            LEFT JOIN motor m ON m.id = l.motor_id
            $where ORDER BY l.created_at DESC LIMIT 200
        ")->fetchAll();
        jsonResponse(true, $rows);
    }

    // Referensi dropdown (FATALITY)
    if (isset($_GET['ref'])) {
        $deptId = getDeptId();
        // $aWhere = $deptId ? "WHERE (a.dept_id=$deptId OR a.dept_id IS NULL)" : "";
        $areas   = $db->query("SELECT id,nama,kategori FROM ref_area $aWhere ORDER BY nama")->fetchAll();
        $tipes   = $db->query("SELECT id,nama FROM ref_tipe_mesin ORDER BY nama")->fetchAll();
        $ketList = $db->query("SELECT nama,prioritas FROM ref_kerusakan ORDER BY nama")->fetchAll();
        jsonResponse(true, compact('areas','tipes','ketList'));
    }

    // Single motor
    if ($id) {
        $stmt = $db->prepare("
            SELECT m.*, a.nama area_nama, a.kategori area_kategori,
                   t.nama tipe_mesin_nama,
                   k.aksi_pdm, k.tools_sensor, k.frekuensi, k.prioritas
            FROM motor m
            JOIN ref_area a ON a.id = m.area_id
            JOIN ref_tipe_mesin t ON t.id = m.tipe_mesin_id
            LEFT JOIN ref_kerusakan k ON k.nama = m.ket_asal
            WHERE m.id = ?
        ");
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) jsonResponse(false, null, 'Motor tidak ditemukan', 404);
        jsonResponse(true, $row);
    }

    // List semua motor (dengan filter)
    $where  = [];
    $params = [];

    if (!empty($_GET['area'])) {
        $where[] = 'a.id = ?';
        $params[] = (int)$_GET['area'];
    }
    if (!empty($_GET['ket'])) {
        $where[] = 'm.ket_asal = ?';
        $params[] = $_GET['ket'];
    }
    if (!empty($_GET['search'])) {
        $where[] = '(m.id_motor LIKE ? OR t.nama LIKE ?)';
        $s = '%' . $_GET['search'] . '%';
        $params[] = $s; $params[] = $s;
    }

    // Isolasi per dept
    $deptId = getDeptId();
    if ($deptId) { $where[] = 'm.dept_id=?'; $params[] = $deptId; }

    $sql = "
        SELECT m.id, m.id_motor, a.nama area_nama, t.nama tipe_mesin_nama,
               m.daya_kw, m.ket_asal, m.cm_total_cost, m.pdm_total_cost,
               m.saving_rp, m.saving_pct, m.updated_at, m.dept_id,
               k.prioritas
        FROM motor m
        JOIN ref_area a ON a.id = m.area_id
        JOIN ref_tipe_mesin t ON t.id = m.tipe_mesin_id
        LEFT JOIN ref_kerusakan k ON k.nama = m.ket_asal
    " . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . "
        ORDER BY a.nama, m.id_motor
    ";
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    $rows = $stmt->fetchAll();
    jsonResponse(true, $rows);
}

// ─── POST: tambah motor ───────────────────────────────────────
if ($method === 'POST') {
    $body = json_decode(file_get_contents('php://input'), true) ?? $_POST;

    // ── Preview kalkulasi biaya (tidak simpan ke DB) ───────────
    if (isset($_GET['preview'])) {
        $kw  = (float)($body['daya_kw']  ?? 0);
        $ket = $body['ket_asal'] ?? 'Normal';
        if ($kw <= 0 || $ket === 'Normal') {
            jsonResponse(true, array_fill_keys([
                'cm_biaya_perbaikan','cm_downtime_jam','cm_biaya_downtime',
                'cm_energy_loss_thn','cm_total_cost','pdm_biaya_intervensi',
                'pdm_downtime_jam','pdm_biaya_downtime','pdm_energy_loss_thn',
                'pdm_total_cost','saving_rp','saving_pct'
            ], 0));
        }
        $biaya = hitungBiaya($kw, $ket, $db);
        jsonResponse(true, $biaya);
    }

    $required = ['id_motor','area_id','tipe_mesin_id','daya_kw','ket_asal'];
    foreach ($required as $f) {
        if (empty($body[$f]) && $body[$f] !== 0)
            jsonResponse(false, null, "Field '$f' wajib diisi", 400);
    }

    $biaya = hitungBiaya((float)$body['daya_kw'], $body['ket_asal'], $db);

    $deptId = getDeptId() ?: ((int)($body['dept_id'] ?? 0)) ?: null;
    $stmt = $db->prepare("
        INSERT INTO motor
          (id_motor,area_id,tipe_mesin_id,daya_kw,ket_asal,cos_phi,catatan,dept_id,
           cm_biaya_perbaikan,cm_downtime_jam,cm_biaya_downtime,cm_energy_loss_thn,cm_total_cost,
           pdm_biaya_intervensi,pdm_downtime_jam,pdm_biaya_downtime,pdm_energy_loss_thn,pdm_total_cost,
           saving_rp,saving_pct)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ");
    $stmt->execute([
        trim($body['id_motor']),
        (int)$body['area_id'],
        (int)$body['tipe_mesin_id'],
        (float)$body['daya_kw'],
        $body['ket_asal'],
        (float)($body['cos_phi'] ?? 0.85),
        $body['catatan'] ?? null,
        $deptId,
        $biaya['cm_biaya_perbaikan'], $biaya['cm_downtime_jam'],
        $biaya['cm_biaya_downtime'],  $biaya['cm_energy_loss_thn'], $biaya['cm_total_cost'],
        $biaya['pdm_biaya_intervensi'],$biaya['pdm_downtime_jam'],
        $biaya['pdm_biaya_downtime'],  $biaya['pdm_energy_loss_thn'],$biaya['pdm_total_cost'],
        $biaya['saving_rp'], $biaya['saving_pct'],
    ]);
    $newId = (int)$db->lastInsertId();
    // Insert target jam ops otomatis saat motor baru ditambah
    if ($deptId) {
        $db->prepare("INSERT IGNORE INTO motor_jam_target (motor_id, sch_jam, ref_jam, periode, dept_id) VALUES (?,20750,250,'TAHUNAN',?)")
           ->execute([$newId, $deptId]);
    }
    logActivity($newId, 'CREATE', "Tambah motor {$body['id_motor']}", $db, $deptId);
    jsonResponse(true, ['id' => $newId] + $biaya, 'Motor berhasil ditambahkan', 201);
}

// ─── PUT: edit motor ──────────────────────────────────────────
if ($method === 'PUT') {
    if (!$id) jsonResponse(false, null, 'ID diperlukan', 400);
    $body = json_decode(file_get_contents('php://input'), true) ?? [];

    // Ambil data lama
    $old = $db->prepare("SELECT * FROM motor WHERE id=?");
    $old->execute([$id]);
    $prev = $old->fetch();
    if (!$prev) jsonResponse(false, null, 'Motor tidak ditemukan', 404);

    $kw  = isset($body['daya_kw'])   ? (float)$body['daya_kw']   : (float)$prev['daya_kw'];
    $ket = isset($body['ket_asal'])  ? $body['ket_asal']          : $prev['ket_asal'];

    $biaya = hitungBiaya($kw, $ket, $db);

    $fields = [
        'area_id'       => isset($body['area_id'])      ? (int)$body['area_id']      : $prev['area_id'],
        'tipe_mesin_id' => isset($body['tipe_mesin_id'])? (int)$body['tipe_mesin_id']: $prev['tipe_mesin_id'],
        'daya_kw'       => $kw,
        'ket_asal'      => $ket,
        'cos_phi'       => isset($body['cos_phi'])       ? (float)$body['cos_phi']    : $prev['cos_phi'],
        'catatan'       => $body['catatan'] ?? $prev['catatan'],
    ];
    $merged = array_merge($fields, $biaya);

    $set = implode(', ', array_map(fn($k) => "$k=?", array_keys($merged)));
    $stmt = $db->prepare("UPDATE motor SET $set WHERE id=?");
    $stmt->execute([...array_values($merged), $id]);

    logActivity($id, 'UPDATE', "Update motor {$prev['id_motor']}: ket_asal={$ket}", $db);
    jsonResponse(true, ['id' => $id] + $merged, 'Motor berhasil diperbarui');
}

// ─── DELETE: hapus motor ──────────────────────────────────────
if ($method === 'DELETE') {
    if (!$id) jsonResponse(false, null, 'ID diperlukan', 400);
    $stmt = $db->prepare("SELECT id_motor FROM motor WHERE id=?");
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) jsonResponse(false, null, 'Motor tidak ditemukan', 404);

    $db->prepare("DELETE FROM motor WHERE id=?")->execute([$id]);
    logActivity($id, 'DELETE', "Hapus motor {$row['id_motor']}", $db);
    jsonResponse(true, null, "Motor {$row['id_motor']} berhasil dihapus");
}

jsonResponse(false, null, 'Method tidak didukung', 405);
