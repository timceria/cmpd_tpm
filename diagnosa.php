<?php
// ================================================================
// diagnosa.php — Halaman diagnosa otomatis CM PdM Dashboard
// Akses: http://localhost:8080/cmpd_v3/diagnosa.php
// ================================================================

header('Content-Type: text/html; charset=utf-8');
$results = [];

// ── 1. Versi PHP ──────────────────────────────────────────────
$phpVersion = phpversion();
$phpOk      = version_compare($phpVersion, '7.4', '>=');
$results[]  = [
    'label' => 'Versi PHP',
    'status' => $phpOk ? 'ok' : 'error',
    'detail' => "PHP $phpVersion" . ($phpOk ? ' ✓' : ' — Minimal PHP 7.4 dibutuhkan'),
];

// ── 2. Ekstensi PDO ───────────────────────────────────────────
$pdoOk     = extension_loaded('pdo') && extension_loaded('pdo_mysql');
$results[] = [
    'label'  => 'Ekstensi PDO MySQL',
    'status' => $pdoOk ? 'ok' : 'error',
    'detail' => $pdoOk ? 'PDO & pdo_mysql aktif ✓' : 'PDO atau pdo_mysql tidak aktif — aktifkan di php.ini',
];

// ── 3. Ekstensi JSON ──────────────────────────────────────────
$jsonOk    = function_exists('json_encode');
$results[] = [
    'label'  => 'Ekstensi JSON',
    'status' => $jsonOk ? 'ok' : 'error',
    'detail' => $jsonOk ? 'JSON tersedia ✓' : 'JSON extension tidak aktif',
];

// ── 4. config.php bisa di-load ────────────────────────────────
$configPath = __DIR__ . '/api/config.php';
$configOk   = file_exists($configPath);
$results[]  = [
    'label'  => 'File api/config.php',
    'status' => $configOk ? 'ok' : 'error',
    'detail' => $configOk ? 'File ditemukan ✓' : 'File TIDAK ditemukan di ' . $configPath,
];

// ── 5. Koneksi database ───────────────────────────────────────
$dbHost = 'localhost';
$dbPort = '3306';
$dbName = 'cmpd_motor';
$dbUser = 'root';
$dbPass = '';

// Baca dari config.php jika ada
if ($configOk) {
    $configContent = file_get_contents($configPath);
    preg_match("/define\('DB_HOST',\s*'([^']+)'\)/",  $configContent, $m); if ($m) $dbHost = $m[1];
    preg_match("/define\('DB_PORT',\s*'([^']+)'\)/",  $configContent, $m); if ($m) $dbPort = $m[1];
    preg_match("/define\('DB_NAME',\s*'([^']+)'\)/",  $configContent, $m); if ($m) $dbName = $m[1];
    preg_match("/define\('DB_USER',\s*'([^']+)'\)/",  $configContent, $m); if ($m) $dbUser = $m[1];
    preg_match("/define\('DB_PASS',\s*'([^']*)'\)/",  $configContent, $m); if (isset($m[1])) $dbPass = $m[1];
}

