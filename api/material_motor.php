<?php
// ================================================================
// api/material_motor.php — CRUD Master Material Motor
// (Spare Part & Jasa yang digunakan untuk perbaikan motor)
// Format mirip ref_material_winding tapi untuk perbaikan/breakdown
// GET                  → list semua material motor
// POST                 → tambah material motor
// PUT  ?id=N           → update material motor
// DELETE ?id=N         → hapus material motor
// ================================================================

require_once __DIR__ . '/config.php';
$db     = getDB();
$method = $_SERVER['REQUEST_METHOD'];
$id     = isset($_GET['id']) ? (int)$_GET['id'] : null;

if ($method === 'GET') {
    $deptId = getDeptId();
    $where  = $deptId ? "WHERE dept_id=$deptId OR dept_id IS NULL" : "";
    $rows = $db->query("
        SELECT id, nama, satuan, harga_satuan, kategori, keterangan, aktif, urutan, dept_id
        FROM ref_material_motor $where ORDER BY kategori, urutan, nama")->fetchAll();
    jsonResponse(true, $rows);
}

if ($method === 'POST') {
    $body = json_decode(file_get_contents('php://input'), true) ?? [];
    $nama = trim($body['nama'] ?? '');
    if (!$nama) jsonResponse(false, null, 'Nama material wajib diisi', 400);

    $maxUrutan = $db->query("SELECT COALESCE(MAX(urutan),0)+1 FROM ref_material_motor")->fetchColumn();
    $deptId = getDeptId();
    $stmt = $db->prepare("INSERT INTO ref_material_motor
        (nama, satuan, harga_satuan, kategori, keterangan, aktif, urutan, dept_id) VALUES (?,?,?,?,?,?,?,?)");
    $stmt->execute([
        $nama,
        $body['satuan']       ?? 'pcs',
        (int)($body['harga_satuan'] ?? 0),
        $body['kategori']     ?? 'Spare Part',
        $body['keterangan']   ?? null,
        isset($body['aktif'])  ? (int)$body['aktif'] : 1,
        (int)($body['urutan'] ?? $maxUrutan),
        $deptId ?: null,
    ]);
    jsonResponse(true, ['id' => (int)$db->lastInsertId()], "Material '$nama' berhasil ditambahkan", 201);
}

if ($method === 'PUT') {
    if (!$id) jsonResponse(false, null, 'ID diperlukan', 400);
    $body = json_decode(file_get_contents('php://input'), true) ?? [];
    $nama = trim($body['nama'] ?? '');
    if (!$nama) jsonResponse(false, null, 'Nama material wajib diisi', 400);

    $stmt = $db->prepare("UPDATE ref_material_motor SET
        nama=?, satuan=?, harga_satuan=?, kategori=?, keterangan=?, aktif=?, urutan=?
        WHERE id=?");
    $stmt->execute([
        $nama,
        $body['satuan']       ?? 'pcs',
        (int)($body['harga_satuan'] ?? 0),
        $body['kategori']     ?? 'Spare Part',
        $body['keterangan']   ?? null,
        isset($body['aktif'])  ? (int)$body['aktif'] : 1,
        (int)($body['urutan'] ?? 0),
        $id,
    ]);
    jsonResponse(true, ['id' => $id], 'Material berhasil diperbarui');
}

if ($method === 'DELETE') {
    if (!$id) jsonResponse(false, null, 'ID diperlukan', 400);
    $chk = $db->prepare("SELECT COUNT(*) c FROM perbaikan_item WHERE nama_item=(SELECT nama FROM ref_material_motor WHERE id=?)");
    $chk->execute([$id]);
    // Soft check: just delete, perbaikan_item stores nama as string
    $db->prepare("DELETE FROM ref_material_motor WHERE id=?")->execute([$id]);
    jsonResponse(true, null, 'Material berhasil dihapus');
}

jsonResponse(false, null, 'Method tidak didukung', 405);
