<?php
// ================================================================
// api/auth.php — Authentication & Session Management
// POST ?action=login     → login
// POST ?action=logout    → logout
// GET  ?action=me        → cek sesi & data user saat ini
// GET  ?action=users     → list users (admin+)
// POST ?action=user      → tambah user (admin+)
// PUT  ?action=user&id=N → edit user (admin+)
// DEL  ?action=user&id=N → hapus user (admin+)
// GET  ?action=depts     → list departemen
// POST ?action=dept      → tambah/edit dept (superadmin)
// GET  ?action=access&user_id=N → hak akses user
// POST ?action=access    → set hak akses user (admin+)
// POST ?action=change_password → ganti password
// POST ?action=change_theme    → ganti tema
// ================================================================

require_once __DIR__ . '/config.php';
$db     = getDB();
$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? '';
$id     = isset($_GET['id']) ? (int)$_GET['id'] : null;

// ─── Helper: cek sesi aktif ───────────────────────────────────
function getSession(PDO $db): ?array {
    $sid = $_COOKIE['cmpd_session'] ?? ($_SERVER['HTTP_X_SESSION_ID'] ?? '');
    if (!$sid) return null;
    $stmt = $db->prepare("
        SELECT s.*, u.id user_id, u.username, u.nama_lengkap, u.role,
               u.aktif, u.theme
        FROM user_sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.id=? AND s.expires_at > NOW() AND u.aktif=1
    ");
    $stmt->execute([$sid]);
    return $stmt->fetch() ?: null;
}

function requireAuth(PDO $db, string $minRole = 'user'): array {
    $sess = getSession($db);
    if (!$sess) {
        http_response_code(401);
        echo json_encode(['success'=>false,'message'=>'Silakan login terlebih dahulu','code'=>401]);
        exit;
    }
    $roles = ['user'=>1,'admin'=>2,'superadmin'=>3];
    if (($roles[$sess['role']]??0) < ($roles[$minRole]??1)) {
        http_response_code(403);
        echo json_encode(['success'=>false,'message'=>'Akses ditolak','code'=>403]);
        exit;
    }
    return $sess;
}

function getUserDepts(int $userId, string $role, PDO $db): array {
    if ($role === 'superadmin') {
        return $db->query("SELECT id,kode,nama,warna FROM departemen WHERE aktif=1 ORDER BY urutan,kode")->fetchAll();
    }
    $stmt = $db->prepare("
        SELECT d.id,d.kode,d.nama,d.warna FROM departemen d
        JOIN user_dept_access a ON a.dept_id=d.id
        WHERE a.user_id=? AND d.aktif=1 ORDER BY d.urutan,d.kode
    ");
    $stmt->execute([$userId]);
    return $stmt->fetchAll();
}

// ─── GET ─────────────────────────────────────────────────────

if ($method === 'GET') {

    // Cek sesi + data lengkap user
    if ($action === 'me') {
        $sess = getSession($db);
        if (!$sess) jsonResponse(false, null, 'Tidak ada sesi aktif', 401);
        $depts = getUserDepts((int)$sess['user_id'], $sess['role'], $db);
        jsonResponse(true, [
            'user_id'      => (int)$sess['user_id'],
            'username'     => $sess['username'],
            'nama_lengkap' => $sess['nama_lengkap'],
            'role'         => $sess['role'],
            'theme'        => $sess['theme'] ?? 'light',
            'depts'        => $depts,
        ]);
    }

    // List semua users (admin+)
    if ($action === 'users') {
        $sess = requireAuth($db, 'admin');
        $rows = $db->query("
            SELECT u.id, u.username, u.nama_lengkap, u.email, u.role,
                   u.aktif, u.last_login, u.created_at,
                   GROUP_CONCAT(d.kode ORDER BY d.urutan SEPARATOR ',') depts
            FROM users u
            LEFT JOIN user_dept_access a ON a.user_id=u.id
            LEFT JOIN departemen d ON d.id=a.dept_id
            GROUP BY u.id ORDER BY u.role DESC, u.username
        ")->fetchAll();
        jsonResponse(true, $rows);
    }

    // Hak akses user tertentu
    if ($action === 'access' && $id) {
        $sess = requireAuth($db, 'admin');
        $stmt = $db->prepare("SELECT dept_id FROM user_dept_access WHERE user_id=?");
        $stmt->execute([$id]);
        jsonResponse(true, array_column($stmt->fetchAll(), 'dept_id'));
    }

    // List departemen
    if ($action === 'depts') {
        requireAuth($db);
        $rows = $db->query("SELECT * FROM departemen ORDER BY urutan,kode")->fetchAll();
        jsonResponse(true, $rows);
    }

    jsonResponse(false, null, 'Action tidak dikenal', 400);
}

// ─── POST ────────────────────────────────────────────────────

if ($method === 'POST') {
    $body = json_decode(file_get_contents('php://input'), true) ?? [];

    // ── Login ────────────────────────────────────────────────
    if ($action === 'login') {
        $username = trim($body['username'] ?? '');
        $password = $body['password'] ?? '';
        if (!$username || !$password) jsonResponse(false, null, 'Username dan password wajib diisi', 400);

        $stmt = $db->prepare("SELECT * FROM users WHERE username=? AND aktif=1 LIMIT 1");
        $stmt->execute([$username]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password_hash'])) {
            jsonResponse(false, null, 'Username atau password salah', 401);
        }

        // Buat session
        $sid     = bin2hex(random_bytes(32));
        $expires = date('Y-m-d H:i:s', strtotime('+8 hours'));
        $ip      = $_SERVER['REMOTE_ADDR'] ?? '';
        $ua      = substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 255);

        $db->prepare("INSERT INTO user_sessions (id,user_id,ip_address,user_agent,expires_at) VALUES (?,?,?,?,?)")
           ->execute([$sid, $user['id'], $ip, $ua, $expires]);

        $db->prepare("UPDATE users SET last_login=NOW() WHERE id=?")->execute([$user['id']]);

        // Set cookie
        setcookie('cmpd_session', $sid, strtotime('+8 hours'), '/', '', false, true);

        $depts = getUserDepts((int)$user['id'], $user['role'], $db);
        jsonResponse(true, [
            'session_id'   => $sid,
            'user_id'      => (int)$user['id'],
            'username'     => $user['username'],
            'nama_lengkap' => $user['nama_lengkap'],
            'role'         => $user['role'],
            'theme'        => $user['theme'] ?? 'light',
            'depts'        => $depts,
        ], 'Login berhasil');
    }

    // ── Logout ───────────────────────────────────────────────
    if ($action === 'logout') {
        $sid = $_COOKIE['cmpd_session'] ?? ($body['session_id'] ?? '');
        if ($sid) {
            $db->prepare("DELETE FROM user_sessions WHERE id=?")->execute([$sid]);
            setcookie('cmpd_session', '', time()-3600, '/');
        }
        jsonResponse(true, null, 'Logout berhasil');
    }

    // ── Tambah user (admin+) ──────────────────────────────────
    if ($action === 'user') {
        $sess = requireAuth($db, 'admin');
        $uname  = trim($body['username'] ?? '');
        $nama   = trim($body['nama_lengkap'] ?? '');
        $pass   = $body['password'] ?? '';
        $role   = $body['role'] ?? 'user';
        $email  = trim($body['email'] ?? '');

        if (!$uname || !$nama || !$pass) jsonResponse(false, null, 'Username, nama, dan password wajib diisi', 400);

        // Superadmin tidak bisa dibuat oleh admin biasa
        if ($role === 'superadmin' && $sess['role'] !== 'superadmin') {
            jsonResponse(false, null, 'Hanya superadmin yang bisa membuat akun superadmin', 403);
        }

        $chk = $db->prepare("SELECT id FROM users WHERE username=?");
        $chk->execute([$uname]);
        if ($chk->fetch()) jsonResponse(false, null, "Username '$uname' sudah digunakan", 409);

        $hash = password_hash($pass, PASSWORD_BCRYPT);
        $db->prepare("INSERT INTO users (username,password_hash,nama_lengkap,email,role) VALUES (?,?,?,?,?)")
           ->execute([$uname, $hash, $nama, $email, $role]);
        $newId = (int)$db->lastInsertId();

        // Set akses departemen
        if (!empty($body['dept_ids']) && is_array($body['dept_ids'])) {
            $ins = $db->prepare("INSERT IGNORE INTO user_dept_access (user_id,dept_id) VALUES (?,?)");
            foreach ($body['dept_ids'] as $did) $ins->execute([$newId, (int)$did]);
        }

        jsonResponse(true, ['id'=>$newId], "User '$uname' berhasil dibuat", 201);
    }

    // ── Set hak akses departemen user (admin+) ────────────────
    if ($action === 'access') {
        $sess   = requireAuth($db, 'admin');
        $userId = (int)($body['user_id'] ?? 0);
        $deptIds = $body['dept_ids'] ?? [];
        if (!$userId) jsonResponse(false, null, 'user_id wajib diisi', 400);

        $db->prepare("DELETE FROM user_dept_access WHERE user_id=?")->execute([$userId]);
        if (!empty($deptIds)) {
            $ins = $db->prepare("INSERT IGNORE INTO user_dept_access (user_id,dept_id) VALUES (?,?)");
            foreach ($deptIds as $did) $ins->execute([$userId, (int)$did]);
        }
        jsonResponse(true, null, 'Hak akses berhasil disimpan');
    }

    // ── Tambah/edit departemen (superadmin) ───────────────────
    if ($action === 'dept') {
        $sess = requireAuth($db, 'superadmin');
        $kode  = strtoupper(trim($body['kode'] ?? ''));
        $nama  = trim($body['nama'] ?? '');
        if (!$kode || !$nama) jsonResponse(false, null, 'Kode dan nama wajib diisi', 400);

        if ($id) {
            $db->prepare("UPDATE departemen SET kode=?,nama=?,deskripsi=?,warna=?,urutan=?,aktif=? WHERE id=?")
               ->execute([$kode,$nama,$body['deskripsi']??null,$body['warna']??'#1B3A6B',
                          (int)($body['urutan']??0),(int)($body['aktif']??1),$id]);
            jsonResponse(true, null, "Departemen berhasil diperbarui");
        } else {
            $db->prepare("INSERT INTO departemen (kode,nama,deskripsi,warna,urutan) VALUES (?,?,?,?,?)")
               ->execute([$kode,$nama,$body['deskripsi']??null,$body['warna']??'#1B3A6B',(int)($body['urutan']??0)]);
            jsonResponse(true, ['id'=>(int)$db->lastInsertId()], "Departemen '$kode' berhasil dibuat", 201);
        }
    }

    // ── Ganti password ────────────────────────────────────────
    if ($action === 'change_password') {
        $sess    = requireAuth($db);
        $oldPass = $body['old_password'] ?? '';
        $newPass = $body['new_password'] ?? '';
        if (!$oldPass || !$newPass) jsonResponse(false, null, 'Password lama dan baru wajib diisi', 400);
        if (strlen($newPass) < 6)   jsonResponse(false, null, 'Password minimal 6 karakter', 400);

        $u = $db->prepare("SELECT password_hash FROM users WHERE id=?");
        $u->execute([$sess['user_id']]);
        $row = $u->fetch();
        if (!$row || !password_verify($oldPass, $row['password_hash'])) {
            jsonResponse(false, null, 'Password lama tidak sesuai', 400);
        }
        $db->prepare("UPDATE users SET password_hash=? WHERE id=?")
           ->execute([password_hash($newPass, PASSWORD_BCRYPT), $sess['user_id']]);
        jsonResponse(true, null, 'Password berhasil diubah');
    }

    // ── Ganti theme ───────────────────────────────────────────
    if ($action === 'change_theme') {
        $sess  = requireAuth($db);
        $theme = $body['theme'] ?? 'light';
        $db->prepare("UPDATE users SET theme=? WHERE id=?")->execute([$theme, $sess['user_id']]);
        jsonResponse(true, ['theme'=>$theme], 'Theme berhasil diubah');
    }

    jsonResponse(false, null, 'Action tidak dikenal', 400);
}

// ─── PUT: edit user ───────────────────────────────────────────

if ($method === 'PUT') {
    $sess = requireAuth($db, 'admin');
    if (!$id) jsonResponse(false, null, 'ID diperlukan', 400);
    $body = json_decode(file_get_contents('php://input'), true) ?? [];

    $fields = []; $params = [];
    if (!empty($body['nama_lengkap'])) { $fields[]='nama_lengkap=?'; $params[]=$body['nama_lengkap']; }
    if (!empty($body['email']))        { $fields[]='email=?';        $params[]=$body['email']; }
    if (isset($body['aktif']))         { $fields[]='aktif=?';        $params[]=(int)$body['aktif']; }
    if (!empty($body['role'])) {
        if ($body['role']==='superadmin' && $sess['role']!=='superadmin') {
            jsonResponse(false, null, 'Tidak bisa set role superadmin', 403);
        }
        $fields[]='role=?'; $params[]=$body['role'];
    }
    if (!empty($body['password'])) {
        $fields[]='password_hash=?';
        $params[]=password_hash($body['password'], PASSWORD_BCRYPT);
    }
    if ($fields) {
        $params[] = $id;
        $db->prepare("UPDATE users SET ".implode(',',$fields)." WHERE id=?")->execute($params);
    }

    // Update akses dept jika dikirim
    if (isset($body['dept_ids']) && is_array($body['dept_ids'])) {
        $db->prepare("DELETE FROM user_dept_access WHERE user_id=?")->execute([$id]);
        $ins = $db->prepare("INSERT IGNORE INTO user_dept_access (user_id,dept_id) VALUES (?,?)");
        foreach ($body['dept_ids'] as $did) $ins->execute([$id, (int)$did]);
    }

    jsonResponse(true, null, 'User berhasil diperbarui');
}

// ─── DELETE: hapus user ───────────────────────────────────────

if ($method === 'DELETE') {
    $sess = requireAuth($db, 'admin');
    if (!$id) jsonResponse(false, null, 'ID diperlukan', 400);
    if ($id == $sess['user_id']) jsonResponse(false, null, 'Tidak bisa menghapus akun sendiri', 400);

    $r = $db->prepare("SELECT username,role FROM users WHERE id=?");
    $r->execute([$id]); $row = $r->fetch();
    if (!$row) jsonResponse(false, null, 'User tidak ditemukan', 404);
    if ($row['role']==='superadmin') jsonResponse(false, null, 'Superadmin tidak bisa dihapus', 403);

    $db->prepare("DELETE FROM users WHERE id=?")->execute([$id]);
    jsonResponse(true, null, "User {$row['username']} berhasil dihapus");
}

jsonResponse(false, null, 'Method tidak didukung', 405);
