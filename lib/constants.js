export const ROLES = {
  SYSADMIN: { slug: 'sysadmin', label: 'Administrator Sistem' },
  LAB_STAFF: { slug: 'laboran', label: 'Laboran' },
  TECHNICIAN: { slug: 'teknisi', label: 'Teknisi' },
  LAB_HEAD: { slug: 'kepala-lab', label: 'Kepala Laboratorium' },
  BORROWER: { slug: 'peminjam', label: 'Peminjam' },
};
export const SLUG_TO_ROLE = Object.fromEntries(Object.entries(ROLES).map(([k, v]) => [v.slug, k]));

const N = (href, label, icon) => ({ href, label, icon });
const dash = N('dashboard', 'Dasbor', 'LayoutDashboard');
const notif = N('notifications', 'Notifikasi', 'Bell');
const profile = N('profile', 'Akun & Kata Sandi', 'KeyRound');

export const NAV = {
  SYSADMIN: [dash, N('users', 'Akun & Peran', 'Users'), N('master', 'Kategori & Lokasi', 'Database'), N('assets', 'Daftar Aset', 'Package'), notif, profile],
  LAB_STAFF: [
    dash,
    N('assets', 'Aset Laboratorium', 'Package'),
    N('loans', 'Peminjaman', 'ArrowLeftRight'),
    N('maintenance', 'Pemeliharaan', 'Wrench'),
    N('damage-reports', 'Laporan Kerusakan', 'TriangleAlert'),
    N('reports', 'Laporan & Ekspor', 'FileText'),
    notif,
    profile,
  ],
  TECHNICIAN: [dash, N('assets', 'Aset Laboratorium', 'Package'), N('maintenance', 'Tugas Pemeliharaan', 'Wrench'), N('damage-reports', 'Perbaikan Kerusakan', 'TriangleAlert'), notif, profile],
  LAB_HEAD: [
    dash,
    N('assets', 'Aset Laboratorium', 'Package'),
    N('loans', 'Peminjaman', 'ArrowLeftRight'),
    N('maintenance', 'Pemeliharaan', 'Wrench'),
    N('intervals', 'Interval Pemeliharaan', 'Timer'),
    N('damage-reports', 'Laporan Kerusakan', 'TriangleAlert'),
    N('disposal', 'Penghapusan Aset', 'Trash2'),
    N('reports', 'Laporan & Ekspor', 'FileText'),
    notif,
    profile,
  ],
  BORROWER: [dash, N('assets', 'Katalog Aset', 'Package'), N('loans', 'Peminjaman Saya', 'ArrowLeftRight'), N('damage-reports', 'Laporan Saya', 'TriangleAlert'), notif, profile],
};

export const ASSET_STATUS = ['Terdaftar', 'Tersedia', 'Dipinjam', 'Dalam Pemeliharaan', 'Rusak', 'Dalam Perbaikan', 'Menunggu Penghapusan', 'Dihapuskan'];
export const CONDITIONS = ['Baik', 'Rusak Ringan', 'Rusak Berat'];
export const LOAN_STATUS = ['Diajukan', 'Disetujui', 'Dipinjam', 'Dikembalikan', 'Terlambat', 'Ditolak', 'Dibatalkan'];
export const MAINT_STATUS = ['Terjadwal', 'Berjalan', 'Selesai', 'Dibatalkan'];
export const DAMAGE_STATUS = ['Dilaporkan', 'Divalidasi', 'Ditugaskan', 'Selesai', 'Ditolak'];
export const SEVERITY = ['Ringan', 'Sedang', 'Berat'];
