<?php
// ================================================================
// api/settings.php — CRUD API untuk:
//   Area, Tipe Mesin, Jenis Kerusakan (ref_kerusakan)
// ================================================================

require_once __DIR__ . '/config.php';

$db     = getDB();
$method = $_SERVER['REQUEST_METHOD'];
$entity = $_GET['entity'] ?? '';   // area | tipe | kerusakan
$id     = isset($_GET['id']) ? (int)$_GET['id'] : null;

// ─── GET ─────────────────────────────────────────────────────

if ($method === 'GET') {

    if ($entity === 'area') {
        $deptId = getDeptId();
        $where  = $deptId ? "WHERE a.dept_id=$deptId OR a.dept_id IS NULL" : "";
        $rows = $db->query("
            SELECT a.id, a.nama, a.kategori, a.dept_id,
                   COUNT(m.id) motor_count
            FROM ref_area a
            LEFT JOIN motor m ON m.area_id = a.id
            $where GROUP BY a.id, a.nama, a.kategori
            ORDER BY a.kategori, a.nama
        ")->fetchAll();
        jsonResponse(true, $rows);
    }

    if ($entity === 'tipe') {
        $rows = $db->query("
            SELECT t.id, t.nama,
                   COUNT(m.id) motor_count
            FROM ref_tipe_mesin t
            LEFT JOIN motor m ON m.tipe_mesin_id = t.id
            GROUP BY t.id, t.nama
            ORDER BY t.nama
        ")->fetchAll();
        jsonResponse(true, $rows);
    }

    if ($entity === 'kerusakan') {
        $rows = $db->query("
            SELECT k.*,
                   COUNT(m.id) motor_count
            FROM ref_kerusakan k
            LEFT JOIN motor m ON m.ket_asal = k.nama
            GROUP BY k.id
            ORDER BY k.nama
        ")->fetchAll();
        jsonResponse(true, $rows);
    }

    // Single kerusakan (untuk edit form)
    if ($entity === 'kerusakan_one' && $id) {
        $stmt = $db->prepare("SELECT * FROM ref_kerusakan WHERE id=?");
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        if (!$row) jsonResponse(false, null, 'Data tidak ditemukan', 404);
        jsonResponse(true, $row);
    }

    jsonResponse(false, null, 'Entity tidak dikenal', 400);
}

// ─── POST (tambah) ────────────────────────────────────────────

if ($method === 'POST') {
    $body = json_decode(file_get_contents('php://input'), true) ?? [];

    // ── Area ──────────────────────────────────────────────────
    if ($entity === 'area') {
        $nama = trim($body['nama'] ?? '');
        $kat  = $body['kategori'] ?? 'LAINNYA';
        if (!$nama) jsonResponse(false, null, 'Nama area wajib diisi', 400);

        // cek duplikat
        $deptId = getDeptId();
        $chk = $db->prepare("SELECT id FROM ref_area WHERE nama=? AND (dept_id=? OR dept_id IS NULL)");
        $chk->execute([$nama, $deptId]);
        if ($chk->fetch()) jsonResponse(false, null, "Area '$nama' sudah ada di departemen ini", 409);

        $db->prepare("INSERT INTO ref_area (nama, kategori, dept_id) VALUES (?,?,?)")
           ->execute([$nama, $kat, $deptId ?: null]);
        $newId = (int)$db->lastInsertId();
        jsonResponse(true, ['id' => $newId, 'nama' => $nama, 'kategori' => $kat], "Area '$nama' berhasil ditambahkan", 201);
    }

    // ── Tipe Mesin ────────────────────────────────────────────
    if ($entity === 'tipe') {
        $nama = trim($body['nama'] ?? '');
        if (!$nama) jsonResponse(false, null, 'Nama tipe mesin wajib diisi', 400);

        $chk = $db->prepare("SELECT id FROM ref_tipe_mesin WHERE nama=?");
        $chk->execute([$nama]);
        if ($chk->fetch()) jsonResponse(false, null, "Tipe '$nama' sudah ada", 409);

        $db->prepare("INSERT INTO ref_tipe_mesin (nama) VALUES (?)")->execute([$nama]);
        $newId = (int)$db->lastInsertId();
        jsonResponse(true, ['id' => $newId, 'nama' => $nama], "Tipe '$nama' berhasil ditambahkan", 201);
    }

    // ── Kerusakan ─────────────────────────────────────────────
    if ($entity === 'kerusakan') {
        $nama = trim($body['nama'] ?? '');
        if (!$nama) jsonResponse(false, null, 'Nama kerusakan wajib diisi', 400);

        $chk = $db->prepare("SELECT id FROM ref_kerusakan WHERE nama=?");
        $chk->execute([$nama]);
        if ($chk->fetch()) jsonResponse(false, null, "Kerusakan '$nama' sudah ada", 409);

        $stmt = $db->prepare("
            INSERT INTO ref_kerusakan
              (nama, loss_efisiensi, downtime_cm_jam, downtime_pdm_jam,
               biaya_cm_base, biaya_cm_perkw, biaya_pdm_base, biaya_pdm_perkw,
               aksi_pdm, tools_sensor, frekuensi, prioritas)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
        ");
        $stmt->execute([
            $nama,
            (float)($body['loss_efisiensi']  ?? 0),
            (int)  ($body['downtime_cm_jam'] ?? 0),
            (int)  ($body['downtime_pdm_jam']?? 0),
            (int)  ($body['biaya_cm_base']   ?? 0),
            (int)  ($body['biaya_cm_perkw']  ?? 0),
            (int)  ($body['biaya_pdm_base']  ?? 0),
            (int)  ($body['biaya_pdm_perkw'] ?? 0),
            $body['aksi_pdm']    ?? null,
            $body['tools_sensor']?? null,
            $body['frekuensi']   ?? null,
            $body['prioritas']   ?? 'MEDIUM',
        ]);
        $newId = (int)$db->lastInsertId();
        jsonResponse(true, ['id' => $newId], "Jenis kerusakan '$nama' berhasil ditambahkan", 201);
    }

    jsonResponse(false, null, 'Entity tidak dikenal', 400);
}

// ─── PUT (edit) ───────────────────────────────────────────────

if ($method === 'PUT') {
    if (!$id) jsonResponse(false, null, 'ID diperlukan', 400);
    $body = json_decode(file_get_contents('php://input'), true) ?? [];

    // ── Area ──────────────────────────────────────────────────
    if ($entity === 'area') {
        $nama = trim($body['nama'] ?? '');
        $kat  = $body['kategori'] ?? 'LAINNYA';
        if (!$nama) jsonResponse(false, null, 'Nama area wajib diisi', 400);

        $chk = $db->prepare("SELECT id FROM ref_area WHERE nama=? AND id<>?");
        $chk->execute([$nama, $id]);
        if ($chk->fetch()) jsonResponse(false, null, "Area '$nama' sudah ada", 409);

        $deptId = getDeptId();
        $db->prepare("UPDATE ref_area SET nama=?, kategori=?, dept_id=? WHERE id=?")
           ->execute([$nama, $kat, $deptId ?: null, $id]);
        jsonResponse(true, ['id' => $id], "Area berhasil diperbarui");
    }

    // ── Tipe Mesin ────────────────────────────────────────────
    if ($entity === 'tipe') {
        $nama = trim($body['nama'] ?? '');
        if (!$nama) jsonResponse(false, null, 'Nama tipe wajib diisi', 400);

        $chk = $db->prepare("SELECT id FROM ref_tipe_mesin WHERE nama=? AND id<>?");
        $chk->execute([$nama, $id]);
        if ($chk->fetch()) jsonResponse(false, null, "Tipe '$nama' sudah ada", 409);

        $db->prepare("UPDATE ref_tipe_mesin SET nama=? WHERE id=?")->execute([$nama, $id]);
        jsonResponse(true, ['id' => $id], "Tipe mesin berhasil diperbarui");
    }

    // ── Kerusakan ─────────────────────────────────────────────
    if ($entity === 'kerusakan') {
        $nama = trim($body['nama'] ?? '');
        if (!$nama) jsonResponse(false, null, 'Nama kerusakan wajib diisi', 400);

        $chk = $db->prepare("SELECT id FROM ref_kerusakan WHERE nama=? AND id<>?");
        $chk->execute([$nama, $id]);
        if ($chk->fetch()) jsonResponse(false, null, "Kerusakan '$nama' sudah ada", 409);

        $stmt = $db->prepare("
            UPDATE ref_kerusakan SET
              nama=?, loss_efisiensi=?, downtime_cm_jam=?, downtime_pdm_jam=?,
              biaya_cm_base=?, biaya_cm_perkw=?, biaya_pdm_base=?, biaya_pdm_perkw=?,
              aksi_pdm=?, tools_sensor=?, frekuensi=?, prioritas=?
            WHERE id=?
        ");
        $stmt->execute([
            $nama,
            (float)($body['loss_efisiensi']  ?? 0),
            (int)  ($body['downtime_cm_jam'] ?? 0),
            (int)  ($body['downtime_pdm_jam']?? 0),
            (int)  ($body['biaya_cm_base']   ?? 0),
            (int)  ($body['biaya_cm_perkw']  ?? 0),
            (int)  ($body['biaya_pdm_base']  ?? 0),
            (int)  ($body['biaya_pdm_perkw'] ?? 0),
            $body['aksi_pdm']    ?? null,
            $body['tools_sensor']?? null,
            $body['frekuensi']   ?? null,
            $body['prioritas']   ?? 'MEDIUM',
            $id,
        ]);

        // Recalculate semua motor yang pakai kerusakan ini
        $motors = $db->prepare("SELECT id, daya_kw FROM motor WHERE ket_asal=?");
        $motors->execute([$nama]);
        foreach ($motors->fetchAll() as $m) {
            $biaya = hitungBiaya((float)$m['daya_kw'], $nama, $db);
            $upd = $db->prepare("
                UPDATE motor SET
                  cm_biaya_perbaikan=?,cm_downtime_jam=?,cm_biaya_downtime=?,
                  cm_energy_loss_thn=?,cm_total_cost=?,
                  pdm_biaya_intervensi=?,pdm_downtime_jam=?,pdm_biaya_downtime=?,
                  pdm_energy_loss_thn=?,pdm_total_cost=?,
                  saving_rp=?,saving_pct=?
                WHERE id=?
            ");
            $upd->execute([
                $biaya['cm_biaya_perbaikan'], $biaya['cm_downtime_jam'],
                $biaya['cm_biaya_downtime'],  $biaya['cm_energy_loss_thn'], $biaya['cm_total_cost'],
                $biaya['pdm_biaya_intervensi'],$biaya['pdm_downtime_jam'],
                $biaya['pdm_biaya_downtime'],  $biaya['pdm_energy_loss_thn'],$biaya['pdm_total_cost'],
                $biaya['saving_rp'], $biaya['saving_pct'],
                $m['id'],
            ]);
        }

        jsonResponse(true, ['id' => $id, 'recalculated' => $motors->rowCount()],
            "Kerusakan diperbarui & biaya motor direcalculate");
    }

    jsonResponse(false, null, 'Entity tidak dikenal', 400);
}

// ─── DELETE ───────────────────────────────────────────────────

if ($method === 'DELETE') {
    if (!$id) jsonResponse(false, null, 'ID diperlukan', 400);

    if ($entity === 'area') {
        $chk = $db->prepare("SELECT COUNT(*) c FROM motor WHERE area_id=?");
        $chk->execute([$id]);
        if ($chk->fetch()['c'] > 0) jsonResponse(false, null, 'Area masih digunakan oleh motor. Pindahkan motor terlebih dahulu.', 409);
        $db->prepare("DELETE FROM ref_area WHERE id=?")->execute([$id]);
        jsonResponse(true, null, 'Area berhasil dihapus');
    }

    if ($entity === 'tipe') {
        $chk = $db->prepare("SELECT COUNT(*) c FROM motor WHERE tipe_mesin_id=?");
        $chk->execute([$id]);
        if ($chk->fetch()['c'] > 0) jsonResponse(false, null, 'Tipe mesin masih digunakan oleh motor.', 409);
        $db->prepare("DELETE FROM ref_tipe_mesin WHERE id=?")->execute([$id]);
        jsonResponse(true, null, 'Tipe mesin berhasil dihapus');
    }

    if ($entity === 'kerusakan') {
        $row = $db->prepare("SELECT nama FROM ref_kerusakan WHERE id=?");
        $row->execute([$id]);
        $r = $row->fetch();
        if (!$r) jsonResponse(false, null, 'Data tidak ditemukan', 404);
        $chk = $db->prepare("SELECT COUNT(*) c FROM motor WHERE ket_asal=?");
        $chk->execute([$r['nama']]);
        if ($chk->fetch()['c'] > 0) jsonResponse(false, null, "Kerusakan '{$r['nama']}' masih digunakan oleh motor.", 409);
        $db->prepare("DELETE FROM ref_kerusakan WHERE id=?")->execute([$id]);
        jsonResponse(true, null, 'Jenis kerusakan berhasil dihapus');
    }

    jsonResponse(false, null, 'Entity tidak dikenal', 400);
}

jsonResponse(false, null, 'Method tidak didukung', 405);

// ================================================================
// TAMBAHAN: entity=material (Material Winding)
// ================================================================
// Tambahkan blok-blok ini ke dalam masing-masing if($method===):
// Karena file menggunakan if/elseif bukan switch, cara termudah
// adalah append handler material di akhir sebelum baris jsonResponse terakhir.
// Namun karena file menggunakan exit() di jsonResponse, blok di bawah
// akan ditangkap oleh request sebelum sampai ke "Method tidak didukung".
// Solusi: file ini hanya meng-handle entity=material lewat file terpisah.
// Lihat: api/settings_material.php yang di-include di bawah.
