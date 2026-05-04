<?php
// ================================================================
// test_api.php — Test POST motor langsung dari browser
// Akses: http://localhost:8080/cmpd_v3/test_api.php
// ================================================================
require_once __DIR__ . '/api/config.php';

// Override header agar tampil sebagai HTML untuk debugging
header('Content-Type: text/html; charset=utf-8', true);

$db = getDB();

// Test 1: koneksi DB
echo "<h2>Test 1: Koneksi DB</h2>";
try {
    $count = $db->query("SELECT COUNT(*) FROM motor")->fetchColumn();
    echo "<p style='color:green'>✅ DB OK — $count motor</p>";
} catch (Exception $e) {
    echo "<p style='color:red'>❌ DB Error: " . $e->getMessage() . "</p>";
}

// Test 2: ref_area ada isinya
echo "<h2>Test 2: ref_area</h2>";
$areas = $db->query("SELECT id, nama FROM ref_area LIMIT 5")->fetchAll();
if ($areas) {
    echo "<p style='color:green'>✅ " . count($areas) . " area ditemukan</p>";
    foreach ($areas as $a) echo "<li>id={$a['id']} nama={$a['nama']}</li>";
} else {
    echo "<p style='color:red'>❌ Tabel ref_area kosong!</p>";
}

// Test 3: ref_tipe_mesin
echo "<h2>Test 3: ref_tipe_mesin</h2>";
$tipes = $db->query("SELECT id, nama FROM ref_tipe_mesin LIMIT 5")->fetchAll();
if ($tipes) {
    echo "<p style='color:green'>✅ " . count($tipes) . " tipe ditemukan</p>";
    foreach ($tipes as $t) echo "<li>id={$t['id']} nama={$t['nama']}</li>";
} else {
    echo "<p style='color:red'>❌ Tabel ref_tipe_mesin kosong!</p>";
}

// Test 4: ref_kerusakan
echo "<h2>Test 4: ref_kerusakan</h2>";
$kets = $db->query("SELECT id, nama FROM ref_kerusakan LIMIT 5")->fetchAll();
if ($kets) {
    echo "<p style='color:green'>✅ " . count($kets) . " kerusakan ditemukan</p>";
    foreach ($kets as $k) echo "<li>id={$k['id']} nama={$k['nama']}</li>";
} else {
    echo "<p style='color:red'>❌ Tabel ref_kerusakan kosong! Jalankan database.sql</p>";
}

// Test 5: Simulasi POST tambah motor
echo "<h2>Test 5: Simulasi POST motors.php</h2>";
$testPayload = json_encode([
    'id_motor'      => 'TEST-001',
    'area_id'       => $areas[0]['id'] ?? 1,
    'tipe_mesin_id' => $tipes[0]['id'] ?? 1,
    'daya_kw'       => 11.5,
    'ket_asal'      => 'Bocor',
    'cos_phi'       => 0.85,
    'catatan'       => 'test',
]);

$ch = curl_init("http://localhost:8080/cmpd_v3/api/motors.php");
curl_setopt_array($ch, [
    CURLOPT_POST           => true,
    CURLOPT_POSTFIELDS     => $testPayload,
    CURLOPT_HTTPHEADER     => ['Content-Type: application/json'],
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT        => 5,
]);
$resp    = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
$curlErr = curl_error($ch);
curl_close($ch);

if ($curlErr) {
    echo "<p style='color:orange'>⚠️ curl error: $curlErr</p>";
    echo "<p>Coba buka langsung: <a href='api/motors.php?ref=1' target='_blank'>api/motors.php?ref=1</a></p>";
} else {
    echo "<p>HTTP Code: <b>$httpCode</b></p>";
    $decoded = json_decode($resp, true);
    if ($decoded) {
        $color = $decoded['success'] ? 'green' : 'red';
        $icon  = $decoded['success'] ? '✅' : '❌';
        echo "<p style='color:$color'>$icon Response: " . htmlspecialchars($resp) . "</p>";
        // Cleanup test data jika berhasil
        if ($decoded['success'] && isset($decoded['data']['id'])) {
            $db->prepare("DELETE FROM motor WHERE id=?")->execute([$decoded['data']['id']]);
            echo "<p style='color:gray'>(Data test sudah dihapus)</p>";
        }
    } else {
        echo "<p style='color:red'>❌ Response bukan JSON!</p>";
        echo "<pre style='background:#fee;padding:10px'>" . htmlspecialchars($resp) . "</pre>";
    }
}

// Test 6: Cek struktur tabel motor
echo "<h2>Test 6: Struktur tabel motor</h2>";
$cols = $db->query("SHOW COLUMNS FROM motor")->fetchAll();
$colNames = array_column($cols, 'Field');
echo "<p>Kolom: " . implode(', ', $colNames) . "</p>";
$requiredCols = ['id','id_motor','area_id','tipe_mesin_id','daya_kw','ket_asal',
                 'cm_total_cost','pdm_total_cost','saving_rp'];
$missingCols = array_diff($requiredCols, $colNames);
if ($missingCols) {
    echo "<p style='color:red'>❌ Kolom kurang: " . implode(', ', $missingCols) . "</p>";
} else {
    echo "<p style='color:green'>✅ Semua kolom wajib ada</p>";
}

echo "<hr><p><a href='index.html'>← Kembali ke Dashboard</a> | <a href='diagnosa.php'>Diagnosa Lengkap</a></p>";
?>
