import { query } from './db';

export const REPORTS = {
  assets: {
    title: 'Laporan Aset',
    cols: [['kode_aset', 'Kode'], ['nama', 'Nama'], ['kategori', 'Kategori'], ['lokasi', 'Lokasi'], ['status', 'Status'], ['kondisi', 'Kondisi'], ['tahun', 'Tahun']],
    sql: `SELECT a.kode_aset, a.nama, c.nama AS kategori, l.gedung||' / '||l.ruang AS lokasi, a.status::text AS status, a.kondisi::text AS kondisi, a.tahun_perolehan::text AS tahun
          FROM assets a JOIN asset_categories c ON c.id=a.category_id JOIN locations l ON l.id=a.location_id ORDER BY a.kode_aset`,
  },
  loans: {
    title: 'Laporan Peminjaman',
    cols: [['nomor_pinjam', 'No. Pinjam'], ['aset', 'Aset'], ['peminjam', 'Peminjam'], ['status', 'Status'], ['tgl_pinjam', 'Tgl Pinjam'], ['tgl_rencana_kembali', 'Rencana Kembali'], ['tgl_kembali', 'Kembali']],
    sql: `SELECT l.nomor_pinjam, a.kode_aset||' '||a.nama AS aset, u.nama AS peminjam, l.status::text AS status, l.tgl_pinjam::text AS tgl_pinjam, l.tgl_rencana_kembali::text AS tgl_rencana_kembali, COALESCE(l.tgl_kembali::text,'-') AS tgl_kembali
          FROM loans l JOIN assets a ON a.id=l.asset_id JOIN users u ON u.id=l.borrower_id ORDER BY l.created_at DESC`,
  },
  maintenance: {
    title: 'Laporan Pemeliharaan',
    cols: [['aset', 'Aset'], ['jenis', 'Jenis'], ['tgl_jadwal', 'Tanggal'], ['status', 'Status'], ['teknisi', 'Teknisi'], ['hasil', 'Hasil']],
    sql: `SELECT a.kode_aset||' '||a.nama AS aset, m.jenis::text AS jenis, m.tgl_jadwal::text AS tgl_jadwal, m.status::text AS status, COALESCE(u.nama,'-') AS teknisi, COALESCE(m.hasil,'-') AS hasil
          FROM maintenance_schedules m JOIN assets a ON a.id=m.asset_id LEFT JOIN users u ON u.id=m.technician_id ORDER BY m.tgl_jadwal DESC`,
  },
  damages: {
    title: 'Laporan Kerusakan',
    cols: [['aset', 'Aset'], ['pelapor', 'Pelapor'], ['tingkat', 'Tingkat'], ['status', 'Status'], ['deskripsi', 'Deskripsi'], ['dibuat', 'Dilaporkan']],
    sql: `SELECT a.kode_aset||' '||a.nama AS aset, u.nama AS pelapor, d.tingkat::text AS tingkat, d.status::text AS status, d.deskripsi, to_char(d.created_at,'YYYY-MM-DD HH24:MI') AS dibuat
          FROM damage_reports d JOIN assets a ON a.id=d.asset_id JOIN users u ON u.id=d.reporter_id ORDER BY d.created_at DESC`,
  },
};

export async function getReport(type) {
  const def = REPORTS[type];
  if (!def) return null;
  const { rows } = await query(def.sql);
  return { ...def, rows };
}
