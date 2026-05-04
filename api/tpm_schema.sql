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
