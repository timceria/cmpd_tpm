<?php
// ================================================================
// api/settings_material.php — CRUD Master Material Winding
// Dipanggil via settings.php dengan ?entity=material
// ATAU langsung dari JS sebagai endpoint mandiri
// ================================================================

require_once __DIR__ . '/config.php';
$db     = getDB();
$method = $_SERVER['REQUEST_METHOD'];
$id     = isset($_GET['id']) ? (int)$_GET['id'] : null;

if ($method === 'GET') {
    $deptId = getDeptId();
    $where  = $deptId ? "WHERE dept_id=$deptId OR dept_id IS NULL" : "";
    $rows = $db->query("
        SELECT id, nama, satuan, harga_satuan, keterangan, aktif, urutan, dept_id
        FROM ref_material_winding $where ORDER BY urutan, nama")->fetchAll();
    jsonResponse(true, $rows);
}

if ($method === 'POST') {
    $body = json_decode(file_get_contents('php://input'), true) ?? [];
    $nama = trim($body['nama'] ?? '');
    if (!$nama) jsonResponse(false, null, 'Nama material wajib diisi', 400);

    $maxUrutan = $db->query("SELECT COALESCE(MAX(urutan),0)+1 FROM ref_material_winding")->fetchColumn();
    $deptId = getDeptId();
    $stmt = $db->prepare("INSERT INTO ref_material_winding
        (nama, satuan, harga_satuan, keterangan, aktif, urutan, dept_id) VALUES (?,?,?,?,?,?,?)");
    $stmt->execute([
        $nama,
        $body['satuan']       ?? 'pcs',
        (int)($body['harga_satuan'] ?? 0),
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

    $stmt = $db->prepare("UPDATE ref_material_winding SET
        nama=?, satuan=?, harga_satuan=?, keterangan=?, aktif=?, urutan=?
        WHERE id=?");
    $stmt->execute([
        $nama,
        $body['satuan']       ?? 'pcs',
        (int)($body['harga_satuan'] ?? 0),
        $body['keterangan']   ?? null,
        isset($body['aktif'])  ? (int)$body['aktif'] : 1,
        (int)($body['urutan'] ?? 0),
        $id,
    ]);

    // Update harga di semua winding_item yang pakai material ini
    // agar job lama tidak berubah harga (hanya job baru pakai harga terbaru)
    // -- tidak perlu update item lama, harga tersimpan di item saat simpan --

    jsonResponse(true, ['id' => $id], 'Material berhasil diperbarui');
}

if ($method === 'DELETE') {
    if (!$id) jsonResponse(false, null, 'ID diperlukan', 400);
    $chk = $db->prepare("SELECT COUNT(*) c FROM winding_item WHERE material_id=?");
    $chk->execute([$id]);
    if ($chk->fetch()['c'] > 0) {
        jsonResponse(false, null, 'Material masih digunakan di job winding. Nonaktifkan saja (aktif=0).', 409);
    }
    $db->prepare("DELETE FROM ref_material_winding WHERE id=?")->execute([$id]);
    jsonResponse(true, null, 'Material berhasil dihapus');
}

jsonResponse(false, null, 'Method tidak didukung', 405);
