<?php
// ================================================================
// config.php — Konfigurasi Database & Konstanta
// ================================================================

// ── Header CORS & JSON di paling atas (sebelum output apapun) ──
if (!headers_sent()) {
    header('Content-Type: application/json; charset=utf-8');
    header('Access-Control-Allow-Origin: *');
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, X-Requested-With');
}

// Handle OPTIONS preflight
if (isset($_SERVER['REQUEST_METHOD']) && $_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200); exit(0);
}

// ── Matikan error display ke browser (jaga JSON tetap valid) ──
ini_set('display_errors', '0');
ini_set('display_startup_errors', '0');
error_reporting(E_ALL);

// ── Tangkap fatal error → return JSON, bukan HTML ─────────────
register_shutdown_function(function () {
    $err = error_get_last();
    if ($err && in_array($err['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR])) {
        if (!headers_sent()) {
            http_response_code(500);
            header('Content-Type: application/json; charset=utf-8');
        }
        echo json_encode([
            'success' => false,
            'message' => 'PHP Error: ' . $err['message'] . ' (line ' . $err['line'] . ')',
            'data'    => null,
        ]);
    }
});

// ── Konstanta Database ────────────────────────────────────────
define('DB_HOST',    'localhost');
define('DB_PORT',    '3306');
define('DB_NAME',    'cmpd_motor');
define('DB_USER',    'root');       // ← GANTI sesuai MySQL Anda
define('DB_PASS',    '');           // ← GANTI jika ada password
define('DB_CHARSET', 'utf8mb4');

// ── Konstanta Perhitungan ─────────────────────────────────────
define('TARIF_LISTRIK', 1600);
define('JAM_OPERASI',   8);
define('HARI_KERJA',    1);
define('FAKTOR_DT',     2.5);
define('FAKTOR_PDM_EL', 0.2);

define('APP_NAME',     'CM & PdM Motor Monitoring');
define('APP_VERSION',  '1.0.0');
define('APP_TIMEZONE', 'Asia/Makassar');
date_default_timezone_set(APP_TIMEZONE);

// ─── Koneksi Database ─────────────────────────────────────────
function getDB(): PDO {
    static $pdo = null;
    if ($pdo !== null) return $pdo;
    $dsn  = sprintf('mysql:host=%s;port=%s;dbname=%s;charset=%s',
                    DB_HOST, DB_PORT, DB_NAME, DB_CHARSET);
    $opts = [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
    ];
    try {
        $pdo = new PDO($dsn, DB_USER, DB_PASS, $opts);
        return $pdo;
    } catch (PDOException $e) {
        $msg = $e->getMessage();
        if (str_contains($msg, 'Access denied')) {
            $friendly = 'Username/password MySQL salah. Cek DB_USER & DB_PASS di api/config.php';
        } elseif (str_contains($msg, 'Unknown database')) {
            $friendly = 'Database "' . DB_NAME . '" belum ada. Jalankan database.sql di phpMyAdmin';
        } elseif (str_contains($msg, 'Connection refused') || str_contains($msg, '2002')) {
            $friendly = 'MySQL tidak berjalan. Start MySQL dari XAMPP Control Panel';
        } else {
            $friendly = 'Koneksi DB gagal: ' . $msg;
        }
        if (!headers_sent()) {
            http_response_code(500);
            header('Content-Type: application/json; charset=utf-8');
        }
        echo json_encode(['success' => false, 'message' => $friendly, 'data' => null]);
        exit;
    }
}

// ─── JSON Response ────────────────────────────────────────────
function jsonResponse(bool $success, $data = null, string $message = '', int $code = 200): void {
    http_response_code($code);
    if (!headers_sent()) {
        header('Content-Type: application/json; charset=utf-8');
        header('Access-Control-Allow-Origin: *');
    }
    echo json_encode(['success' => $success, 'message' => $message,
                      'data' => $data, 'ts' => time()], JSON_UNESCAPED_UNICODE);
    exit;
}

function formatRp(int $val): string {
    return 'Rp ' . number_format($val, 0, ',', '.');
}

function hitungBiaya(float $kw, string $ket, PDO $db): array {
    $empty = array_fill_keys([
        'cm_biaya_perbaikan','cm_downtime_jam','cm_biaya_downtime',
        'cm_energy_loss_thn','cm_total_cost','pdm_biaya_intervensi',
        'pdm_downtime_jam','pdm_biaya_downtime','pdm_energy_loss_thn',
        'pdm_total_cost','saving_rp','saving_pct'
    ], 0);
    if ($kw <= 0) return $empty;
    // Motor 'Normal' tetap dihitung biaya PdM (inspeksi preventif)
    // CM biaya = 0 karena tidak ada kerusakan, PdM = biaya inspeksi rutin
    $stmt = $db->prepare("SELECT * FROM ref_kerusakan WHERE nama = ? LIMIT 1");
    $stmt->execute([$ket]);
    $k = $stmt->fetch();
    if (!$k) return $empty;
    $cm_repair  = (int)$k['biaya_cm_base']  + (int)round($kw * $k['biaya_cm_perkw']);
    $pdm_repair = (int)$k['biaya_pdm_base'] + (int)round($kw * $k['biaya_pdm_perkw']);
    $cm_dt      = (int)round($kw * TARIF_LISTRIK * (int)$k['downtime_cm_jam']  * FAKTOR_DT);
    $pdm_dt     = (int)round($kw * TARIF_LISTRIK * (int)$k['downtime_pdm_jam'] * FAKTOR_DT);
    $el_loss    = (int)round($kw * (float)$k['loss_efisiensi'] * JAM_OPERASI * HARI_KERJA * TARIF_LISTRIK);
    // $el_loss    = (int)round($kw * (float)$k['loss_efisiensi'] * JAM_OPERASI * TARIF_LISTRIK);
    
    $cm_total   = $cm_repair  + $cm_dt  + $el_loss;
    $pdm_total  = $pdm_repair + $pdm_dt + (int)round($el_loss * FAKTOR_PDM_EL);
    $saving     = $cm_total - $pdm_total;
    return [
        'cm_biaya_perbaikan'   => $cm_repair,
        'cm_downtime_jam'      => (int)$k['downtime_cm_jam'],
        'cm_biaya_downtime'    => $cm_dt,
        'cm_energy_loss_thn'   => $el_loss,
        'cm_total_cost'        => $cm_total,
        'pdm_biaya_intervensi' => $pdm_repair,
        'pdm_downtime_jam'     => (int)$k['downtime_pdm_jam'],
        'pdm_biaya_downtime'   => $pdm_dt,
        'pdm_energy_loss_thn'  => (int)round($el_loss * FAKTOR_PDM_EL),
        'pdm_total_cost'       => $pdm_total,
        'saving_rp'            => $saving,
        'saving_pct'           => $cm_total > 0 ? round($saving / $cm_total * 100, 2) : 0,
    ];
}

function logActivity(int $motorId, string $aksi, string $detail, PDO $db, ?int $deptId = null): void {
    try {
        $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
        if (!$deptId) {
            $r = $db->prepare("SELECT dept_id FROM motor WHERE id=? LIMIT 1");
            $r->execute([$motorId]); $row = $r->fetch();
            $deptId = $row ? (int)$row['dept_id'] : null;
        }
        $db->prepare("INSERT INTO activity_log (motor_id,aksi,detail,user_ip,dept_id) VALUES (?,?,?,?,?)")
           ->execute([$motorId, $aksi, $detail, $ip, $deptId]);
    } catch (Exception $e) {
        error_log('logActivity: ' . $e->getMessage());
    }
}

// ─── Quick session check for all API files ────────────────────
function getSessionUser(PDO $db): ?array {
    $sid = $_COOKIE['cmpd_session'] ?? ($_SERVER['HTTP_X_SESSION_ID'] ?? '');
    if (!$sid) return null;
    $stmt = $db->prepare("
        SELECT u.id, u.username, u.nama_lengkap, u.role, u.theme
        FROM user_sessions s JOIN users u ON u.id=s.user_id
        WHERE s.id=? AND s.expires_at > NOW() AND u.aktif=1 LIMIT 1
    ");
    $stmt->execute([$sid]);
    return $stmt->fetch() ?: null;
}

// ─── Helper: Ambil dept_id dari request header/param ─────────
// Frontend kirim: header X-Dept-Id atau query param dept_id
function getDeptId(): ?int {
    $v = $_SERVER['HTTP_X_DEPT_ID']
      ?? $_GET['dept_id']
      ?? $_POST['dept_id']
      ?? null;
    return $v ? (int)$v : null;
}

// Wajib ada dept_id, return atau exit dengan error
function requireDeptId(): int {
    $d = getDeptId();
    if (!$d) {
        jsonResponse(false, null, 'dept_id wajib dikirim. Pilih departemen terlebih dahulu.', 400);
    }
    return $d;
}
