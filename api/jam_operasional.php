<?php
// ================================================================
// api/jam_operasional.php
// Endpoint untuk monitoring jam operasional mesin
//
// DARI NODE-RED (POST):
//   POST /api/jam_operasional.php?action=nodered
//   Body JSON: { "plc_tag":"M100", "motor_id":5, "status":1,
//               "timestamp":1234567890, "payload":{...} }
//
// DARI DASHBOARD (GET):
//   GET ?action=rekap          → rekap semua motor
//   GET ?action=rekap_area     → rekap per area
//   GET ?action=detail&id=N    → log sesi mesin
//   GET ?action=realtime       → status nyala/mati saat ini
//   GET ?action=summary        → KPI ringkasan
//   GET ?action=chart          → data chart 7 hari terakhir
//
// MANUAL (POST):
//   POST ?action=log_manual    → input manual jam
//   POST ?action=set_target    → set target jam motor
//   PUT  ?action=update_log&id=N → edit log
// DELETE ?action=del_log&id=N → hapus log
// ================================================================

require_once __DIR__ . '/config.php';
$db     = getDB();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$id     = isset($_GET['id']) ? (int)$_GET['id'] : null;

// ─── GET ─────────────────────────────────────────────────────

if ($method === 'GET') {

    // KPI Summary
    if ($action === 'summary') {
        $deptId  = getDeptId();
        // Filter area/dept_id di WHERE luar (kolom real)
        $where   = ['1=1']; $params = [];
        if ($deptId)               { $where[] = 'dept_id=?'; $params[] = $deptId; }
        if (!empty($_GET['area'])) { $where[] = 'area=?';    $params[] = $_GET['area']; }
        $whereClause = implode(' AND ', $where);
        // Filter ket pakai subquery — 'ket' computed column, tidak bisa WHERE langsung
        $ketFilter = '';
        if (!empty($_GET['ket'])) {
            $ketFilter = 'AND ket = ?';
            $params[] = $_GET['ket'];
        }
        $stmt = $db->prepare("
            SELECT
              COUNT(*)                                               total_motor,
              SUM(CASE WHEN ket='Over Target'   THEN 1 ELSE 0 END)  over_target,
              SUM(CASE WHEN ket='On Schedule'   THEN 1 ELSE 0 END)  on_schedule,
              SUM(CASE WHEN ket='Under Target'  THEN 1 ELSE 0 END)  under_target,
              SUM(CASE WHEN sedang_nyala > 0    THEN 1 ELSE 0 END)  sedang_nyala,
              ROUND(AVG(operasional_jam),1)                         avg_jam,
              ROUND(AVG(deviasi),1)                                 avg_deviasi
            FROM (
                SELECT * FROM v_jam_operasional WHERE $whereClause
            ) sub
            WHERE 1=1 $ketFilter
        ");
        $stmt->execute($params);
        $row = $stmt->fetch();
        jsonResponse(true, $row);
    }

    // Rekap semua motor
    if ($action === 'rekap') {
        $where = []; $params = [];
        $deptId = getDeptId();
        if ($deptId) { $where[] = 'dept_id=?'; $params[] = $deptId; }
        if (!empty($_GET['area']))   { $where[] = 'area=?';    $params[] = $_GET['area']; }
        if (!empty($_GET['search'])) {
            $where[] = '(id_motor LIKE ? OR area LIKE ? OR tipe_mesin LIKE ?)';
            $s = '%'.$_GET['search'].'%';
            $params[] = $s; $params[] = $s; $params[] = $s;
        }
        // Filter ket pakai subquery — 'ket' adalah computed column di view,
        // tidak bisa di-filter WHERE langsung di semua versi MySQL
        $ketFilter = '';
        if (!empty($_GET['ket'])) {
            $ketFilter = ' AND ket = ?';
            $params[] = $_GET['ket'];
        }
        $whereClause = $where ? 'WHERE '.implode(' AND ',$where) : '';
        $sql = "SELECT * FROM (SELECT * FROM v_jam_operasional $whereClause) sub
                WHERE 1=1 $ketFilter
                ORDER BY area, id_motor";
        $stmt = $db->prepare($sql);
        $stmt->execute($params);
        jsonResponse(true, $stmt->fetchAll());
    }

    // Rekap per area
    if ($action === 'rekap_area') {
        $deptId2 = getDeptId();
        $where2 = ['1=1']; $params2 = [];
        if ($deptId2) { $where2[] = 'dept_id=?'; $params2[] = $deptId2; }
        if (!empty($_GET['area'])) { $where2[] = 'area=?'; $params2[] = $_GET['area']; }
        // Catatan: filter ket TIDAK diterapkan ke WHERE luar di rekap_area
        // karena rekap per-area harus tetap menampilkan SEMUA motor di area tsb
        // dengan breakdown Over/On/Under per area (bukan filter exclude motor)
        // Filter ket hanya mempengaruhi highlight kolom mana yang ditonjolkan di frontend
        $whereSql2 = implode(' AND ', $where2);
        $stmt2 = $db->prepare("
            SELECT area,
              COUNT(*)                                              total_motor,
              SUM(CASE WHEN sedang_nyala>0   THEN 1 ELSE 0 END)   nyala,
              ROUND(AVG(operasional_jam),1)                        avg_jam,
              ROUND(AVG(sch_jam),0)                                avg_sch,
              ROUND(AVG(deviasi),1)                                avg_deviasi,
              SUM(CASE WHEN ket='Over Target'  THEN 1 ELSE 0 END)  over_t,
              SUM(CASE WHEN ket='On Schedule'  THEN 1 ELSE 0 END)  on_sch,
              SUM(CASE WHEN ket='Under Target' THEN 1 ELSE 0 END)  under_t
            FROM v_jam_operasional
            WHERE $whereSql2
            GROUP BY area ORDER BY area
        ");
        $stmt2->execute($params2);
        $rows = $stmt2->fetchAll();
        jsonResponse(true, $rows);
    }

    // Detail log sesi satu motor
    if ($action === 'detail' && $id) {
        $motor = $db->prepare("SELECT * FROM v_jam_operasional WHERE motor_id=?");
        $motor->execute([$id]);
        $info = $motor->fetch();
        if (!$info) jsonResponse(false, null, 'Motor tidak ditemukan', 404);

        $logs = $db->prepare("
            SELECT id, status, jam_nyala, jam_mati, durasi_menit,
                   sumber, plc_tag, created_at, nodered_ts
            FROM motor_jam_log WHERE motor_id=?
            ORDER BY COALESCE(jam_nyala, created_at) DESC LIMIT 200
        ");
        $logs->execute([$id]);
        $info['logs'] = $logs->fetchAll();

        // Target
        $target = $db->prepare("SELECT * FROM motor_jam_target WHERE motor_id=?");
        $target->execute([$id]);
        $info['target'] = $target->fetch() ?: ['sch_jam' => 20750, 'ref_jam' => 250, 'periode' => 'TAHUNAN'];

        jsonResponse(true, $info);
    }

    // Status realtime semua motor (nyala/mati saat ini)
    if ($action === 'realtime') {
        $rows = $db->query("
            SELECT v.motor_id, v.id_motor, v.area, v.tipe_mesin,
                   v.sedang_nyala,
                   jl.plc_tag, jl.jam_nyala, jl.created_at last_signal,
                   TIMESTAMPDIFF(MINUTE, jl.jam_nyala, NOW()) menit_nyala
            FROM v_jam_operasional v
            LEFT JOIN motor_jam_log jl ON jl.id = (
                SELECT id FROM motor_jam_log
                WHERE motor_id = v.motor_id
                ORDER BY created_at DESC LIMIT 1
            )
            ORDER BY v.sedang_nyala DESC, v.area, v.id_motor
        ")->fetchAll();
        jsonResponse(true, $rows);
    }

    // Data chart 7 hari terakhir (jam operasional per hari)
    if ($action === 'chart') {
        $mid = $id;
        if ($mid) {
            $rows = $db->prepare("
                SELECT DATE(jam_nyala) tgl,
                       ROUND(SUM(durasi_menit)/60.0,2) jam_operasi
                FROM motor_jam_log
                WHERE motor_id=? AND jam_nyala >= DATE_SUB(NOW(), INTERVAL 30 DAY)
                  AND durasi_menit IS NOT NULL
                GROUP BY DATE(jam_nyala) ORDER BY tgl
            ");
            $rows->execute([$mid]);
        } else {
            $rows = $db->query("
                SELECT DATE(jam_nyala) tgl,
                       ROUND(SUM(durasi_menit)/60.0,2) jam_operasi,
                       COUNT(DISTINCT motor_id) motor_aktif
                FROM motor_jam_log
                WHERE jam_nyala >= DATE_SUB(NOW(), INTERVAL 30 DAY)
                  AND durasi_menit IS NOT NULL
                GROUP BY DATE(jam_nyala) ORDER BY tgl
            ");
        }
        jsonResponse(true, $rows->fetchAll());
    }

    // Dropdown filter area
    if ($action === 'areas') {
        $aD = getDeptId(); $aCond = $aD ? "AND dept_id=$aD" : "";
        $rows = $db->query("SELECT DISTINCT area FROM v_jam_operasional WHERE 1=1 $aCond ORDER BY area")->fetchAll();
        jsonResponse(true, array_column($rows, 'area'));
    }

    jsonResponse(false, null, 'Action tidak dikenal', 400);
}

// ─── POST ────────────────────────────────────────────────────

if ($method === 'POST') {
    $body = json_decode(file_get_contents('php://input'), true) ?? [];

    // ── Penerima data dari Node-RED ──────────────────────────
    // Node-RED mengirim: { plc_tag, motor_id, status, timestamp }
    // Atau bisa juga array untuk batch: [{ ... }, { ... }]
    if ($action === 'nodered') {
        // Support batch (array) atau single object
        $records = isset($body[0]) ? $body : [$body];
        $inserted = 0; $errors = [];

        $stmt = $db->prepare("
            INSERT INTO motor_jam_log
              (motor_id, plc_tag, status, jam_nyala, jam_mati, sumber, nodered_ts, payload_raw)
            VALUES (?,?,?,?,?,?,?,?)
        ");

        foreach ($records as $rec) {
            // Resolusi motor_id dari plc_tag jika tidak ada motor_id
            $motorId = (int)($rec['motor_id'] ?? 0);
            if (!$motorId && !empty($rec['plc_tag'])) {
                $r = $db->prepare("SELECT motor_id FROM motor_jam_target jt
                    JOIN motor m ON m.id=jt.motor_id WHERE m.id_motor=? LIMIT 1");
                $r->execute([$rec['plc_tag']]);
                $found = $r->fetch();
                if ($found) $motorId = (int)$found['motor_id'];
            }
            if (!$motorId) { $errors[] = "motor_id tidak ditemukan untuk: ".json_encode($rec); continue; }

            $status   = isset($rec['status']) ? (int)(bool)$rec['status'] : 0;
            $ts       = isset($rec['timestamp']) ? (int)$rec['timestamp'] : time();
            $dt       = date('Y-m-d H:i:s', $ts);

            // Jika status=1 (nyala): buka sesi baru
            if ($status === 1) {
                $stmt->execute([$motorId, $rec['plc_tag']??null, 1, $dt, null,
                               'NODERED', $ts, json_encode($rec)]);
                $inserted++;
            } else {
                // Status=0 (mati): tutup sesi terakhir yang masih terbuka
                $open = $db->prepare("SELECT id FROM motor_jam_log
                    WHERE motor_id=? AND status=1 AND jam_mati IS NULL
                    ORDER BY jam_nyala DESC LIMIT 1");
                $open->execute([$motorId]);
                $openRec = $open->fetch();
                if ($openRec) {
                    $db->prepare("UPDATE motor_jam_log SET jam_mati=? WHERE id=?")
                       ->execute([$dt, $openRec['id']]);
                } else {
                    // Tidak ada sesi terbuka, buat record selesai
                    $stmt->execute([$motorId, $rec['plc_tag']??null, 0, null, $dt,
                                   'NODERED', $ts, json_encode($rec)]);
                }
                $inserted++;
            }
        }
        jsonResponse(true, ['inserted'=>$inserted,'errors'=>$errors],
            "$inserted record berhasil diproses");
    }

    // ── Input manual jam operasional ─────────────────────────
    if ($action === 'log_manual') {
        $motorId   = (int)($body['motor_id'] ?? 0);
        $jamNyala  = $body['jam_nyala']  ?? null;
        $jamMati   = $body['jam_mati']   ?? null;
        $jamTotal  = isset($body['jam_total']) ? (float)$body['jam_total'] : null;

        if (!$motorId) jsonResponse(false, null, 'motor_id wajib diisi', 400);

        // Jika hanya jam_total (langsung input total jam)
        if ($jamTotal !== null && !$jamNyala) {
            $jamMatiDt  = new DateTime();
            $jamNyalaDt = clone $jamMatiDt;
            $jamNyalaDt->sub(new DateInterval('PT' . round($jamTotal * 60) . 'M'));
            $jamNyala = $jamNyalaDt->format('Y-m-d H:i:s');
            $jamMati  = $jamMatiDt->format('Y-m-d H:i:s');
        }

        $db->prepare("INSERT INTO motor_jam_log
            (motor_id, status, jam_nyala, jam_mati, sumber)
            VALUES (?,1,?,?,'MANUAL')")
           ->execute([$motorId, $jamNyala, $jamMati]);

        jsonResponse(true, ['id' => (int)$db->lastInsertId()], 'Log manual berhasil ditambahkan', 201);
    }

    // ── Set target jam motor ──────────────────────────────────
    if ($action === 'set_target') {
        $motorId = (int)($body['motor_id'] ?? 0);
        $schJam  = (float)($body['sch_jam'] ?? 20750);
        $refJam  = (float)($body['ref_jam']  ?? 250);
        $periode = $body['periode'] ?? 'TAHUNAN';
        if (!$motorId) jsonResponse(false, null, 'motor_id wajib diisi', 400);

        $db->prepare("INSERT INTO motor_jam_target (motor_id, sch_jam, ref_jam, periode)
                      VALUES (?,?,?,?)
                      ON DUPLICATE KEY UPDATE sch_jam=?, ref_jam=?, periode=?")
           ->execute([$motorId, $schJam, $refJam, $periode, $schJam, $refJam, $periode]);

        jsonResponse(true, null, 'Target berhasil disimpan');
    }

    // ── Edit operasional jam langsung (update log IMPORT) ──────
    if ($action === 'edit_ops') {
        $motorId      = (int)($body['motor_id']       ?? 0);
        $opsJam       = (float)($body['operasional_jam'] ?? 0);
        $schJam       = (float)($body['sch_jam']       ?? 20750);
        $refJam       = (float)($body['ref_jam']        ?? 250);
        $lastUpdate   = $body['last_update'] ?? null;
        if (!$motorId) jsonResponse(false, null, 'motor_id wajib diisi', 400);

        // Update atau insert record IMPORT (1 per motor)
        $exist = $db->prepare("SELECT id FROM motor_jam_log WHERE motor_id=? AND sumber='IMPORT' LIMIT 1");
        $exist->execute([$motorId]);
        $row = $exist->fetch();

        $durMenit = (int)round($opsJam * 60);
        $jamMati  = $lastUpdate ?? date('Y-m-d H:i:s');
        $jamNyala = date('Y-m-d H:i:s', strtotime($jamMati) - ($durMenit * 60));

        if ($row) {
            $db->prepare("UPDATE motor_jam_log
                          SET jam_nyala=?, jam_mati=?, updated_at=NOW()
                          WHERE id=?")
               ->execute([$jamNyala, $jamMati, $row['id']]);
        } else {
            $db->prepare("INSERT INTO motor_jam_log (motor_id, status, jam_nyala, jam_mati, sumber)
                          VALUES (?,1,?,?,'IMPORT')")
               ->execute([$motorId, $jamNyala, $jamMati]);
        }

        // Update target sch_jam & ref_jam sekaligus
        $deptId = getDeptId() ?: (function() use ($db, $motorId) {
            $r = $db->prepare("SELECT dept_id FROM motor WHERE id=? LIMIT 1");
            $r->execute([$motorId]); $row = $r->fetch();
            return $row ? (int)$row['dept_id'] : null;
        })();
        $db->prepare("INSERT INTO motor_jam_target (motor_id, sch_jam, ref_jam, periode, dept_id)
                      VALUES (?,?,?,'TAHUNAN',?)
                      ON DUPLICATE KEY UPDATE sch_jam=?, ref_jam=?")
           ->execute([$motorId, $schJam, $refJam, $deptId, $schJam, $refJam]);

        jsonResponse(true, null, 'Data jam operasional berhasil diperbarui');
    }

    jsonResponse(false, null, 'Action tidak dikenal', 400);
}

// ─── PUT ─────────────────────────────────────────────────────

if ($method === 'PUT') {
    if (!$id) jsonResponse(false, null, 'ID log diperlukan', 400);
    $body = json_decode(file_get_contents('php://input'), true) ?? [];
    $db->prepare("UPDATE motor_jam_log SET jam_nyala=?, jam_mati=? WHERE id=?")
       ->execute([$body['jam_nyala'] ?? null, $body['jam_mati'] ?? null, $id]);
    jsonResponse(true, null, 'Log berhasil diperbarui');
}

// ─── DELETE ──────────────────────────────────────────────────

if ($method === 'DELETE') {
    if (!$id) jsonResponse(false, null, 'ID diperlukan', 400);
    $db->prepare("DELETE FROM motor_jam_log WHERE id=?")->execute([$id]);
    jsonResponse(true, null, 'Log berhasil dihapus');
}

jsonResponse(false, null, 'Method tidak didukung', 405);
