-- =====================================================================
-- LIMMS / Labora — skema PostgreSQL 15+ (3NF), mengikuti ERD-LIMMS-001
-- Seluruh data awal bersifat sintetis [DATA UJI]
-- Jalankan pada database KOSONG (mis. limms_db) lewat pgAdmin Query Tool
-- atau: npm run db:setup
-- Catatan: kolom notifications.is_read ditambahkan (penanda "sudah dibaca"
-- untuk endpoint PATCH /notifications/{id}/read pada SAD).
-- =====================================================================
BEGIN;

CREATE TYPE user_role AS ENUM ('SYSADMIN','LAB_STAFF','TECHNICIAN','LAB_HEAD','BORROWER');
CREATE TYPE asset_status AS ENUM ('Terdaftar','Tersedia','Dipinjam','Dalam Pemeliharaan','Rusak','Dalam Perbaikan','Menunggu Penghapusan','Dihapuskan');
CREATE TYPE asset_condition AS ENUM ('Baik','Rusak Ringan','Rusak Berat');
CREATE TYPE loan_status AS ENUM ('Diajukan','Disetujui','Dipinjam','Dikembalikan','Terlambat','Ditolak','Dibatalkan');
CREATE TYPE maintenance_type AS ENUM ('Preventif','Korektif');
CREATE TYPE maintenance_status AS ENUM ('Terjadwal','Berjalan','Selesai','Dibatalkan');
CREATE TYPE damage_severity AS ENUM ('Ringan','Sedang','Berat');
CREATE TYPE damage_status AS ENUM ('Dilaporkan','Divalidasi','Ditugaskan','Selesai','Ditolak');
CREATE TYPE notif_channel AS ENUM ('IN_APP','EMAIL');
CREATE TYPE send_status AS ENUM ('pending','sent','failed');

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nama VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  nim_nip VARCHAR(30),
  password_hash VARCHAR(255) NOT NULL,
  role user_role NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT now()
);

CREATE TABLE asset_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID REFERENCES asset_categories(id),
  nama VARCHAR(100) NOT NULL,
  dapat_dipinjam BOOLEAN NOT NULL DEFAULT TRUE,
  interval_pemeliharaan_hari INT,
  CONSTRAINT chk_interval_pos CHECK (interval_pemeliharaan_hari IS NULL OR interval_pemeliharaan_hari > 0)
);

CREATE TABLE locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gedung VARCHAR(100) NOT NULL,
  ruang VARCHAR(100) NOT NULL,
  rak VARCHAR(50),
  CONSTRAINT uq_locations UNIQUE (gedung, ruang, rak)
);

CREATE TABLE assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kode_aset VARCHAR(20) NOT NULL UNIQUE,
  nama VARCHAR(150) NOT NULL,
  merek_model VARCHAR(150),
  nomor_seri VARCHAR(100) NOT NULL UNIQUE,
  category_id UUID NOT NULL REFERENCES asset_categories(id),
  location_id UUID NOT NULL REFERENCES locations(id),
  status asset_status NOT NULL DEFAULT 'Terdaftar',
  kondisi asset_condition NOT NULL DEFAULT 'Baik',
  dapat_dipinjam BOOLEAN NOT NULL DEFAULT TRUE,
  tahun_perolehan SMALLINT,
  sumber_dana VARCHAR(100),
  foto_path VARCHAR(255),
  checksum_sha256 CHAR(64),
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT now()
);

CREATE TABLE loans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nomor_pinjam VARCHAR(25) NOT NULL UNIQUE,
  asset_id UUID NOT NULL REFERENCES assets(id),
  borrower_id UUID NOT NULL REFERENCES users(id),
  approver_id UUID REFERENCES users(id),
  status loan_status NOT NULL DEFAULT 'Diajukan',
  tujuan TEXT NOT NULL,
  tgl_pinjam DATE NOT NULL,
  tgl_rencana_kembali DATE NOT NULL,
  tgl_kembali DATE,
  kondisi_awal asset_condition,
  kondisi_akhir asset_condition,
  alasan_penolakan TEXT,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  CONSTRAINT chk_loans_tgl CHECK (tgl_rencana_kembali >= tgl_pinjam)
);

