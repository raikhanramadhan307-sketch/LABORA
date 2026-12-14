# Labora — LIMMS (Laboratory Inventory & Maintenance Management System)

Next.js 14 (App Router) + Tailwind CSS + PostgreSQL. Dibuat berdasarkan SRS, SAD, ERD, dan UML Kelompok 10.

## Cara menjalankan (Windows / pgAdmin)
1. Pasang Node.js 20+ dan PostgreSQL 15+.
2. Di pgAdmin, buat database kosong `limms_db`.
3. Buka **Query Tool** pada `limms_db`, buka `database/schema.sql`, lalu jalankan (F5).
   (Alternatif: isi `.env.local` lalu `npm run db:setup`.)
4. Salin `.env.example` menjadi `.env.local`, isi `DATABASE_URL` (password PostgreSQL Anda) dan `AUTH_SECRET`.
5. `npm install` lalu `npm run dev` → buka http://localhost:3000

## Akun uji [DATA UJI] — kata sandi: `Password123!`
| Peran | Email | URL |
|---|---|---|
| Administrator Sistem | sysadmin@limms.test | /sysadmin/dashboard |
| Laboran | laboran@limms.test | /laboran/dashboard |
| Teknisi | teknisi@limms.test (juga teknisi2@) | /teknisi/dashboard |
| Kepala Laboratorium | kepalalab@limms.test | /kepala-lab/dashboard |
| Peminjam | peminjam@limms.test (juga peminjam2@) | /peminjam/dashboard |

## Pemetaan ke dokumen
- RBAC 5 peran + URL berawalan peran, JWT 15 menit + auto-logout idle (`middleware.js`), bcrypt, ganti kata sandi (menu "Akun & Kata Sandi").
- Mesin status aset (8) & peminjaman (7): `lib/engine.js`, `lib/actions.js`; transaksi atomik `SELECT … FOR UPDATE` + partial unique index `uq_loans_active_asset` (HTTP 409 bila bentrok).
- Riwayat `asset_histories` append-only (trigger DB + hanya INSERT dari aplikasi).
- Kode aset `AST/YYYY/XXXX`, nomor pinjam `PJM/YYYY/MM/XXXX`, label QR, unggah foto ≤5 MB + SHA-256 di `isolated_storage/assets` (diakses lewat `/api/files/…` terotorisasi).
- Notifikasi in-app + email (SMTP opsional), idempoten via `dedup_key`, retry maks 3. Penjadwal `node-cron` (zona Asia/Makassar): pengingat H-7/H-1 07:00, tenggat H-1, deteksi terlambat tiap 15 menit, dispatcher tiap menit (`instrumentation-node.js`, `lib/scheduler.js`). Pemindaian juga dijalankan saat membuka dasbor.
- Dasbor per peran, laporan aset/peminjaman/pemeliharaan/kerusakan + ekspor PDF/CSV bertanda waktu.

## Catatan
- Satu penyimpangan dari ERD: kolom `notifications.is_read` ditambahkan untuk fitur "tandai dibaca".
- Untuk produksi: pasang di belakang HTTPS, set `COOKIE_SECURE=true`, dan `AUTH_SECRET` acak.
