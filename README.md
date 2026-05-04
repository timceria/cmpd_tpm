# CM & PdM Motor Dashboard
## Panduan Instalasi Lengkap

---

## 📁 Struktur Folder

```
cmpd_web/
├── index.html              ← Halaman utama dashboard
├── database.sql            ← Schema + seed data MySQL
├── README.md               ← Panduan ini
├── api/
│   ├── config.php          ← Konfigurasi DB + helper functions
│   └── motors.php          ← REST API CRUD motor
└── assets/
    ├── css/
    │   └── style.css       ← Stylesheet utama
    └── js/
        └── app.js          ← Logika dashboard (JS)
```

---

## ⚙️ Kebutuhan Server

| Komponen   | Minimal        | Rekomendasi     |
|------------|----------------|-----------------|
| PHP        | 7.4+           | 8.1+            |
| MySQL      | 5.7+           | 8.0+            |
| Web Server | Apache/Nginx   | Apache + mod_rewrite |
| Browser    | Chrome 90+     | Chrome/Edge terbaru |

---

## 🚀 Langkah Instalasi

### 1. Setup MySQL

```sql
-- Login ke MySQL
mysql -u root -p

-- Jalankan file SQL
SOURCE /path/to/cmpd_web/database.sql;

-- Verifikasi
USE cmpd_motor;
SELECT COUNT(*) FROM motor;   -- harus menampilkan 98
SELECT COUNT(*) FROM ref_area; -- harus 9
```

### 2. Konfigurasi Database

Edit file `api/config.php`:

```php
define('DB_HOST', 'localhost');   // Host MySQL
define('DB_PORT', '3306');        // Port MySQL (default 3306)
define('DB_NAME', 'cmpd_motor'); // Nama database
define('DB_USER', 'root');        // Username MySQL Anda
define('DB_PASS', 'password');    // Password MySQL Anda
```

### 3. Deploy ke Web Server

#### Option A: XAMPP / WAMP (Windows)
```
1. Copy folder cmpd_web/ ke C:\xampp\htdocs\
2. Start Apache + MySQL dari XAMPP Control Panel
3. Buka browser: http://localhost/cmpd_web/
```

#### Option B: Apache Linux
```bash
# Copy ke web root
sudo cp -r cmpd_web/ /var/www/html/

# Set permission
sudo chown -R www-data:www-data /var/www/html/cmpd_web/
sudo chmod -R 755 /var/www/html/cmpd_web/

# Restart Apache
sudo systemctl restart apache2

# Buka browser: http://localhost/cmpd_web/
```

#### Option C: PHP Built-in Server (Development)
```bash
cd cmpd_web/
php -S localhost:8080
# Buka: http://localhost:8080
```

#### Option D: Nginx
```nginx
server {
    listen 80;
    server_name cmpd.local;
    root /var/www/html/cmpd_web;
    index index.html index.php;

    location / {
        try_files $uri $uri/ =404;
    }

    location ~ \.php$ {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:/var/run/php/php8.1-fpm.sock;
    }
}
```

---

## 🔧 Hitung Ulang Semua Biaya Motor

Setelah import data, jalankan stored procedure untuk menghitung biaya semua motor:

```sql
USE cmpd_motor;

-- Hitung biaya semua motor sekaligus
DELIMITER //
CREATE PROCEDURE hitung_semua()
BEGIN
  DECLARE v_id INT;
  DECLARE done INT DEFAULT FALSE;
  DECLARE cur CURSOR FOR SELECT id FROM motor;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = TRUE;
  OPEN cur;
  loop_start: LOOP
    FETCH cur INTO v_id;
    IF done THEN LEAVE loop_start; END IF;
    CALL sp_hitung_biaya(v_id);
  END LOOP;
  CLOSE cur;
END //
DELIMITER ;

CALL hitung_semua();

-- Verifikasi
SELECT id_motor, ket_asal, cm_total_cost, pdm_total_cost, saving_rp
FROM motor WHERE ket_asal <> 'Normal' LIMIT 10;
```

---

## 📊 Asumsi Perhitungan Biaya

| Parameter          | Nilai           | Keterangan                        |
|--------------------|-----------------|-----------------------------------|
| Tarif Listrik      | Rp 1.600/kWh    | Tarif industri I-3/I-4            |
| Jam Operasi        | 20 jam/hari     | 2 shift × 10 jam                  |
| Hari Kerja         | 300 hari/tahun  | Dikurangi shutdown & libur        |
| Faktor Downtime    | 2,5×            | Production loss multiplier        |
| PdM Energy Saving  | 80%             | PdM mencegah 80% kerugian energi  |

Ubah asumsi di `api/config.php`:
```php
define('TARIF_LISTRIK', 1600);
define('JAM_OPERASI',   20);
define('HARI_KERJA',    300);
```

---

## 🌐 API Endpoint Reference

Base URL: `http://localhost/cmpd_web/api/motors.php`

| Method | Parameter       | Deskripsi                    |
|--------|-----------------|------------------------------|
| GET    | (none)          | List semua motor             |
| GET    | `?id=N`         | Detail motor by ID           |
| GET    | `?summary=1`    | KPI dashboard summary        |
| GET    | `?rekap_area=1` | Rekap biaya per area         |
| GET    | `?rekap_kerusakan=1` | Rekap per jenis kerusakan |
| GET    | `?action_plan=1`| Daftar action plan PdM       |
| GET    | `?chart_area=1` | Data chart area              |
| GET    | `?log=1`        | Log aktivitas                |
| GET    | `?ref=1`        | Dropdown referensi           |
| POST   | body JSON       | Tambah motor baru            |
| PUT    | `?id=N` + body  | Update motor                 |
| DELETE | `?id=N`         | Hapus motor                  |

---

## 🛡️ Keamanan (Produksi)

Tambahkan di `api/config.php` untuk environment produksi:

```php
// Batasi akses API
$allowed_origins = ['https://yourdomain.com'];
if (!in_array($_SERVER['HTTP_ORIGIN'] ?? '', $allowed_origins)) {
    http_response_code(403); exit;
}

// Gunakan password yang kuat
define('DB_PASS', 'StrongPassword123!');

// Aktifkan prepared statements (sudah aktif by default di config)
```

---

## 🐛 Troubleshooting

**API mengembalikan error DB:**
- Pastikan MySQL berjalan: `sudo systemctl status mysql`
- Cek kredensial di `api/config.php`
- Pastikan database `cmpd_motor` sudah dibuat

**Chart tidak muncul:**
- Pastikan koneksi internet (Chart.js dari CDN)
- Atau download Chart.js dan host lokal

**Data biaya masih 0:**
- Jalankan `CALL hitung_semua();` di MySQL
- Atau tambah/edit motor lewat dashboard (auto-kalkulasi)

---

## 📞 Customisasi

Tambah Area baru:
```sql
INSERT INTO ref_area (nama, kategori) VALUES ('AREA BARU', 'LAINNYA');
```

Tambah Tipe Mesin baru:
```sql
INSERT INTO ref_tipe_mesin (nama) VALUES ('POMPA SENTRIFUGAL');
```

Ubah biaya kerusakan:
```sql
UPDATE ref_kerusakan
SET biaya_cm_base=3000000, biaya_cm_perkw=200000
WHERE nama='Bocor';
-- Lalu jalankan: CALL hitung_semua();
```