CREATE TABLE maintenance_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES assets(id),
  technician_id UUID REFERENCES users(id),
  jenis maintenance_type NOT NULL,
  tgl_jadwal DATE NOT NULL,
  status maintenance_status NOT NULL DEFAULT 'Terjadwal',
  hasil TEXT,
  selesai_pada TIMESTAMPTZ(3)
);

CREATE TABLE damage_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES assets(id),
  reporter_id UUID NOT NULL REFERENCES users(id),
  loan_id UUID REFERENCES loans(id),
  handled_by UUID REFERENCES users(id),
  tingkat damage_severity NOT NULL,
  deskripsi TEXT NOT NULL,
  foto_path VARCHAR(255),
  status damage_status NOT NULL DEFAULT 'Dilaporkan',
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT now()
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  tipe VARCHAR(40) NOT NULL,
  pesan TEXT NOT NULL,
  channel notif_channel NOT NULL,
  status_kirim send_status NOT NULL DEFAULT 'pending',
  retry_count SMALLINT NOT NULL DEFAULT 0,
  ref_type VARCHAR(30),
  ref_id UUID,
  dedup_key VARCHAR(100) NOT NULL UNIQUE,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT now(),
  CONSTRAINT chk_retry CHECK (retry_count BETWEEN 0 AND 3)
);

CREATE TABLE asset_histories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id UUID NOT NULL REFERENCES assets(id),
  actor_id UUID REFERENCES users(id),
  aksi VARCHAR(50) NOT NULL,
  before_state JSONB,
  after_state JSONB,
  ip_address INET,
  created_at TIMESTAMPTZ(3) NOT NULL DEFAULT now()
);

-- Indeks
CREATE INDEX idx_assets_filter ON assets (status, category_id, location_id);
CREATE UNIQUE INDEX uq_loans_active_asset ON loans (asset_id) WHERE status IN ('Disetujui','Dipinjam','Terlambat');
CREATE INDEX idx_loans_borrower ON loans (borrower_id, status);
CREATE INDEX idx_loans_due ON loans (tgl_rencana_kembali) WHERE status = 'Dipinjam';
CREATE INDEX idx_maint_schedule ON maintenance_schedules (tgl_jadwal, status);
CREATE INDEX idx_damage_asset ON damage_reports (asset_id, status);
CREATE INDEX idx_notif_user ON notifications (user_id, status_kirim);
CREATE INDEX idx_hist_asset ON asset_histories (asset_id, created_at DESC);

-- Riwayat perubahan bersifat append-only (REQ-NFR-05)
CREATE OR REPLACE FUNCTION prevent_history_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'asset_histories bersifat append-only: % tidak diizinkan', TG_OP;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_asset_histories_append_only BEFORE UPDATE OR DELETE ON asset_histories
  FOR EACH ROW EXECUTE FUNCTION prevent_history_mutation();

-- ======================= SEED [DATA UJI] =======================
-- Kata sandi semua akun: Password123!
INSERT INTO users (nama,email,nim_nip,password_hash,role) VALUES
 ('Administrator Sistem [DATA UJI]','sysadmin@limms.test','ADM-0001','$2a$10$1yuSTEOJE8WF3WHGPulfK./aI4GFpTx7cBTPe.0tBncZhJsV8GP/O','SYSADMIN'),
 ('Laboran Uji [DATA UJI]','laboran@limms.test','NIP-1001','$2a$10$1yuSTEOJE8WF3WHGPulfK./aI4GFpTx7cBTPe.0tBncZhJsV8GP/O','LAB_STAFF'),
 ('Teknisi Uji [DATA UJI]','teknisi@limms.test','NIP-1002','$2a$10$1yuSTEOJE8WF3WHGPulfK./aI4GFpTx7cBTPe.0tBncZhJsV8GP/O','TECHNICIAN'),
 ('Teknisi Dua [DATA UJI]','teknisi2@limms.test','NIP-1003','$2a$10$1yuSTEOJE8WF3WHGPulfK./aI4GFpTx7cBTPe.0tBncZhJsV8GP/O','TECHNICIAN'),
 ('Kepala Lab Uji [DATA UJI]','kepalalab@limms.test','NIP-1000','$2a$10$1yuSTEOJE8WF3WHGPulfK./aI4GFpTx7cBTPe.0tBncZhJsV8GP/O','LAB_HEAD'),
 ('Peminjam Uji [DATA UJI]','peminjam@limms.test','H071000001','$2a$10$1yuSTEOJE8WF3WHGPulfK./aI4GFpTx7cBTPe.0tBncZhJsV8GP/O','BORROWER'),
 ('Peminjam Dua [DATA UJI]','peminjam2@limms.test','H071000002','$2a$10$1yuSTEOJE8WF3WHGPulfK./aI4GFpTx7cBTPe.0tBncZhJsV8GP/O','BORROWER');