$dbConn   = null;
$dbErrMsg = '';
try {
    $dsn    = "mysql:host=$dbHost;port=$dbPort;dbname=$dbName;charset=utf8mb4";
    $dbConn = new PDO($dsn, $dbUser, $dbPass, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $results[] = ['label' => 'Koneksi MySQL', 'status' => 'ok',
        'detail' => "Terhubung ke $dbHost:$dbPort/$dbName sebagai $dbUser ✓"];
} catch (PDOException $e) {
    $dbErrMsg  = $e->getMessage();
    $results[] = ['label' => 'Koneksi MySQL', 'status' => 'error',
        'detail' => "GAGAL: $dbErrMsg",
        'fix'    => getDbFix($dbErrMsg, $dbUser, $dbPass, $dbName)];
}

// ── 6. Cek tabel yang dibutuhkan ──────────────────────────────
$requiredTables = ['motor','ref_area','ref_tipe_mesin','ref_kerusakan','activity_log',
                   'ref_material_winding','winding_job','winding_item'];
if ($dbConn) {
    $existing = $dbConn->query("SHOW TABLES")->fetchAll(PDO::FETCH_COLUMN);
    $missing  = array_diff($requiredTables, $existing);
    if (empty($missing)) {
        // Hitung jumlah data
        $motorCount = $dbConn->query("SELECT COUNT(*) FROM motor")->fetchColumn();
        $areaCount  = $dbConn->query("SELECT COUNT(*) FROM ref_area")->fetchColumn();
        $results[]  = ['label' => 'Tabel database', 'status' => 'ok',
            'detail' => count($existing) . " tabel ada | motor: $motorCount row | area: $areaCount row ✓"];
    } else {
        $results[] = ['label' => 'Tabel database', 'status' => 'error',
            'detail' => 'Tabel BELUM ADA: ' . implode(', ', $missing),
            'fix'    => 'Jalankan database.sql di phpMyAdmin atau MySQL terminal:<br><code>SOURCE /path/to/cmpd_v3/database.sql;</code>'];
    }
}

// ── 7. Cek CORS / headers ─────────────────────────────────────
$results[] = ['label' => 'PHP SAPI', 'status' => 'ok',
    'detail' => php_sapi_name() . ' | Server: ' . ($_SERVER['SERVER_SOFTWARE'] ?? 'unknown')];

// ── 8. Test endpoint motors.php ───────────────────────────────
$motorsPath = __DIR__ . '/api/motors.php';
$results[]  = ['label' => 'File api/motors.php', 'status' => file_exists($motorsPath) ? 'ok' : 'error',
    'detail' => file_exists($motorsPath) ? 'File ditemukan ✓' : 'File TIDAK ditemukan'];

// ── 9. Test apakah motors.php bisa dipanggil ─────────────────
$baseUrl  = (isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https' : 'http')
           . '://' . $_SERVER['HTTP_HOST']
           . rtrim(dirname($_SERVER['REQUEST_URI']), '/');
$apiUrl   = $baseUrl . '/api/motors.php?ref=1';

// ── Helper ────────────────────────────────────────────────────
function getDbFix($err, $user, $pass, $dbName) {
    if (str_contains($err, 'Access denied')) {
        return "Password MySQL salah atau user tidak punya akses.<br>
                <b>Cek di api/config.php:</b><br>
                <code>define('DB_USER', '$user');</code><br>
                <code>define('DB_PASS', '<b>isi_password_mysql_anda</b>');</code><br>
                Default XAMPP: DB_PASS = '' (kosong). Default MySQL installer: ada password.";
    }
    if (str_contains($err, "Unknown database") || str_contains($err, "1049")) {
        return "Database '<b>$dbName</b>' belum dibuat.<br>
                Buka phpMyAdmin → New → buat database bernama <b>$dbName</b><br>
                Lalu import file <b>database.sql</b>.";
    }
    if (str_contains($err, 'Connection refused') || str_contains($err, '2002')) {
        return "MySQL tidak berjalan.<br>
                XAMPP: Start MySQL dari Control Panel.<br>
                Linux: <code>sudo systemctl start mysql</code>";
    }
    return "Cek kredensial di <b>api/config.php</b>";
}

$allOk = !array_filter($results, fn($r) => $r['status'] === 'error');
?>
<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<title>Diagnosa — CM PdM Dashboard</title>
<style>
* { box-sizing:border-box; margin:0; padding:0; }
body { font-family: system-ui, sans-serif; background:#F4F6F9; padding:24px; color:#2C3E50; }
.container { max-width:800px; margin:0 auto; }
h1 { font-size:20px; font-weight:700; margin-bottom:4px; color:#1B3A6B; }
.sub { font-size:13px; color:#7F8C8D; margin-bottom:20px; }
.card { background:#fff; border-radius:10px; border:1px solid #E0E0E0; margin-bottom:12px; overflow:hidden; }
.row { display:flex; align-items:flex-start; padding:12px 16px; gap:12px; border-bottom:1px solid #F0F0F0; }
.row:last-child { border-bottom:none; }
.dot { width:20px; height:20px; border-radius:50%; flex-shrink:0; margin-top:1px; }
.dot.ok    { background:#1E8449; }
.dot.error { background:#C0392B; }
.dot.warn  { background:#E67E22; }
.label { font-weight:600; font-size:13px; min-width:180px; flex-shrink:0; }
.detail { font-size:12px; color:#5D6D7E; line-height:1.6; }
.fix { background:#FEF9E7; border:1px solid #F39C12; border-radius:6px; padding:8px 12px;
       font-size:12px; color:#7D5500; margin-top:6px; line-height:1.7; }
.fix code { background:#FFF3CD; padding:1px 4px; border-radius:3px; font-family:monospace; }
.summary { padding:14px 16px; font-size:14px; font-weight:600; }
.summary.ok    { background:#D5F5E3; color:#1E8449; }
.summary.error { background:#FADBD8; color:#C0392B; }
.api-box { background:#2C3E50; color:#ECF0F1; padding:14px 16px; border-radius:10px; margin-bottom:12px; font-size:12px; font-family:monospace; line-height:1.8; }
.api-box a { color:#5DADE2; }
.btn { display:inline-block; padding:8px 16px; background:#1B3A6B; color:#fff; border-radius:7px; font-size:13px; text-decoration:none; margin-top:4px; }
</style>
</head>
<body>
<div class="container">
  <h1>🔧 Diagnosa CM &amp; PdM Motor Dashboard</h1>
  <p class="sub">Akses halaman ini saat ada masalah: <code><?= htmlspecialchars($baseUrl) ?>/diagnosa.php</code></p>

  <div class="card">
    <div class="summary <?= $allOk ? 'ok' : 'error' ?>">
      <?= $allOk ? '✅ Semua sistem normal — dashboard siap digunakan' : '❌ Ditemukan masalah — lihat baris merah di bawah' ?>
    </div>
    <?php foreach ($results as $r): ?>
    <div class="row">
      <div class="dot <?= $r['status'] ?>"></div>
      <div class="label"><?= $r['label'] ?></div>
      <div>
        <div class="detail"><?= $r['detail'] ?></div>
        <?php if (!empty($r['fix'])): ?>
        <div class="fix">💡 <b>Solusi:</b> <?= $r['fix'] ?></div>
        <?php endif; ?>
      </div>
    </div>
    <?php endforeach; ?>
  </div>

  <div class="api-box">
    <b style="color:#F39C12">Test URL API langsung di browser:</b><br>
    <a href="<?= $apiUrl ?>" target="_blank"><?= $apiUrl ?></a><br>
    <span style="color:#BDC3C7">→ Harus muncul JSON {"success":true,...}</span><br><br>
    <b style="color:#F39C12">Config saat ini:</b><br>
    DB Host: <?= $dbHost ?>:<?= $dbPort ?> | DB Name: <?= $dbName ?> | User: <?= $dbUser ?> | Pass: <?= $dbPass === '' ? '<i>(kosong)</i>' : '***' ?>
  </div>

  <a href="index.html" class="btn">← Kembali ke Dashboard</a>
  &nbsp;
  <a href="diagnosa.php" class="btn" style="background:#1E8449">🔄 Jalankan Ulang</a>
</div>
</body>
</html>
