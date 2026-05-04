-- ============================================================
-- CM PdM Motor Analysis - MySQL Database Schema
-- Versi: 1.0 | Pabrik Pengolahan Kopra
-- ============================================================

CREATE DATABASE IF NOT EXISTS cmpd_motor
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE cmpd_motor;

-- ─── TABEL REFERENSI ────────────────────────────────────────

CREATE TABLE IF NOT EXISTS ref_area (
  id       INT AUTO_INCREMENT PRIMARY KEY,
  nama     VARCHAR(100) NOT NULL UNIQUE,
  kategori ENUM('SILO','HAMMER MILL','PRESS','CONVEYOR','LAINNYA') DEFAULT 'LAINNYA',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ref_tipe_mesin (
  id   INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS ref_kerusakan (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  nama            VARCHAR(100) NOT NULL UNIQUE,
  loss_efisiensi  DECIMAL(5,4) DEFAULT 0.0000  COMMENT 'Fraksi loss energi (0.08 = 8%)',
  downtime_cm_jam INT DEFAULT 0,
  downtime_pdm_jam INT DEFAULT 0,
  biaya_cm_base   BIGINT DEFAULT 0             COMMENT 'Biaya CM flat (Rp)',
  biaya_cm_perkw  INT DEFAULT 0               COMMENT 'Biaya CM per kW (Rp)',
  biaya_pdm_base  BIGINT DEFAULT 0,
  biaya_pdm_perkw INT DEFAULT 0,
  aksi_pdm        TEXT,
  tools_sensor    VARCHAR(255),
  frekuensi       VARCHAR(100),
  prioritas       ENUM('CRITICAL','HIGH','MEDIUM','LOW') DEFAULT 'MEDIUM'
);

-- ─── TABEL UTAMA MOTOR ──────────────────────────────────────

CREATE TABLE IF NOT EXISTS motor (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  id_motor        VARCHAR(50)  NOT NULL,
  area_id         INT NOT NULL,
  tipe_mesin_id   INT NOT NULL,
  daya_kw         DECIMAL(10,2) NOT NULL DEFAULT 0,
  ket_asal        VARCHAR(100) NOT NULL DEFAULT 'Normal',
  cos_phi         DECIMAL(4,3) DEFAULT 0.850,
  -- CM fields
  cm_biaya_perbaikan  BIGINT DEFAULT 0,
  cm_downtime_jam     INT    DEFAULT 0,
  cm_biaya_downtime   BIGINT DEFAULT 0,
  cm_energy_loss_thn  BIGINT DEFAULT 0,
  cm_total_cost       BIGINT DEFAULT 0,
  -- PdM fields
  pdm_biaya_intervensi BIGINT DEFAULT 0,
  pdm_downtime_jam     INT    DEFAULT 0,
  pdm_biaya_downtime   BIGINT DEFAULT 0,
  pdm_energy_loss_thn  BIGINT DEFAULT 0,
  pdm_total_cost       BIGINT DEFAULT 0,
  -- Saving
  saving_rp   BIGINT DEFAULT 0,
  saving_pct  DECIMAL(6,2) DEFAULT 0.00,
  -- Meta
  catatan     TEXT,
  created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (area_id)       REFERENCES ref_area(id),
  FOREIGN KEY (tipe_mesin_id) REFERENCES ref_tipe_mesin(id),
  INDEX idx_area (area_id),
  INDEX idx_ket  (ket_asal)
);

-- ─── TABEL LOG PERUBAHAN ─────────────────────────────────────

CREATE TABLE IF NOT EXISTS activity_log (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  motor_id   INT,
  aksi       ENUM('CREATE','UPDATE','DELETE') NOT NULL,
  detail     TEXT,
  user_ip    VARCHAR(45),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ─── SEED: REFERENSI AREA ────────────────────────────────────

INSERT INTO ref_area (nama, kategori) VALUES
  ('SILO KOPRA 01-04','SILO'),
  ('SILO KOPRA 05-08','SILO'),
  ('SILO KOPRA 09-12','SILO'),
  ('SILO KOPRA 13-16','SILO'),
  ('SILO KOPRA 17-20','SILO'),
  ('SILO KOPRA 21-24','SILO'),
  ('SILO KOPRA 25-28','SILO'),
  ('HAMMER MILL A','HAMMER MILL'),
  ('HAMMER MILL B','HAMMER MILL')
ON DUPLICATE KEY UPDATE nama=nama;

-- ─── SEED: TIPE MESIN ────────────────────────────────────────

INSERT INTO ref_tipe_mesin (nama) VALUES
  ('DOSING MILLER'),('MOTOR HOIST'),('BC'),('SC BAWAH'),
  ('DOSING'),('AGIGATOR'),('HAMMER MILL')
ON DUPLICATE KEY UPDATE nama=nama;

-- ─── SEED: JENIS KERUSAKAN ───────────────────────────────────

INSERT INTO ref_kerusakan
  (nama, loss_efisiensi, downtime_cm_jam, downtime_pdm_jam,
   biaya_cm_base, biaya_cm_perkw, biaya_pdm_base, biaya_pdm_perkw,
   aksi_pdm, tools_sensor, frekuensi, prioritas)
VALUES
  ('Normal',       0.0000,  0,   0,       0,       0,     0,       0,    NULL, NULL, NULL, 'LOW'),
  ('Bocor',        0.0800, 16,   4,  500000, 150000, 500000,  20000,
   'Inspeksi seal & oli, ganti seal preventif',
   'Ultrasonic leak detector + inspeksi visual', 'Bulanan', 'MEDIUM'),
  ('Kasar',        0.0500, 12,   4,  300000, 100000, 400000,  15000,
   'Analisa vibrasi bantalan, re-lubrication',
   'Vibration analyzer (FFT) + thermography', 'Mingguan', 'HIGH'),
  ('Bocor & Kasar',0.0800, 16,   4,  800000, 150000, 700000,  20000,
   'Inspeksi seal, analisa vibrasi',
   'Ultrasonic + Vibration analyzer', 'Mingguan', 'HIGH'),
  ('Bocor, Kasar', 0.0800, 16,   4,  800000, 150000, 700000,  20000,
   'Inspeksi seal, analisa vibrasi',
   'Ultrasonic + Vibration analyzer', 'Mingguan', 'HIGH'),
  ('Gearbox Rusak',0.1200, 48,   8, 1500000, 200000, 800000,  30000,
   'Oil analysis gearbox, analisa getaran gear mesh',
   'Oil debris sensor + vibration FFT', '2 Mingguan', 'CRITICAL'),
  ('Terbakar',     1.0000,120,   0, 6000000, 500000, 600000,  25000,
   'Monitoring suhu belitan, cek insulasi (megger)',
   'IR thermometer + megger insulation test', 'Harian + Bulanan', 'CRITICAL'),
  ('Dilepas',      1.0000,  8,   2, 3000000,      0, 300000,       0,
   'Pengecekan kondisi sebelum restart',
   'Meg test + run test terkontrol', 'Sebelum aktif', 'HIGH'),
  ('Stop',         1.0000,  8,   2, 3000000,      0, 300000,       0,
   'Pengecekan kondisi sebelum restart',
   'Meg test + run test terkontrol', 'Sebelum aktif', 'HIGH'),
  ('Gearbox Bcr',  0.1200, 48,   8, 1500000, 200000, 800000,  30000,
   'Oil analysis gearbox, analisa getaran gear mesh',
   'Oil debris sensor + vibration FFT', '2 Mingguan', 'CRITICAL')
ON DUPLICATE KEY UPDATE nama=nama;

-- ─── SEED: DATA MOTOR (dari file Excel) ──────────────────────

INSERT INTO motor (id_motor, area_id, tipe_mesin_id, daya_kw, ket_asal) VALUES
-- SILO KOPRA 01-04 (area_id=1)
('01-1',1,1,3.5,'Normal'),('01-2',1,2,2.8,'Normal'),
('02-1',1,1,3.5,'Bocor'), ('02-2',1,2,3.0,'Kasar'),
('03-1',1,1,3.5,'Normal'),('03-2',1,2,3.0,'Normal'),
('04-1',1,1,3.5,'Normal'),('04-2',1,2,3.0,'Normal'),
('100.1',1,3,11.0,'Bocor & Kasar'),
-- SILO KOPRA 05-08 (area_id=2)
('05-1',2,1,11.3,'Bocor'), ('05-2',2,2,3.0,'Normal'),
('06-1',2,1,8.3,'Normal'), ('06-2',2,2,2.8,'Kasar'),
('07-1',2,1,8.3,'Bocor'),  ('07-2',2,2,2.8,'Kasar'),
('08-1',2,1,8.3,'Bocor'),  ('08-2',2,2,2.8,'Gearbox Rusak'),
('100.2',2,3,11.0,'Bocor'),
-- SILO KOPRA 09-12 (area_id=3)
('09-1',3,1,11.3,'Bocor'), ('09-2',3,2,2.8,'Kasar'),
('10-1',3,1,11.3,'Normal'),('10-2',3,2,2.8,'Kasar'),
('11-1',3,1,11.3,'Bocor'), ('11-2',3,2,2.8,'Kasar'),
('12-1',3,1,8.3,'Bocor'),  ('12-2',3,2,3.0,'Kasar'),
('100.3',3,3,11.3,'Kasar'),
-- SILO KOPRA 13-16 (area_id=4)
('13-1',4,1,11.3,'Bocor'), ('13-2',4,2,2.8,'Normal'),
('14-1',4,1,11.3,'Bocor'), ('14-2',4,2,2.8,'Normal'),
('15-1',4,1,11.3,'Normal'),('15-2',4,2,2.8,'Normal'),
('16-1',4,1,11.3,'Bocor'), ('16-2',4,2,2.8,'Kasar'),
('101.1',4,3,11.3,'Normal'),
-- SILO KOPRA 17-20 (area_id=5)
('17-1',5,1,11.3,'Normal'),('17-2',5,2,2.8,'Normal'),
('18-1',5,1,11.3,'Normal'),('18-2',5,2,2.8,'Normal'),
('19-1',5,1,11.3,'Normal'),('19-2',5,2,2.8,'Normal'),
('20-1',5,1,11.3,'Normal'),('20-2',5,2,2.8,'Normal'),
('101.2',5,3,11.3,'Bocor'),
-- SILO KOPRA 21-24 (area_id=6)
('21-1',6,1,11.3,'Normal'),('21-2',6,2,2.8,'Normal'),
('22-1',6,1,11.3,'Normal'),('22-2',6,2,2.8,'Normal'),
('23-1',6,1,8.3,'Normal'), ('23-2',6,2,2.8,'Normal'),
('24-1',6,1,8.3,'Normal'), ('24-2',6,2,2.8,'Normal'),
('101.3',6,3,5.8,'Bocor'),
-- SILO KOPRA 25-28 (area_id=7)
('25-1',7,1,8.3,'Normal'),('25-2',7,2,2.8,'Normal'),
('26-1',7,1,8.3,'Normal'),('26-2',7,2,2.8,'Normal'),
('27-1',7,1,8.3,'Normal'),('27-2',7,2,2.8,'Normal'),
('28-1',7,1,8.3,'Normal'),('28-2',7,2,2.8,'Normal'),
('101.4',7,3,11.3,'Bocor & Kasar'),
-- HAMMER MILL A (area_id=8)
('134.1',8,7,93.0,'Normal'),('134.2',8,7,93.0,'Normal'),
('134.3',8,7,93.0,'Normal'),('134.4',8,7,93.0,'Normal'),
('134.5',8,7,93.0,'Normal'),('134.6',8,7,93.0,'Normal'),
('134.7',8,7,93.0,'Normal'),
('133.A',8,4,14.6,'Normal'),
('134.1.2',8,6,5.9,'Normal'),('134.2.2',8,6,5.9,'Normal'),
('134.3.2',8,6,5.9,'Normal'),('134.4.2',8,6,5.9,'Normal'),
('134.5.2',8,6,5.9,'Normal'),('134.6.2',8,6,5.9,'Normal'),
('134.7.2',8,6,5.9,'Normal'),
('AGT.A',8,6,7.9,'Normal'),
-- HAMMER MILL B (area_id=9)
('124.1',9,7,75.0,'Normal'),('124.2',9,7,93.0,'Normal'),
('124.3',9,7,93.0,'Normal'),('124.4',9,7,93.0,'Normal'),
('124.5',9,7,93.0,'Normal'),('124.6',9,7,93.0,'Normal'),
('124.7',9,7,75.0,'Normal'),
('123.B',9,4,14.6,'Bocor'),
('124.1.2',9,6,5.9,'Normal'),('124.2.2',9,6,5.9,'Normal'),
('124.3.2',9,6,5.9,'Normal'),('124.4.2',9,6,5.9,'Normal'),
('124.5.2',9,6,5.9,'Normal'),('124.6.2',9,6,1.8,'Normal'),
('124.7.2',9,6,1.8,'Normal'),
('AGT.B',9,6,11.3,'Bocor');

-- ─── STORED PROCEDURE: hitung biaya motor ────────────────────

DELIMITER //
CREATE PROCEDURE IF NOT EXISTS sp_hitung_biaya(IN p_motor_id INT)
BEGIN
  DECLARE v_kw        DECIMAL(10,2);
  DECLARE v_ket       VARCHAR(100);
  DECLARE v_loss      DECIMAL(5,4);
  DECLARE v_dt_cm     INT;
  DECLARE v_dt_pdm    INT;
  DECLARE v_cm_base   BIGINT;
  DECLARE v_cm_perkw  INT;
  DECLARE v_pdm_base  BIGINT;
  DECLARE v_pdm_perkw INT;

  DECLARE v_tarif     BIGINT DEFAULT 1600;
  DECLARE v_jam       INT    DEFAULT 20;
  DECLARE v_hari      INT    DEFAULT 300;

  DECLARE v_cm_repair    BIGINT;
  DECLARE v_pdm_repair   BIGINT;
  DECLARE v_cm_dt_cost   BIGINT;
  DECLARE v_pdm_dt_cost  BIGINT;
  DECLARE v_el_loss      BIGINT;
  DECLARE v_cm_total     BIGINT;
  DECLARE v_pdm_total    BIGINT;
  DECLARE v_saving       BIGINT;
  DECLARE v_pct          DECIMAL(6,2);

  SELECT m.daya_kw, m.ket_asal INTO v_kw, v_ket FROM motor m WHERE m.id = p_motor_id;

  SELECT k.loss_efisiensi, k.downtime_cm_jam, k.downtime_pdm_jam,
         k.biaya_cm_base, k.biaya_cm_perkw, k.biaya_pdm_base, k.biaya_pdm_perkw
  INTO   v_loss, v_dt_cm, v_dt_pdm, v_cm_base, v_cm_perkw, v_pdm_base, v_pdm_perkw
  FROM   ref_kerusakan k WHERE k.nama = v_ket LIMIT 1;

  IF v_loss IS NULL THEN
    SET v_loss=0; SET v_dt_cm=0; SET v_dt_pdm=0;
    SET v_cm_base=0; SET v_cm_perkw=0; SET v_pdm_base=0; SET v_pdm_perkw=0;
  END IF;

  SET v_cm_repair   = v_cm_base  + ROUND(v_kw * v_cm_perkw);
  SET v_pdm_repair  = v_pdm_base + ROUND(v_kw * v_pdm_perkw);
  SET v_cm_dt_cost  = ROUND(v_kw * v_tarif * v_dt_cm  * 2.5);
  SET v_pdm_dt_cost = ROUND(v_kw * v_tarif * v_dt_pdm * 2.5);
  SET v_el_loss     = ROUND(v_kw * v_loss  * v_jam * v_hari * v_tarif);
  SET v_cm_total    = v_cm_repair  + v_cm_dt_cost  + v_el_loss;
  SET v_pdm_total   = v_pdm_repair + v_pdm_dt_cost + ROUND(v_el_loss * 0.2);
  SET v_saving      = v_cm_total - v_pdm_total;
  SET v_pct         = IF(v_cm_total > 0, ROUND(v_saving / v_cm_total * 100, 2), 0);

  UPDATE motor SET
    cm_biaya_perbaikan  = v_cm_repair,
    cm_downtime_jam     = v_dt_cm,
    cm_biaya_downtime   = v_cm_dt_cost,
    cm_energy_loss_thn  = v_el_loss,
    cm_total_cost       = v_cm_total,
    pdm_biaya_intervensi = v_pdm_repair,
    pdm_downtime_jam    = v_dt_pdm,
    pdm_biaya_downtime  = v_pdm_dt_cost,
    pdm_energy_loss_thn = ROUND(v_el_loss * 0.2),
    pdm_total_cost      = v_pdm_total,
    saving_rp           = v_saving,
    saving_pct          = v_pct
  WHERE id = p_motor_id;
END //
DELIMITER ;

-- ─── TRIGGER: auto-hitung saat insert/update ─────────────────

DELIMITER //
CREATE TRIGGER IF NOT EXISTS trg_motor_after_insert
AFTER INSERT ON motor FOR EACH ROW
BEGIN
  CALL sp_hitung_biaya(NEW.id);
END //

CREATE TRIGGER IF NOT EXISTS trg_motor_after_update
AFTER UPDATE ON motor FOR EACH ROW
BEGIN
  IF OLD.daya_kw <> NEW.daya_kw OR OLD.ket_asal <> NEW.ket_asal THEN
    CALL sp_hitung_biaya(NEW.id);
  END IF;
END //
DELIMITER ;

-- Hitung semua biaya setelah seed
CALL sp_hitung_biaya(1);
-- (Dalam praktik jalankan: SELECT id FROM motor; lalu loop atau gunakan event)

-- ─── SEED TAMBAHAN: Area baru ────────────────────────────────

INSERT INTO ref_area (nama, kategori) VALUES
  ('HAMMER MILL C','HAMMER MILL'),
  ('MIXER A',      'LAINNYA'),
  ('MIXER B',      'LAINNYA'),
  ('COOKER A',     'LAINNYA'),
  ('COOKER B',     'LAINNYA'),
  ('COOKER C',     'LAINNYA'),
  ('COOKER D',     'LAINNYA'),
  ('COOKER E',     'LAINNYA'),
  ('COOKER F',     'LAINNYA'),
  ('COOKER G',     'LAINNYA'),
  ('COOKER H',     'LAINNYA'),
  ('COOKER I',     'LAINNYA'),
  ('COOKER J',     'LAINNYA'),
  ('PRESS A',      'PRESS'),
  ('PRESS B',      'PRESS'),
  ('PRESS C',      'PRESS')
ON DUPLICATE KEY UPDATE nama=nama;

-- ================================================================
-- FITUR: Material Winding Motor
-- ================================================================

-- ─── TABEL 1: Master Material ────────────────────────────────
CREATE TABLE IF NOT EXISTS ref_material_winding (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  nama         VARCHAR(100) NOT NULL,
  satuan       VARCHAR(30)  NOT NULL DEFAULT 'kg',
  harga_satuan BIGINT       NOT NULL DEFAULT 0  COMMENT 'Rp per satuan',
  keterangan   VARCHAR(255) DEFAULT NULL,
  aktif        TINYINT(1)   NOT NULL DEFAULT 1,
  urutan       INT          NOT NULL DEFAULT 0  COMMENT 'Urutan tampil di tabel',
  created_at   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ─── TABEL 2: Pekerjaan Winding (header) ─────────────────────
CREATE TABLE IF NOT EXISTS winding_job (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  no_job      VARCHAR(50)  NOT NULL UNIQUE COMMENT 'Nomor pekerjaan, e.g. WND-2025-001',
  motor_id    INT          DEFAULT NULL,
  id_motor_ext VARCHAR(50) DEFAULT NULL  COMMENT 'ID motor manual jika tidak ada di tabel motor',
  nama_motor  VARCHAR(100) DEFAULT NULL,
  tgl_masuk   DATE         NOT NULL,
  tgl_selesai DATE         DEFAULT NULL,
  teknisi     VARCHAR(100) DEFAULT NULL,
  keterangan  TEXT         DEFAULT NULL,
  status      ENUM('Draft','Proses','Selesai','Batal') DEFAULT 'Draft',
  total_biaya BIGINT       NOT NULL DEFAULT 0,
  created_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (motor_id) REFERENCES motor(id) ON DELETE SET NULL,
  INDEX idx_status (status),
  INDEX idx_tgl    (tgl_masuk)
);

-- ─── TABEL 3: Item Material per Job (detail) ─────────────────
CREATE TABLE IF NOT EXISTS winding_item (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  job_id      INT          NOT NULL,
  material_id INT          DEFAULT NULL,
  nama_custom VARCHAR(100) DEFAULT NULL  COMMENT 'Nama manual jika material tidak ada di master',
  satuan      VARCHAR(30)  NOT NULL DEFAULT 'kg',
  qty         DECIMAL(10,3) NOT NULL DEFAULT 0,
  harga_satuan BIGINT      NOT NULL DEFAULT 0,
  subtotal    BIGINT       GENERATED ALWAYS AS (ROUND(qty * harga_satuan)) STORED,
  urutan      INT          NOT NULL DEFAULT 0,
  FOREIGN KEY (job_id)      REFERENCES winding_job(id) ON DELETE CASCADE,
  FOREIGN KEY (material_id) REFERENCES ref_material_winding(id) ON DELETE SET NULL,
  INDEX idx_job (job_id)
);

-- ─── SEED: Master Material Winding ───────────────────────────
INSERT INTO ref_material_winding (nama, satuan, harga_satuan, keterangan, urutan) VALUES
  ('Kawat Tembaga 0.6mm',  'kg',  300000, 'Kawat email diameter 0.6mm',        1),
  ('Kawat Tembaga 0.8mm',  'kg',  280000, 'Kawat email diameter 0.8mm',        2),
  ('Kawat Tembaga 1.0mm',  'kg',  270000, 'Kawat email diameter 1.0mm',        3),
  ('Kawat Tembaga 1.2mm',  'kg',  260000, 'Kawat email diameter 1.2mm',        4),
  ('Sirlak / Varnish',     'ltr', 85000,  'Varnish isolasi kumparan',          5),
  ('Selongsong Karton',    'pcs', 5000,   'Selongsong slot stator',            6),
  ('Cotton Tape 25mm',     'mtr', 8000,   'Tape isolasi cotton 25mm',          7),
  ('Cotton Tape 50mm',     'mtr', 12000,  'Tape isolasi cotton 50mm',          8),
  ('Kertas Prespan 0.3mm', 'lbr', 3500,   'Kertas isolasi prespan',            9),
  ('Kertas Prespan 0.5mm', 'lbr', 4500,   'Kertas isolasi prespan tebal',     10),
  ('Timah Solder',         'kg',  180000, 'Timah untuk penyolderan',          11),
  ('Lakban Listrik',       'rol', 15000,  'Isolasi lakban listrik',           12),
  ('Bearing 6205',         'pcs', 45000,  'Bearing standar 6205',             13),
  ('Bearing 6206',         'pcs', 55000,  'Bearing standar 6206',             14),
  ('Bearing 6207',         'pcs', 65000,  'Bearing standar 6207',             15),
  ('Grease / Gemuk',       'kg',  35000,  'Pelumas bearing',                  16),
  ('Seal / O-Ring',        'pcs', 12000,  'Seal karet',                       17),
  ('Mika Isolasi',         'lbr', 6000,   'Lembaran mika isolasi',            18),
  ('Lem Epoxy',            'set', 45000,  'Lem epoxy 2 komponen',             19),
  ('Jasa Rewinding',       'unit',0,      'Biaya jasa (isi manual)',          20)
ON DUPLICATE KEY UPDATE nama=nama;

-- ================================================================
-- FITUR: Jam Operasional Mesin (Motor Runtime Monitoring)
-- Sumber data: PLC → Node-RED → API endpoint → tabel ini
-- ================================================================

-- ─── Tabel 1: Target jam operasional per mesin ───────────────
CREATE TABLE IF NOT EXISTS motor_jam_target (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  motor_id    INT NOT NULL,
  sch_jam     DECIMAL(10,2) NOT NULL DEFAULT 20750 COMMENT 'Target jam/tahun (Sch)',
  periode     VARCHAR(20) NOT NULL DEFAULT 'TAHUNAN' COMMENT 'TAHUNAN/BULANAN/MINGGUAN',
  keterangan  VARCHAR(255) DEFAULT NULL,
  updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_motor (motor_id),
  FOREIGN KEY (motor_id) REFERENCES motor(id) ON DELETE CASCADE
);

-- ─── Tabel 2: Log jam operasional (dikirim Node-RED) ─────────
-- Setiap record = satu sesi nyala/mati mesin
CREATE TABLE IF NOT EXISTS motor_jam_log (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  motor_id      INT NOT NULL,
  plc_tag       VARCHAR(100) DEFAULT NULL  COMMENT 'Tag/alamat memori PLC',
  status        TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1=Nyala, 0=Mati',
  jam_nyala     DATETIME DEFAULT NULL      COMMENT 'Waktu mesin mulai nyala',
  jam_mati      DATETIME DEFAULT NULL      COMMENT 'Waktu mesin mati',
  durasi_menit  INT GENERATED ALWAYS AS (
                  CASE WHEN jam_nyala IS NOT NULL AND jam_mati IS NOT NULL
                  THEN TIMESTAMPDIFF(MINUTE, jam_nyala, jam_mati)
                  ELSE NULL END
                ) STORED COMMENT 'Durasi menit otomatis',
  sumber        ENUM('NODERED','MANUAL','IMPORT') DEFAULT 'NODERED',
  nodered_ts    BIGINT DEFAULT NULL        COMMENT 'Unix timestamp dari Node-RED',
  payload_raw   JSON DEFAULT NULL          COMMENT 'Payload lengkap dari Node-RED',
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (motor_id) REFERENCES motor(id) ON DELETE CASCADE,
  INDEX idx_motor_tgl (motor_id, jam_nyala),
  INDEX idx_status    (status),
  INDEX idx_plc_tag   (plc_tag)
);

-- ─── View: Rekapitulasi jam operasional per motor ─────────────
CREATE OR REPLACE VIEW v_jam_operasional AS
SELECT
  m.id                                    motor_id,
  m.id_motor,
  a.nama                                  area,
  t.nama                                  tipe_mesin,
  COALESCE(jt.sch_jam, 20750)             sch_jam,
  COALESCE(
    ROUND(SUM(CASE WHEN jl.durasi_menit IS NOT NULL
              THEN jl.durasi_menit / 60.0 ELSE 0 END), 2),
    0
  )                                       operasional_jam,
  COALESCE(jt.sch_jam, 20750) - COALESCE(
    ROUND(SUM(CASE WHEN jl.durasi_menit IS NOT NULL
              THEN jl.durasi_menit / 60.0 ELSE 0 END), 2), 0
  )                                       deviasi,
  CASE
    WHEN COALESCE(
      ROUND(SUM(CASE WHEN jl.durasi_menit IS NOT NULL
                THEN jl.durasi_menit / 60.0 ELSE 0 END), 2), 0
    ) > COALESCE(jt.sch_jam, 20750) THEN 'Over Target'
    WHEN COALESCE(
      ROUND(SUM(CASE WHEN jl.durasi_menit IS NOT NULL
                THEN jl.durasi_menit / 60.0 ELSE 0 END), 2), 0
    ) >= COALESCE(jt.sch_jam, 20750) * 0.97 THEN 'On Schedule'
    ELSE 'Under Target'
  END                                     ket,
  MAX(jl.created_at)                      last_update,
  SUM(CASE WHEN jl.status=1 AND jl.jam_mati IS NULL THEN 1 ELSE 0 END) sedang_nyala
FROM motor m
JOIN ref_area a       ON a.id = m.area_id
JOIN ref_tipe_mesin t ON t.id = m.tipe_mesin_id
LEFT JOIN motor_jam_target jt ON jt.motor_id = m.id
LEFT JOIN motor_jam_log    jl ON jl.motor_id = m.id
GROUP BY m.id, m.id_motor, a.nama, t.nama, jt.sch_jam;

-- ─── Seed: target default dari data Excel "Jam Mesin" ─────────
-- Untuk motor yang sudah ada di tabel motor:
-- Sch = 20750 jam/tahun (default semua motor)
INSERT IGNORE INTO motor_jam_target (motor_id, sch_jam, periode)
SELECT id, 20750, 'TAHUNAN' FROM motor;

-- ─── Seed: data operasional awal dari file Excel ─────────────
-- Data jam operasional dari sheet "Jam Mesin" Excel
-- (dimasukkan sebagai record IMPORT untuk motor HAMMER MILL A)
INSERT INTO motor_jam_log (motor_id, status, jam_nyala, jam_mati, sumber)
SELECT m.id, 1,
       DATE_SUB(NOW(), INTERVAL jam_total HOUR),
       NOW(),
       'IMPORT'
FROM (
  SELECT '133.A' id_motor, 20812 jam_total UNION ALL
  SELECT '134.1', 21594 UNION ALL
  SELECT '134.2', 20450 UNION ALL
  SELECT '134.3', 20430 UNION ALL
  SELECT '134.4', 20600 UNION ALL
  SELECT '134.5', 20630 UNION ALL
  SELECT '134.6', 20430 UNION ALL
  SELECT '134.7', 20655
) seed
JOIN motor m ON m.id_motor = seed.id_motor
ON DUPLICATE KEY UPDATE sumber=sumber;

-- ================================================================
-- PATCH v5: Fix duplicate seed + tambah kolom ref_jam + update VIEW
-- Jalankan bagian ini jika database sudah ada (MIGRATION SCRIPT)
-- ================================================================

-- ─── 1. Hapus seed data yang duplikat ────────────────────────
-- Hapus semua baris IMPORT yang mungkin sudah duplikat
-- Simpan hanya 1 record terbaru per motor_id dengan sumber IMPORT
DELETE jl1 FROM motor_jam_log jl1
INNER JOIN motor_jam_log jl2
  ON jl1.motor_id = jl2.motor_id
  AND jl1.sumber = 'IMPORT'
  AND jl2.sumber = 'IMPORT'
  AND jl1.id < jl2.id;

-- ─── 2. Tambah kolom ref_jam ke motor_jam_target ─────────────
-- ref_jam = nilai pembanding untuk logika deviasi
-- Algoritma baru:
--   deviasi = operasional_jam - sch_jam
--   if deviasi < -ref_jam          → Under Target
--   if deviasi >= -ref_jam AND < ref_jam → On Schedule
--   if deviasi >= ref_jam          → Over Target
-- Tambah updated_at ke motor_jam_log jika belum ada
ALTER TABLE motor_jam_log
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP;

ALTER TABLE motor_jam_target
  ADD COLUMN IF NOT EXISTS ref_jam DECIMAL(10,2) NOT NULL DEFAULT 250
  COMMENT 'Nilai toleransi deviasi (jam). Contoh: 250 = ±250 jam dari sch';

-- Update ref_jam default semua motor
UPDATE motor_jam_target SET ref_jam = 250 WHERE ref_jam = 250;

-- ─── 3. Recreate VIEW dengan algoritma Ref baru ──────────────
DROP VIEW IF EXISTS v_jam_operasional;

CREATE VIEW v_jam_operasional AS
SELECT
  m.id                                    motor_id,
  m.id_motor,
  a.nama                                  area,
  t.nama                                  tipe_mesin,
  COALESCE(jt.sch_jam, 20750)             sch_jam,
  COALESCE(jt.ref_jam, 250)               ref_jam,
  COALESCE(
    ROUND(SUM(CASE WHEN jl.durasi_menit IS NOT NULL
              THEN jl.durasi_menit / 60.0 ELSE 0 END), 1),
    0
  )                                       operasional_jam,
  -- Deviasi = operasional - sch
  COALESCE(
    ROUND(SUM(CASE WHEN jl.durasi_menit IS NOT NULL
              THEN jl.durasi_menit / 60.0 ELSE 0 END), 1), 0
  ) - COALESCE(jt.sch_jam, 20750)         deviasi,
  -- Logika Ket berdasarkan ref_jam:
  -- Over Target  : deviasi >= +ref_jam  (misal >= +250)
  -- Under Target : deviasi < -ref_jam   (misal < -250)
  -- On Schedule  : -ref_jam <= deviasi < +ref_jam
  CASE
    WHEN (
      COALESCE(
        ROUND(SUM(CASE WHEN jl.durasi_menit IS NOT NULL
                  THEN jl.durasi_menit / 60.0 ELSE 0 END), 1), 0
      ) - COALESCE(jt.sch_jam, 20750)
    ) >= COALESCE(jt.ref_jam, 250)  THEN 'Over Target'
    WHEN (
      COALESCE(
        ROUND(SUM(CASE WHEN jl.durasi_menit IS NOT NULL
                  THEN jl.durasi_menit / 60.0 ELSE 0 END), 1), 0
      ) - COALESCE(jt.sch_jam, 20750)
    ) < -COALESCE(jt.ref_jam, 250)  THEN 'Under Target'
    ELSE 'On Schedule'
  END                                     ket,
  MAX(jl.created_at)                      last_update,
  SUM(CASE WHEN jl.status=1 AND jl.jam_mati IS NULL THEN 1 ELSE 0 END) sedang_nyala
FROM motor m
JOIN ref_area a       ON a.id = m.area_id
JOIN ref_tipe_mesin t ON t.id = m.tipe_mesin_id
LEFT JOIN motor_jam_target jt ON jt.motor_id = m.id
LEFT JOIN motor_jam_log    jl ON jl.motor_id = m.id
GROUP BY m.id, m.id_motor, a.nama, t.nama, jt.sch_jam, jt.ref_jam;

-- ================================================================
-- v6: Login, Multi-Departemen, RBAC, Session
-- ================================================================

-- ─── Tabel departemen ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS departemen (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  kode       VARCHAR(20)  NOT NULL UNIQUE COMMENT 'COM, RMD, ROP, dll',
  nama       VARCHAR(100) NOT NULL,
  deskripsi  VARCHAR(255) DEFAULT NULL,
  aktif      TINYINT(1) NOT NULL DEFAULT 1,
  urutan     INT NOT NULL DEFAULT 0,
  warna      VARCHAR(20) DEFAULT '#1B3A6B' COMMENT 'Warna badge dept',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ─── Tabel users ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(50)  NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  nama_lengkap  VARCHAR(100) NOT NULL,
  email         VARCHAR(100) DEFAULT NULL,
  role          ENUM('superadmin','admin','user') NOT NULL DEFAULT 'user',
  aktif         TINYINT(1) NOT NULL DEFAULT 1,
  theme         VARCHAR(20) DEFAULT 'light' COMMENT 'light/dark/blue/green',
  last_login    DATETIME DEFAULT NULL,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- ─── Tabel hak akses user ke departemen ──────────────────────
CREATE TABLE IF NOT EXISTS user_dept_access (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  dept_id     INT NOT NULL,
  UNIQUE KEY uk_user_dept (user_id, dept_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (dept_id) REFERENCES departemen(id) ON DELETE CASCADE
);

-- ─── Tabel session ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_sessions (
  id         VARCHAR(64) PRIMARY KEY,
  user_id    INT NOT NULL,
  ip_address VARCHAR(45),
  user_agent VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user_id (user_id),
  INDEX idx_expires (expires_at)
);

-- ─── Link motor ke departemen ────────────────────────────────
ALTER TABLE motor
  ADD COLUMN IF NOT EXISTS dept_id INT DEFAULT NULL,
  ADD CONSTRAINT fk_motor_dept FOREIGN KEY (dept_id) REFERENCES departemen(id) ON DELETE SET NULL;

-- ─── Seed departemen ─────────────────────────────────────────
INSERT INTO departemen (kode, nama, deskripsi, urutan, warna) VALUES
  ('COM', 'Copra Oil Mill',       'Pabrik minyak kopra',        1, '#1B3A6B'),
  ('RMD', 'Refinery & Marketing', 'Pemurnian & pemasaran',      2, '#1E8449'),
  ('ROP', 'Refinery Operations',  'Operasional kilang',         3, '#C0392B')
ON DUPLICATE KEY UPDATE nama=nama;

-- ─── Seed superadmin (password: admin123) ────────────────────
INSERT INTO users (username, password_hash, nama_lengkap, role, aktif) VALUES
  ('superadmin', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Super Administrator', 'superadmin', 1),
  ('admin',      '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'Administrator',       'admin',      1)
ON DUPLICATE KEY UPDATE username=username;
-- Note: password default = 'password' (hash bcrypt)
-- GANTI password setelah pertama login!

-- ─── Update motor → link ke dept COM (default) ───────────────
UPDATE motor SET dept_id = (SELECT id FROM departemen WHERE kode='COM' LIMIT 1)
WHERE dept_id IS NULL;

-- ================================================================
-- v8 MIGRATION: Isolasi Data per Departemen
-- Setiap tabel data utama ditambah dept_id agar tiap dept
-- memiliki data yang benar-benar terpisah dan mandiri.
-- ================================================================

-- ─── 1. ref_area: tambah dept_id ────────────────────────────
-- Area bisa sama namanya tapi milik dept berbeda (masing-masing dept punya area sendiri)
ALTER TABLE ref_area
  ADD COLUMN IF NOT EXISTS dept_id INT DEFAULT NULL,
  ADD CONSTRAINT fk_area_dept FOREIGN KEY (dept_id) REFERENCES departemen(id) ON DELETE SET NULL,
  DROP INDEX IF EXISTS nama,
  ADD UNIQUE KEY uk_area_dept (nama, dept_id);

-- ─── 2. motor table: pastikan dept_id ada dengan index ──────
-- (sudah ada dari v6, pastikan index tersedia)
ALTER TABLE motor
  ADD INDEX IF NOT EXISTS idx_dept (dept_id);

-- ─── 3. winding_job: tambah dept_id ─────────────────────────
ALTER TABLE winding_job
  ADD COLUMN IF NOT EXISTS dept_id INT DEFAULT NULL,
  ADD CONSTRAINT fk_winding_dept FOREIGN KEY (dept_id) REFERENCES departemen(id) ON DELETE SET NULL,
  ADD INDEX IF NOT EXISTS idx_winding_dept (dept_id);

-- ─── 4. motor_jam_target: tambah dept_id ────────────────────
ALTER TABLE motor_jam_target
  ADD COLUMN IF NOT EXISTS dept_id INT DEFAULT NULL,
  ADD CONSTRAINT fk_jamtarget_dept FOREIGN KEY (dept_id) REFERENCES departemen(id) ON DELETE SET NULL;

-- ─── 5. activity_log: tambah dept_id ────────────────────────
ALTER TABLE activity_log
  ADD COLUMN IF NOT EXISTS dept_id INT DEFAULT NULL,
  ADD INDEX IF NOT EXISTS idx_log_dept (dept_id);

-- ─── 6. Update data existing → assign ke dept COM ───────────
UPDATE ref_area SET dept_id = (SELECT id FROM departemen WHERE kode='COM' LIMIT 1)
WHERE dept_id IS NULL;

UPDATE winding_job SET dept_id = (SELECT id FROM departemen WHERE kode='COM' LIMIT 1)
WHERE dept_id IS NULL;

UPDATE motor_jam_target SET dept_id = (
  SELECT m.dept_id FROM motor m WHERE m.id = motor_jam_target.motor_id LIMIT 1
) WHERE dept_id IS NULL;

UPDATE activity_log al SET dept_id = (
  SELECT m.dept_id FROM motor m WHERE m.id = al.motor_id LIMIT 1
) WHERE dept_id IS NULL;

-- ─── 7. Update VIEW v_jam_operasional: tambah dept_id ───────
DROP VIEW IF EXISTS v_jam_operasional;

CREATE VIEW v_jam_operasional AS
SELECT
  m.id                                    motor_id,
  m.id_motor,
  m.dept_id,
  a.nama                                  area,
  t.nama                                  tipe_mesin,
  COALESCE(jt.sch_jam, 20750)             sch_jam,
  COALESCE(jt.ref_jam, 250)               ref_jam,
  COALESCE(
    ROUND(SUM(CASE WHEN jl.durasi_menit IS NOT NULL
              THEN jl.durasi_menit / 60.0 ELSE 0 END), 1), 0
  )                                       operasional_jam,
  COALESCE(
    ROUND(SUM(CASE WHEN jl.durasi_menit IS NOT NULL
              THEN jl.durasi_menit / 60.0 ELSE 0 END), 1), 0
  ) - COALESCE(jt.sch_jam, 20750)         deviasi,
  CASE
    WHEN (COALESCE(ROUND(SUM(CASE WHEN jl.durasi_menit IS NOT NULL
      THEN jl.durasi_menit / 60.0 ELSE 0 END),1),0) - COALESCE(jt.sch_jam,20750))
      >= COALESCE(jt.ref_jam,250)  THEN 'Over Target'
    WHEN (COALESCE(ROUND(SUM(CASE WHEN jl.durasi_menit IS NOT NULL
      THEN jl.durasi_menit / 60.0 ELSE 0 END),1),0) - COALESCE(jt.sch_jam,20750))
      < -COALESCE(jt.ref_jam,250)  THEN 'Under Target'
    ELSE 'On Schedule'
  END                                     ket,
  MAX(jl.created_at)                      last_update,
  SUM(CASE WHEN jl.status=1 AND jl.jam_mati IS NULL THEN 1 ELSE 0 END) sedang_nyala
FROM motor m
JOIN ref_area a       ON a.id = m.area_id
JOIN ref_tipe_mesin t ON t.id = m.tipe_mesin_id
LEFT JOIN motor_jam_target jt ON jt.motor_id = m.id
LEFT JOIN motor_jam_log    jl ON jl.motor_id = m.id
GROUP BY m.id, m.id_motor, m.dept_id, a.nama, t.nama, jt.sch_jam, jt.ref_jam;

-- ─── 8. ref_material_winding: tambah dept_id ────────────────
ALTER TABLE ref_material_winding
  ADD COLUMN IF NOT EXISTS dept_id INT DEFAULT NULL,
  ADD INDEX IF NOT EXISTS idx_mat_dept (dept_id);

-- Semua material existing tetap shared (dept_id NULL = global/shared)
-- ============================================================
-- TPM Module - Database Schema
-- Total Productive Maintenance untuk Motor Induksi
-- ============================================================

USE cmpd_motor;

-- ─── 1. IDENTIFIKASI & PETUNJUK SARANA TPM (Appendix A) ─────

CREATE TABLE IF NOT EXISTS tpm_identifikasi (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  dept_id       INT,
  no            INT NOT NULL,
  sub_mesin     VARCHAR(200) NOT NULL,
  bagian_mesin  TEXT,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_dept (dept_id)
);

CREATE TABLE IF NOT EXISTS tpm_identifikasi_perawatan_berkala (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  identifikasi_id   INT NOT NULL,
  aktivitas         TEXT NOT NULL,
  frekuensi         VARCHAR(100),
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (identifikasi_id) REFERENCES tpm_identifikasi(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tpm_identifikasi_pengecekan_berkala (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  identifikasi_id   INT NOT NULL,
  aktivitas         TEXT NOT NULL,
  frekuensi         VARCHAR(100),
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (identifikasi_id) REFERENCES tpm_identifikasi(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS tpm_identifikasi_pengecekan_rutin (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  identifikasi_id   INT NOT NULL,
  aktivitas         TEXT NOT NULL,
  frekuensi         VARCHAR(100),
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (identifikasi_id) REFERENCES tpm_identifikasi(id) ON DELETE CASCADE
);

-- ─── 2. SKEDUL PERAWATAN BERKALA (Appendix B) ────────────────

CREATE TABLE IF NOT EXISTS tpm_skedul_perawatan (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  dept_id       INT,
  no            INT NOT NULL,
  kode_mesin    VARCHAR(100) NOT NULL,
  bagian_mesin  VARCHAR(200),
  frekuensi     TINYINT DEFAULT 3 COMMENT 'Interval dalam bulan',
  -- Jadwal bulan Jan-Des (nilai: kode minggu / teks jadwal)
  jan           VARCHAR(50),
  feb           VARCHAR(50),
  mar           VARCHAR(50),
  apr           VARCHAR(50),
  mei           VARCHAR(50),
  jun           VARCHAR(50),
  jul           VARCHAR(50),
  ags           VARCHAR(50),
  sep           VARCHAR(50),
  okt           VARCHAR(50),
  nov           VARCHAR(50),
  des           VARCHAR(50),
  keterangan    TEXT,
  tahun         YEAR DEFAULT 2026,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_dept (dept_id),
  INDEX idx_kode (kode_mesin)
);

-- ─── 3. SKEDUL PENGECEKAN RUTIN (Appendix C) ─────────────────

CREATE TABLE IF NOT EXISTS tpm_skedul_pengecekan_rutin (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  dept_id       INT,
  no            INT NOT NULL,
  kode_mesin    VARCHAR(100) NOT NULL,
  no_bagian     VARCHAR(20),
  bagian_mesin  VARCHAR(200),
  -- Checklist per tanggal 1-31
  tgl_01 TINYINT(1) DEFAULT 0, tgl_02 TINYINT(1) DEFAULT 0,
  tgl_03 TINYINT(1) DEFAULT 0, tgl_04 TINYINT(1) DEFAULT 0,
  tgl_05 TINYINT(1) DEFAULT 0, tgl_06 TINYINT(1) DEFAULT 0,
  tgl_07 TINYINT(1) DEFAULT 0, tgl_08 TINYINT(1) DEFAULT 0,
  tgl_09 TINYINT(1) DEFAULT 0, tgl_10 TINYINT(1) DEFAULT 0,
  tgl_11 TINYINT(1) DEFAULT 0, tgl_12 TINYINT(1) DEFAULT 0,
  tgl_13 TINYINT(1) DEFAULT 0, tgl_14 TINYINT(1) DEFAULT 0,
  tgl_15 TINYINT(1) DEFAULT 0, tgl_16 TINYINT(1) DEFAULT 0,
  tgl_17 TINYINT(1) DEFAULT 0, tgl_18 TINYINT(1) DEFAULT 0,
  tgl_19 TINYINT(1) DEFAULT 0, tgl_20 TINYINT(1) DEFAULT 0,
  tgl_21 TINYINT(1) DEFAULT 0, tgl_22 TINYINT(1) DEFAULT 0,
  tgl_23 TINYINT(1) DEFAULT 0, tgl_24 TINYINT(1) DEFAULT 0,
  tgl_25 TINYINT(1) DEFAULT 0, tgl_26 TINYINT(1) DEFAULT 0,
  tgl_27 TINYINT(1) DEFAULT 0, tgl_28 TINYINT(1) DEFAULT 0,
  tgl_29 TINYINT(1) DEFAULT 0, tgl_30 TINYINT(1) DEFAULT 0,
  tgl_31 TINYINT(1) DEFAULT 0,
  keterangan    TEXT,
  bulan         TINYINT DEFAULT 1 COMMENT '1-12',
  tahun         YEAR DEFAULT 2026,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_dept (dept_id)
);

-- ─── 4. SKEDUL PENGECEKAN BERKALA (Appendix D) ───────────────

CREATE TABLE IF NOT EXISTS tpm_skedul_pengecekan_berkala (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  dept_id       INT,
  no            INT NOT NULL,
  kode_mesin    VARCHAR(100) NOT NULL,
  no_bagian     VARCHAR(20),
  bagian_mesin  VARCHAR(200),
  frekuensi     VARCHAR(50) COMMENT '3 bln, 6 bln, 1 thn, dll',
  -- 52 minggu checklist (JSON encoded)
  minggu_check  JSON COMMENT 'Array 52 bool [w1..w52]',
  keterangan    TEXT,
  tahun         YEAR DEFAULT 2026,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_dept (dept_id)
);

-- ─── 5. HISTORY CARD (Appendix E) ────────────────────────────

CREATE TABLE IF NOT EXISTS tpm_history_card (
  id                    INT AUTO_INCREMENT PRIMARY KEY,
  dept_id               INT,
  kode_mesin            VARCHAR(100) NOT NULL,
  tanggal               DATE NOT NULL,
  aktivitas             TEXT NOT NULL COMMENT 'Aktivitas TPM / Kerusakan / Ketidaknormalan',
  status_terencana_jam  DECIMAL(5,1) DEFAULT NULL COMMENT 'Terencana (jam)',
  status_abnormal_jam   DECIMAL(5,1) DEFAULT NULL COMMENT 'Tidak terencana - Abnormal (jam)',
  status_darurat_jam    DECIMAL(5,1) DEFAULT NULL COMMENT 'Tidak terencana - Darurat (jam)',
  penyebab              TEXT COMMENT 'Penyebab Abnormal/Darurat',
  tindakan              TEXT COMMENT 'Tindakan Korektif / Aktivitas Perawatan',
  data_teknis           TEXT COMMENT 'Data Teknis / Operasional / Parameter / Alat Ukur',
  hasil                 TEXT COMMENT 'Hasil / Sesudah Perbaikan',
  pelaksana             VARCHAR(200),
  created_by            INT,
  created_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_dept (dept_id),
  INDEX idx_mesin (kode_mesin),
  INDEX idx_tgl (tanggal)
);