INSERT INTO asset_categories (nama,dapat_dipinjam,interval_pemeliharaan_hari) VALUES
 ('Komputer',TRUE,180),('Perangkat Jaringan',TRUE,180),('Proyektor',TRUE,90),('Perangkat Praktikum',TRUE,120),('Peralatan Pendukung',TRUE,365);
INSERT INTO asset_categories (parent_id,nama,dapat_dipinjam,interval_pemeliharaan_hari)
 SELECT id,'Laptop',TRUE,180 FROM asset_categories WHERE nama='Komputer';

INSERT INTO locations (gedung,ruang,rak) VALUES
 ('Gedung A','Lab Komputer 1','Rak 1'),('Gedung A','Lab Jaringan','Lemari 1'),('Gedung B','Lab Multimedia','Rak 2'),('Gedung B','Gudang Peralatan','Rak 3');

INSERT INTO assets (kode_aset,nama,merek_model,nomor_seri,category_id,location_id,status,kondisi,tahun_perolehan,sumber_dana)
SELECT x.kode,x.nama,x.merek,x.sn,c.id,l.id,x.st::asset_status,'Baik',x.th,'Hibah [DATA UJI]'
FROM (VALUES
 ('AST/2026/0001','Laptop Praktikum 01','Asus VivoBook 14','SN-LP-0001','Laptop','Lab Komputer 1','Tersedia',2024),
 ('AST/2026/0002','Laptop Praktikum 02','Asus VivoBook 14','SN-LP-0002','Laptop','Lab Komputer 1','Tersedia',2024),
 ('AST/2026/0003','PC Desktop 01','Dell OptiPlex 3080','SN-PC-0001','Komputer','Lab Komputer 1','Tersedia',2023),
 ('AST/2026/0004','Router Cisco 2901','Cisco 2901','SN-RT-0001','Perangkat Jaringan','Lab Jaringan','Tersedia',2022),
 ('AST/2026/0005','Switch Managed 24 Port','TP-Link TL-SG3428','SN-SW-0001','Perangkat Jaringan','Lab Jaringan','Tersedia',2022),
 ('AST/2026/0006','Proyektor Epson','Epson EB-X06','SN-PJ-0001','Proyektor','Lab Multimedia','Tersedia',2023),
 ('AST/2026/0007','Multimeter Digital','Fluke 117','SN-MM-0001','Perangkat Praktikum','Gudang Peralatan','Tersedia',2021),
 ('AST/2026/0008','Ekstensi Kabel 10 m','Brother','SN-KB-0001','Peralatan Pendukung','Gudang Peralatan','Terdaftar',2025)
) AS x(kode,nama,merek,sn,kat,ruang,st,th)
JOIN asset_categories c ON c.nama=x.kat JOIN locations l ON l.ruang=x.ruang;

INSERT INTO asset_histories (asset_id,actor_id,aksi,after_state)
SELECT a.id,(SELECT id FROM users WHERE role='LAB_STAFF' LIMIT 1),'REGISTRASI',jsonb_build_object('kode_aset',a.kode_aset,'status',a.status::text) FROM assets a;

INSERT INTO maintenance_schedules (asset_id,technician_id,jenis,tgl_jadwal)
SELECT a.id,(SELECT id FROM users WHERE email='teknisi@limms.test'),'Preventif'::maintenance_type,CURRENT_DATE+7 FROM assets a WHERE a.kode_aset='AST/2026/0004'
UNION ALL
SELECT a.id,(SELECT id FROM users WHERE email='teknisi@limms.test'),'Preventif'::maintenance_type,CURRENT_DATE+1 FROM assets a WHERE a.kode_aset='AST/2026/0006'
UNION ALL
SELECT a.id,(SELECT id FROM users WHERE email='teknisi2@limms.test'),'Preventif'::maintenance_type,CURRENT_DATE+30 FROM assets a WHERE a.kode_aset='AST/2026/0003';

COMMIT;
