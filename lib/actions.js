'use server';
import { headers, cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import bcrypt from 'bcryptjs';
import { query, tx } from './db';
import { getSession } from './session';
import { signToken, COOKIE, cookieOpts } from './token';
import { ROLES, CONDITIONS, SEVERITY } from './constants';
import { AppError, lockAsset, transitionAsset, logHistory, notify, notifyRoles } from './engine';
import { saveFile } from './storage';

/* ---------------- helper ---------------- */
function flash(path, type, text) {
  redirect(`${path}${path.includes('?') ? '&' : '?'}${type}=${encodeURIComponent(text)}`);
}
function ipOf() {
  const h = headers();
  return (h.get('x-forwarded-for') || '').split(',')[0].trim() || h.get('x-real-ip') || null;
}
const S = (v) => (typeof v === 'string' ? v.trim() : '');
const slugOf = (s) => ROLES[s.role].slug;

async function authz(roles) {
  const s = await getSession();
  if (!s) redirect('/login');
  if (roles && !roles.includes(s.role)) {
    redirect(`/${slugOf(s)}/dashboard?err=${encodeURIComponent('Peran Anda tidak berwenang melakukan aksi ini (HTTP 403)')}`);
  }
  return s;
}
function backTo(fd, s, def) {
  const b = S(fd.get('back'));
  return b.startsWith(`/${slugOf(s)}/`) && !b.includes('//') ? b.split('?')[0] : def;
}
const DUP = [
  ['uq_loans_active_asset', 'Aset sudah memiliki peminjaman aktif (HTTP 409)'],
  ['nomor_seri', 'Nomor seri sudah terdaftar'],
  ['users_email', 'Email sudah terdaftar'],
  ['uq_locations', 'Lokasi tersebut sudah ada'],
];
async function run(path, okMsg, fn) {
  let r;
  try {
    r = await fn();
  } catch (e) {
    if (e?.isAppError) return flash(path, 'err', e.message);
    if (e?.code === '23505') return flash(path, 'err', DUP.find(([k]) => (e.constraint || '').includes(k))?.[1] || 'Data duplikat (HTTP 409)');
    console.error(e);
    return flash(path, 'err', 'Terjadi kesalahan pada server');
  }
  flash(r?.to || path, 'ok', r?.msg || okMsg);
}
const intOrNull = (v) => {
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
};

/* ---------------- auth ---------------- */
export async function login(fd) {
  const email = S(fd.get('email')).toLowerCase();
  const pw = String(fd.get('password') || '');
  const { rows } = await query('SELECT * FROM users WHERE lower(email)=$1', [email]);
  const u = rows[0];
  if (!u || !u.is_active || !(await bcrypt.compare(pw, u.password_hash))) {
    return flash('/login', 'err', 'Email atau kata sandi salah, atau akun nonaktif');
  }
  const token = await signToken({ uid: u.id, role: u.role, nama: u.nama, email: u.email });
  cookies().set(COOKIE, token, cookieOpts);
  redirect(`/${ROLES[u.role].slug}/dashboard`);
}

export async function logout() {
  cookies().delete(COOKIE);
  redirect('/login');
}

export async function changePassword(fd) {
  const s = await authz();
  const path = `/${slugOf(s)}/profile`;
  await run(path, 'Kata sandi berhasil diubah', async () => {
    const oldPw = String(fd.get('old') || ''), n1 = String(fd.get('new') || ''), n2 = String(fd.get('confirm') || '');
    if (n1.length < 8) throw new AppError('Kata sandi baru minimal 8 karakter', 422);
    if (n1 !== n2) throw new AppError('Konfirmasi kata sandi tidak cocok', 422);
    const { rows } = await query('SELECT password_hash FROM users WHERE id=$1', [s.uid]);
    if (!rows[0] || !(await bcrypt.compare(oldPw, rows[0].password_hash))) throw new AppError('Kata sandi lama salah', 422);
    await query('UPDATE users SET password_hash=$2 WHERE id=$1', [s.uid, await bcrypt.hash(n1, 10)]);
  });
}

/* ---------------- users & master data (SysAdmin) ---------------- */
export async function createUser(fd) {
  const s = await authz(['SYSADMIN']);
  await run('/sysadmin/users', 'Akun berhasil ditambahkan', async () => {
    const nama = S(fd.get('nama')), email = S(fd.get('email')).toLowerCase(), role = S(fd.get('role')), pw = String(fd.get('password') || '');
    if (!nama || !email || !ROLES[role]) throw new AppError('Nama, email, dan peran wajib diisi', 422);
    if (pw.length < 8) throw new AppError('Kata sandi awal minimal 8 karakter', 422);
    await query('INSERT INTO users (nama,email,nim_nip,password_hash,role) VALUES ($1,$2,$3,$4,$5)', [nama, email, S(fd.get('nim_nip')) || null, await bcrypt.hash(pw, 10), role]);
  });
}

export async function updateUser(fd) {
  const s = await authz(['SYSADMIN']);
  await run('/sysadmin/users', 'Akun diperbarui', async () => {
    const id = S(fd.get('id')), role = S(fd.get('role')), active = S(fd.get('is_active')) === 'true';
    if (!ROLES[role]) throw new AppError('Peran tidak valid', 422);
    if (id === s.uid && (!active || role !== s.role)) throw new AppError('Anda tidak dapat menonaktifkan atau mengubah peran akun sendiri', 409);
    await query('UPDATE users SET role=$2, is_active=$3 WHERE id=$1', [id, role, active]);
  });
}

export async function createCategory(fd) {
  await authz(['SYSADMIN']);
  await run('/sysadmin/master', 'Kategori ditambahkan', async () => {
    const nama = S(fd.get('nama'));
    if (!nama) throw new AppError('Nama kategori wajib diisi', 422);
    await query('INSERT INTO asset_categories (parent_id,nama,dapat_dipinjam,interval_pemeliharaan_hari) VALUES ($1,$2,$3,$4)', [S(fd.get('parent_id')) || null, nama, fd.get('dapat_dipinjam') === 'on', intOrNull(fd.get('interval'))]);
  });
}

export async function updateCategory(fd) {
  await authz(['SYSADMIN']);
  await run('/sysadmin/master', 'Kategori diperbarui', async () => {
    const nama = S(fd.get('nama'));
    if (!nama) throw new AppError('Nama kategori wajib diisi', 422);
    await query('UPDATE asset_categories SET nama=$2, dapat_dipinjam=$3, interval_pemeliharaan_hari=$4 WHERE id=$1', [S(fd.get('id')), nama, fd.get('dapat_dipinjam') === 'on', intOrNull(fd.get('interval'))]);
  });
}

export async function createLocation(fd) {
  await authz(['SYSADMIN']);
  await run('/sysadmin/master', 'Lokasi ditambahkan', async () => {
    const gedung = S(fd.get('gedung')), ruang = S(fd.get('ruang'));
    if (!gedung || !ruang) throw new AppError('Gedung dan ruang wajib diisi', 422);
    await query('INSERT INTO locations (gedung,ruang,rak) VALUES ($1,$2,$3)', [gedung, ruang, S(fd.get('rak')) || null]);
  });
}

export async function setCategoryInterval(fd) {
  await authz(['LAB_HEAD']);
  await run('/kepala-lab/intervals', 'Interval pemeliharaan disimpan', async () => {
    await query('UPDATE asset_categories SET interval_pemeliharaan_hari=$2 WHERE id=$1', [S(fd.get('id')), intOrNull(fd.get('interval'))]);
  });
}

/* ---------------- aset ---------------- */
export async function createAsset(fd) {
  const s = await authz(['LAB_STAFF']);
  const ip = ipOf();
  await run('/laboran/assets/new', 'Aset berhasil diregistrasi dengan status Terdaftar', async () => {
    const nama = S(fd.get('nama')), nomor_seri = S(fd.get('nomor_seri')), category_id = S(fd.get('category_id')), location_id = S(fd.get('location_id'));
    const kondisi = CONDITIONS.includes(S(fd.get('kondisi'))) ? S(fd.get('kondisi')) : 'Baik';
    if (!nama || !nomor_seri || !category_id || !location_id) throw new AppError('Nama, nomor seri, kategori, dan lokasi wajib diisi', 422);
    let foto = null;
    const f = fd.get('foto');
    if (f && typeof f === 'object' && f.size > 0) foto = await saveFile(f);
    return tx(async (c) => {
      await c.query('SELECT pg_advisory_xact_lock(7001)');
      const y = (await c.query('SELECT EXTRACT(YEAR FROM now())::int AS y')).rows[0].y;
      const n = (await c.query(`SELECT COALESCE(MAX(SUBSTRING(kode_aset FROM 10)::int),0)+1 AS n FROM assets WHERE kode_aset LIKE $1`, [`AST/${y}/%`])).rows[0].n;
      const kode = `AST/${y}/${String(n).padStart(4, '0')}`;
      const r = await c.query(
        `INSERT INTO assets (kode_aset,nama,merek_model,nomor_seri,category_id,location_id,kondisi,dapat_dipinjam,tahun_perolehan,sumber_dana,foto_path,checksum_sha256)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
        [kode, nama, S(fd.get('merek_model')) || null, nomor_seri, category_id, location_id, kondisi, fd.get('dapat_dipinjam') === 'on', intOrNull(fd.get('tahun_perolehan')), S(fd.get('sumber_dana')) || null, foto?.name || null, foto?.sha256 || null]
      );
      const a = r.rows[0];
      await logHistory(c, { assetId: a.id, actorId: s.uid, ip, aksi: 'REGISTRASI', after: { kode_aset: kode, status: a.status, kondisi: a.kondisi } });
      return { to: `/laboran/assets/${a.id}`, msg: `Aset ${kode} terdaftar. Lakukan verifikasi fisik & label QR agar berstatus Tersedia.` };
    });
  });
}

export async function updateAsset(fd) {
  const s = await authz(['LAB_STAFF']);
  const ip = ipOf();
  const id = S(fd.get('id'));
  await run(backTo(fd, s, `/laboran/assets/${id}`), 'Data aset diperbarui', async () => {
    const nama = S(fd.get('nama'));
    if (!nama) throw new AppError('Nama aset wajib diisi', 422);
    await tx(async (c) => {
      const a = await lockAsset(c, id);
      const r = await c.query('UPDATE assets SET nama=$2, merek_model=$3, tahun_perolehan=$4, sumber_dana=$5, dapat_dipinjam=$6 WHERE id=$1 RETURNING nama,merek_model,tahun_perolehan,sumber_dana,dapat_dipinjam', [id, nama, S(fd.get('merek_model')) || null, intOrNull(fd.get('tahun_perolehan')), S(fd.get('sumber_dana')) || null, fd.get('dapat_dipinjam') === 'on']);
      await logHistory(c, { assetId: id, actorId: s.uid, ip, aksi: 'UBAH_DATA', before: { nama: a.nama, merek_model: a.merek_model, tahun_perolehan: a.tahun_perolehan, sumber_dana: a.sumber_dana, dapat_dipinjam: a.dapat_dipinjam }, after: r.rows[0] });
    });
  });
}

export async function verifyAsset(fd) {
  const s = await authz(['LAB_STAFF']);
  const ip = ipOf();
  const id = S(fd.get('id'));
  await run(backTo(fd, s, `/laboran/assets/${id}`), 'Aset terverifikasi, label QR siap dicetak. Status: Tersedia', async () => {
    await tx(async (c) => transitionAsset(c, await lockAsset(c, id), 'Tersedia', { actorId: s.uid, ip, aksi: 'VERIFIKASI' }));
  });
}

export async function uploadAttachment(fd) {
  const s = await authz(['LAB_STAFF']);
  const ip = ipOf();
  const id = S(fd.get('id'));
  await run(backTo(fd, s, `/laboran/assets/${id}`), 'Foto/lampiran diunggah', async () => {
    const f = fd.get('foto');
    if (!f || typeof f !== 'object' || !f.size) throw new AppError('Pilih berkas terlebih dahulu', 422);
    const saved = await saveFile(f);
    await tx(async (c) => {
      const a = await lockAsset(c, id);
      await c.query('UPDATE assets SET foto_path=$2, checksum_sha256=$3 WHERE id=$1', [id, saved.name, saved.sha256]);
      await logHistory(c, { assetId: id, actorId: s.uid, ip, aksi: 'LAMPIRAN', before: { foto_path: a.foto_path }, after: { foto_path: saved.name, checksum_sha256: saved.sha256 } });
    });
  });
}

export async function moveAsset(fd) {
  const s = await authz(['LAB_STAFF']);
  const ip = ipOf();
  const id = S(fd.get('id'));
  await run(backTo(fd, s, `/laboran/assets/${id}`), 'Lokasi aset dipindahkan', async () => {
    const loc = S(fd.get('location_id'));
    await tx(async (c) => {
      const a = await lockAsset(c, id);
      if (a.status === 'Dihapuskan') throw new AppError('Aset yang dihapuskan tidak dapat dimutasi', 409);
      if (a.location_id === loc) throw new AppError('Lokasi tujuan sama dengan lokasi saat ini', 422);
      const names = (await c.query('SELECT id, gedung||\' / \'||ruang||COALESCE(\' / \'||rak,\'\') AS n FROM locations WHERE id = ANY($1::uuid[])', [[a.location_id, loc]])).rows;
      const nm = (x) => names.find((r) => r.id === x)?.n;
      if (!nm(loc)) throw new AppError('Lokasi tujuan tidak ditemukan', 404);
      await c.query('UPDATE assets SET location_id=$2 WHERE id=$1', [id, loc]);
      await logHistory(c, { assetId: id, actorId: s.uid, ip, aksi: 'MUTASI_LOKASI', before: { lokasi: nm(a.location_id) }, after: { lokasi: nm(loc) } });
    });
  });
}

export async function updateCondition(fd) {
  const s = await authz(['LAB_STAFF', 'TECHNICIAN']);
  const ip = ipOf();
  const id = S(fd.get('id'));
  await run(backTo(fd, s, `/${slugOf(s)}/assets/${id}`), 'Kondisi aset diperbarui', async () => {
    const k = S(fd.get('kondisi'));
    if (!CONDITIONS.includes(k)) throw new AppError('Kondisi tidak valid', 422);
    await tx(async (c) => {
      const a = await lockAsset(c, id);
      if (a.status === 'Dihapuskan') throw new AppError('Aset yang dihapuskan tidak dapat diubah', 409);
      await c.query('UPDATE assets SET kondisi=$2 WHERE id=$1', [id, k]);
      await logHistory(c, { assetId: id, actorId: s.uid, ip, aksi: 'UBAH_KONDISI', before: { kondisi: a.kondisi }, after: { kondisi: k } });
    });
  });
}

export async function requestDisposal(fd) {
  const s = await authz(['LAB_STAFF', 'TECHNICIAN']);
  const ip = ipOf();
  const id = S(fd.get('id'));
  await run(backTo(fd, s, `/${slugOf(s)}/assets/${id}`), 'Pengajuan penghapusan dikirim ke Kepala Laboratorium', async () => {
    await tx(async (c) => {
      const a = await transitionAsset(c, await lockAsset(c, id), 'Menunggu Penghapusan', { actorId: s.uid, ip, aksi: 'AJUKAN_PENGHAPUSAN' });
      await notifyRoles(c, ['LAB_HEAD'], { tipe: 'DISPOSAL_REQUEST', pesan: `Aset ${a.kode_aset} (${a.nama}) diajukan untuk dihapuskan.`, refType: 'asset', refId: id, event: `DSP:${id}:REQ` });
    });
  });
}

export async function approveDisposal(fd) {
  const s = await authz(['LAB_HEAD']);
  const ip = ipOf();
  const id = S(fd.get('id'));
  await run(backTo(fd, s, '/kepala-lab/disposal'), 'Penghapusan disetujui. Status aset: Dihapuskan', async () => {
    await tx(async (c) => {
      const a = await transitionAsset(c, await lockAsset(c, id), 'Dihapuskan', { actorId: s.uid, ip, aksi: 'SETUJUI_PENGHAPUSAN' });
      await notifyRoles(c, ['LAB_STAFF'], { tipe: 'DISPOSAL_APPROVED', pesan: `Penghapusan aset ${a.kode_aset} disetujui Kepala Laboratorium.`, refType: 'asset', refId: id, event: `DSP:${id}:OK` });
    });
  });
}

/* ---------------- peminjaman ---------------- */
export async function createLoan(fd) {
  const s = await authz(['BORROWER']);
  const id = S(fd.get('asset_id'));
  await run(`/peminjam/assets/${id}`, 'Pengajuan peminjaman terkirim', async () => {
    const tujuan = S(fd.get('tujuan')), t1 = S(fd.get('tgl_pinjam')), t2 = S(fd.get('tgl_rencana_kembali'));
    if (!tujuan || !t1 || !t2) throw new AppError('Tujuan dan tanggal wajib diisi', 422);
    if (t2 < t1) throw new AppError('Tanggal rencana kembali tidak boleh sebelum tanggal pinjam', 422);
    return tx(async (c) => {
      const a = (await c.query('SELECT * FROM assets WHERE id=$1', [id])).rows[0];
      if (!a || a.status !== 'Tersedia' || !a.dapat_dipinjam) throw new AppError('Aset tidak tersedia untuk dipinjam (HTTP 409)', 409);
      await c.query('SELECT pg_advisory_xact_lock(7002)');
      const ym = (await c.query(`SELECT to_char(now(),'YYYY/MM') AS ym`)).rows[0].ym;
      const n = (await c.query(`SELECT COALESCE(MAX(SUBSTRING(nomor_pinjam FROM 13)::int),0)+1 AS n FROM loans WHERE nomor_pinjam LIKE $1`, [`PJM/${ym}/%`])).rows[0].n;
      const nomor = `PJM/${ym}/${String(n).padStart(4, '0')}`;
      const r = await c.query('INSERT INTO loans (nomor_pinjam,asset_id,borrower_id,tujuan,tgl_pinjam,tgl_rencana_kembali) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id', [nomor, id, s.uid, tujuan, t1, t2]);
      await notifyRoles(c, ['LAB_STAFF'], { tipe: 'LOAN_REQUEST', pesan: `Pengajuan peminjaman ${nomor} untuk ${a.nama} menunggu keputusan.`, refType: 'loan', refId: r.rows[0].id, event: `LOAN:${r.rows[0].id}:NEW` });
      return { to: '/peminjam/loans', msg: `Pengajuan ${nomor} terkirim (status Diajukan)` };
    });
  });
}

export async function cancelLoan(fd) {
  const s = await authz(['BORROWER']);
  await run('/peminjam/loans', 'Pengajuan dibatalkan', async () => {
    const r = await query(`UPDATE loans SET status='Dibatalkan' WHERE id=$1 AND borrower_id=$2 AND status IN ('Diajukan','Disetujui') RETURNING id`, [S(fd.get('id')), s.uid]);
    if (!r.rowCount) throw new AppError('Peminjaman tidak dapat dibatalkan pada status ini (HTTP 409)', 409);
  });
}

export async function approveLoan(fd) {
  const s = await authz(['LAB_STAFF']);
  await run('/laboran/loans', 'Peminjaman disetujui. Lanjutkan ke serah terima', async () => {
    await tx(async (c) => {
      const l = (await c.query('SELECT * FROM loans WHERE id=$1 FOR UPDATE', [S(fd.get('id'))])).rows[0];
      if (!l || l.status !== 'Diajukan') throw new AppError('Hanya pengajuan berstatus Diajukan yang dapat disetujui (HTTP 409)', 409);
      const a = await lockAsset(c, l.asset_id);
      if (a.status !== 'Tersedia') throw new AppError(`Aset berstatus ${a.status}, tidak dapat disetujui (HTTP 409)`, 409);
      await c.query(`UPDATE loans SET status='Disetujui', approver_id=$2 WHERE id=$1`, [l.id, s.uid]);
      await notify(c, { userIds: [l.borrower_id], tipe: 'LOAN_APPROVED', pesan: `Peminjaman ${l.nomor_pinjam} disetujui. Silakan ambil alat di laboratorium.`, refType: 'loan', refId: l.id, event: `LOAN:${l.id}:APPROVED` });
    });
  });
}

export async function rejectLoan(fd) {
  const s = await authz(['LAB_STAFF']);
  await run('/laboran/loans', 'Peminjaman ditolak', async () => {
    const alasan = S(fd.get('alasan'));
    if (!alasan) throw new AppError('Alasan penolakan wajib diisi', 422);
    await tx(async (c) => {
      const l = (await c.query('SELECT * FROM loans WHERE id=$1 FOR UPDATE', [S(fd.get('id'))])).rows[0];
      if (!l || l.status !== 'Diajukan') throw new AppError('Hanya pengajuan berstatus Diajukan yang dapat ditolak (HTTP 409)', 409);
      await c.query(`UPDATE loans SET status='Ditolak', approver_id=$2, alasan_penolakan=$3 WHERE id=$1`, [l.id, s.uid, alasan]);
      await notify(c, { userIds: [l.borrower_id], tipe: 'LOAN_REJECTED', pesan: `Peminjaman ${l.nomor_pinjam} ditolak: ${alasan}`, refType: 'loan', refId: l.id, event: `LOAN:${l.id}:REJECTED` });
    });
  });
}

// Transaksi atomik serah terima (REQ-FUN-09 / REQ-NFR-01)
export async function handoverLoan(fd) {
  const s = await authz(['LAB_STAFF']);
  const ip = ipOf();
  await run('/laboran/loans', 'Serah terima berhasil. Status peminjaman & aset: Dipinjam', async () => {
    const kondisi = S(fd.get('kondisi_awal'));
    if (!CONDITIONS.includes(kondisi)) throw new AppError('Kondisi awal wajib dipilih', 422);
    await tx(async (c) => {
      const l = (await c.query('SELECT * FROM loans WHERE id=$1 FOR UPDATE', [S(fd.get('id'))])).rows[0];
      if (!l || l.status !== 'Disetujui') throw new AppError('Peminjaman harus berstatus Disetujui (HTTP 409)', 409);
      const a = await lockAsset(c, l.asset_id);
      if (a.status !== 'Tersedia') throw new AppError(`Aset berstatus ${a.status}, bukan Tersedia (HTTP 409)`, 409);
      await c.query(`UPDATE loans SET status='Dipinjam', kondisi_awal=$2, approver_id=COALESCE(approver_id,$3) WHERE id=$1`, [l.id, kondisi, s.uid]);
      await transitionAsset(c, a, 'Dipinjam', { actorId: s.uid, ip, aksi: 'SERAH_TERIMA', kondisi });
      await notify(c, { userIds: [l.borrower_id], tipe: 'LOAN_HANDOVER', pesan: `Alat pada ${l.nomor_pinjam} telah diserahterimakan. Tenggat kembali: ${l.tgl_rencana_kembali}.`, refType: 'loan', refId: l.id, event: `LOAN:${l.id}:HANDOVER` });
    });
  });
}

export async function returnLoan(fd) {
  const s = await authz(['LAB_STAFF']);
  const ip = ipOf();
  await run('/laboran/loans', 'Pengembalian dicatat', async () => {
    const kondisi = S(fd.get('kondisi_akhir'));
    if (!CONDITIONS.includes(kondisi)) throw new AppError('Kondisi akhir wajib dipilih', 422);
    await tx(async (c) => {
      const l = (await c.query('SELECT * FROM loans WHERE id=$1 FOR UPDATE', [S(fd.get('id'))])).rows[0];
      if (!l || !['Dipinjam', 'Terlambat'].includes(l.status)) throw new AppError('Peminjaman harus berstatus Dipinjam atau Terlambat (HTTP 409)', 409);
      const a = await lockAsset(c, l.asset_id);
      await c.query(`UPDATE loans SET status='Dikembalikan', tgl_kembali=CURRENT_DATE, kondisi_akhir=$2 WHERE id=$1`, [l.id, kondisi]);
      if (kondisi === 'Baik') {
        await transitionAsset(c, a, 'Tersedia', { actorId: s.uid, ip, aksi: 'PENGEMBALIAN', kondisi });
      } else {
        await transitionAsset(c, a, 'Rusak', { actorId: s.uid, ip, aksi: 'PENGEMBALIAN_RUSAK', kondisi });
        const d = await c.query(
          `INSERT INTO damage_reports (asset_id,reporter_id,loan_id,tingkat,deskripsi) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
          [a.id, s.uid, l.id, kondisi === 'Rusak Berat' ? 'Berat' : 'Ringan', `Laporan otomatis: aset dikembalikan dalam kondisi ${kondisi} (peminjaman ${l.nomor_pinjam}).`]
        );
        await notifyRoles(c, ['LAB_STAFF'], { tipe: 'DAMAGE_NEW', pesan: `Aset ${a.kode_aset} dikembalikan rusak. Laporan kerusakan otomatis dibuat.`, refType: 'damage', refId: d.rows[0].id, event: `DMG:${d.rows[0].id}:NEW` });
      }
      await notify(c, { userIds: [l.borrower_id], tipe: 'LOAN_RETURNED', pesan: `Pengembalian ${l.nomor_pinjam} telah dicatat (kondisi akhir: ${kondisi}).`, refType: 'loan', refId: l.id, event: `LOAN:${l.id}:RETURNED` });
    });
  });
}

/* ---------------- pemeliharaan ---------------- */
export async function createSchedule(fd) {
  const s = await authz(['LAB_STAFF']);
  await run('/laboran/maintenance', 'Jadwal pemeliharaan dibuat', async () => {
    const kode = S(fd.get('kode_aset')).toUpperCase(), tech = S(fd.get('technician_id')) || null, jenis = S(fd.get('jenis')), tgl = S(fd.get('tgl_jadwal'));
    if (!kode || !tgl || !['Preventif', 'Korektif'].includes(jenis)) throw new AppError('Kode aset, jenis, dan tanggal wajib diisi', 422);
    const a = (await query('SELECT id,nama,kode_aset,status FROM assets WHERE kode_aset=$1', [kode])).rows[0];
    if (!a) throw new AppError(`Aset dengan kode ${kode} tidak ditemukan`, 404);
    if (['Dihapuskan', 'Menunggu Penghapusan', 'Terdaftar'].includes(a.status)) throw new AppError(`Aset berstatus ${a.status} tidak dapat dijadwalkan`, 409);
    await tx(async (c) => {
      const r = await c.query('INSERT INTO maintenance_schedules (asset_id,technician_id,jenis,tgl_jadwal) VALUES ($1,$2,$3,$4) RETURNING id', [a.id, tech, jenis, tgl]);
      if (tech) await notify(c, { userIds: [tech], tipe: 'MAINTENANCE_ASSIGNED', pesan: `Anda ditugaskan ${jenis.toLowerCase()} untuk ${a.kode_aset} (${a.nama}) pada ${tgl}.`, refType: 'maintenance', refId: r.rows[0].id, event: `MNT:${r.rows[0].id}:ASSIGNED` });
    });
  });
}

export async function assignTechnician(fd) {
  await authz(['LAB_STAFF']);
  await run('/laboran/maintenance', 'Teknisi ditugaskan', async () => {
    const id = S(fd.get('id')), tech = S(fd.get('technician_id'));
    if (!tech) throw new AppError('Pilih teknisi', 422);
    const r = await query(`UPDATE maintenance_schedules SET technician_id=$2 WHERE id=$1 AND status='Terjadwal' RETURNING id`, [id, tech]);
    if (!r.rowCount) throw new AppError('Jadwal tidak dapat diubah pada status ini', 409);
    await notify({ query }, { userIds: [tech], tipe: 'MAINTENANCE_ASSIGNED', pesan: 'Anda ditugaskan pada jadwal pemeliharaan baru.', refType: 'maintenance', refId: id, event: `MNT:${id}:ASSIGNED:${tech}` });
  });
}

export async function cancelSchedule(fd) {
  await authz(['LAB_STAFF']);
  await run('/laboran/maintenance', 'Jadwal dibatalkan', async () => {
    const r = await query(`UPDATE maintenance_schedules SET status='Dibatalkan' WHERE id=$1 AND status='Terjadwal' RETURNING id`, [S(fd.get('id'))]);
    if (!r.rowCount) throw new AppError('Hanya jadwal Terjadwal yang dapat dibatalkan', 409);
  });
}

export async function startMaintenance(fd) {
  const s = await authz(['TECHNICIAN']);
  const ip = ipOf();
  await run('/teknisi/maintenance', 'Pekerjaan dimulai', async () => {
    await tx(async (c) => {
      const m = (await c.query('SELECT * FROM maintenance_schedules WHERE id=$1 FOR UPDATE', [S(fd.get('id'))])).rows[0];
      if (!m || m.technician_id !== s.uid) throw new AppError('Jadwal ini bukan penugasan Anda', 403);
      if (m.status !== 'Terjadwal') throw new AppError('Jadwal sudah dimulai atau selesai (HTTP 409)', 409);
      const a = await lockAsset(c, m.asset_id);
      if (m.jenis === 'Preventif') {
        await transitionAsset(c, a, 'Dalam Pemeliharaan', { actorId: s.uid, ip, aksi: 'MULAI_PEMELIHARAAN' });
      } else if (a.status !== 'Dalam Perbaikan') {
        throw new AppError(`Perbaikan korektif membutuhkan aset berstatus Dalam Perbaikan (saat ini ${a.status})`, 409);
      }
      await c.query(`UPDATE maintenance_schedules SET status='Berjalan' WHERE id=$1`, [m.id]);
    });
  });
}

export async function completeMaintenance(fd) {
  const s = await authz(['TECHNICIAN']);
  const ip = ipOf();
  await run('/teknisi/maintenance', 'Hasil pekerjaan dicatat', async () => {
    const hasil = S(fd.get('hasil')), outcome = S(fd.get('outcome')), kondisi = CONDITIONS.includes(S(fd.get('kondisi'))) ? S(fd.get('kondisi')) : 'Baik';
    if (!hasil) throw new AppError('Hasil pekerjaan wajib diisi', 422);
    await tx(async (c) => {
      const m = (await c.query('SELECT * FROM maintenance_schedules WHERE id=$1 FOR UPDATE', [S(fd.get('id'))])).rows[0];
      if (!m || m.technician_id !== s.uid) throw new AppError('Jadwal ini bukan penugasan Anda', 403);
      if (m.status !== 'Berjalan') throw new AppError('Jadwal harus berstatus Berjalan (HTTP 409)', 409);
      const a = await lockAsset(c, m.asset_id);
      await c.query(`UPDATE maintenance_schedules SET status='Selesai', hasil=$2, selesai_pada=now() WHERE id=$1`, [m.id, hasil]);
      if (m.jenis === 'Preventif') {
        if (outcome === 'rusak') {
          const k = kondisi === 'Baik' ? 'Rusak Ringan' : kondisi;
          await transitionAsset(c, a, 'Rusak', { actorId: s.uid, ip, aksi: 'TEMUAN_KERUSAKAN', kondisi: k });
          const d = await c.query(`INSERT INTO damage_reports (asset_id,reporter_id,tingkat,deskripsi,status) VALUES ($1,$2,$3,$4,'Divalidasi') RETURNING id`, [a.id, s.uid, k === 'Rusak Berat' ? 'Berat' : 'Ringan', `Temuan saat pemeliharaan preventif: ${hasil}`]);
          await notifyRoles(c, ['LAB_STAFF'], { tipe: 'DAMAGE_FOUND', pesan: `Teknisi menemukan kerusakan pada ${a.kode_aset}. Tugaskan perbaikan.`, refType: 'damage', refId: d.rows[0].id, event: `DMG:${d.rows[0].id}:NEW` });
        } else {
          await transitionAsset(c, a, 'Tersedia', { actorId: s.uid, ip, aksi: 'PEMELIHARAAN_SELESAI', kondisi });
          const iv = (await c.query('SELECT interval_pemeliharaan_hari AS i FROM asset_categories WHERE id=$1', [a.category_id])).rows[0]?.i;
          if (iv) {
            const nx = await c.query(`INSERT INTO maintenance_schedules (asset_id,technician_id,jenis,tgl_jadwal) VALUES ($1,$2,'Preventif', CURRENT_DATE + $3::int) RETURNING id`, [a.id, s.uid, iv]);
            await notify(c, { userIds: [s.uid], tipe: 'MAINTENANCE_NEXT', pesan: `Jadwal pemeliharaan berikutnya untuk ${a.kode_aset} dibuat otomatis (+${iv} hari).`, refType: 'maintenance', refId: nx.rows[0].id, event: `MNT:${nx.rows[0].id}:AUTO` });
          }
        }
      } else {
        const reps = await c.query(`UPDATE damage_reports SET status='Selesai' WHERE asset_id=$1 AND status='Ditugaskan' AND handled_by=$2 RETURNING id, reporter_id`, [a.id, s.uid]);
        if (outcome === 'tidak_dapat') {
          await transitionAsset(c, a, 'Menunggu Penghapusan', { actorId: s.uid, ip, aksi: 'AJUKAN_PENGHAPUSAN', kondisi: 'Rusak Berat' });
          await notifyRoles(c, ['LAB_HEAD'], { tipe: 'DISPOSAL_REQUEST', pesan: `Aset ${a.kode_aset} tidak dapat diperbaiki dan diajukan untuk dihapuskan.`, refType: 'asset', refId: a.id, event: `DSP:${a.id}:REQ` });
        } else {
          await transitionAsset(c, a, 'Tersedia', { actorId: s.uid, ip, aksi: 'PERBAIKAN_SELESAI', kondisi });
        }
        for (const r of reps.rows) {
          await notify(c, { userIds: [r.reporter_id], tipe: 'DAMAGE_DONE', pesan: `Laporan kerusakan ${a.kode_aset} selesai ditindaklanjuti.`, refType: 'damage', refId: r.id, event: `DMG:${r.id}:DONE` });
        }
      }
    });
  });
}

/* ---------------- laporan kerusakan ---------------- */
export async function createDamage(fd) {
  const s = await authz(['BORROWER', 'LAB_STAFF']);
  const id = S(fd.get('asset_id'));
  await run(backTo(fd, s, `/${slugOf(s)}/assets/${id}`), 'Laporan kerusakan terkirim', async () => {
    const tingkat = S(fd.get('tingkat')), deskripsi = S(fd.get('deskripsi'));
    if (!SEVERITY.includes(tingkat) || !deskripsi) throw new AppError('Tingkat keparahan dan deskripsi wajib diisi', 422);
    let foto = null;
    const f = fd.get('foto');
    if (f && typeof f === 'object' && f.size > 0) foto = await saveFile(f);
    await tx(async (c) => {
      const a = (await c.query('SELECT * FROM assets WHERE id=$1', [id])).rows[0];
      if (!a || a.status === 'Dihapuskan') throw new AppError('Aset tidak ditemukan atau sudah dihapuskan', 404);
      const r = await c.query('INSERT INTO damage_reports (asset_id,reporter_id,tingkat,deskripsi,foto_path) VALUES ($1,$2,$3,$4,$5) RETURNING id', [id, s.uid, tingkat, deskripsi, foto?.name || null]);
      await notifyRoles(c, ['LAB_STAFF'], { tipe: 'DAMAGE_NEW', pesan: `Laporan kerusakan baru untuk ${a.kode_aset} (${a.nama}), tingkat ${tingkat}.`, refType: 'damage', refId: r.rows[0].id, event: `DMG:${r.rows[0].id}:NEW` });
    });
  });
}

export async function validateDamage(fd) {
  const s = await authz(['LAB_STAFF']);
  const ip = ipOf();
  await run('/laboran/damage-reports', 'Laporan divalidasi. Aset ditandai Rusak', async () => {
    await tx(async (c) => {
      const d = (await c.query('SELECT * FROM damage_reports WHERE id=$1 FOR UPDATE', [S(fd.get('id'))])).rows[0];
      if (!d || d.status !== 'Dilaporkan') throw new AppError('Hanya laporan berstatus Dilaporkan yang dapat divalidasi (HTTP 409)', 409);
      const a = await lockAsset(c, d.asset_id);
      if (['Tersedia', 'Dalam Pemeliharaan'].includes(a.status)) {
        await transitionAsset(c, a, 'Rusak', { actorId: s.uid, ip, aksi: 'VALIDASI_KERUSAKAN', kondisi: d.tingkat === 'Berat' ? 'Rusak Berat' : 'Rusak Ringan' });
      } else if (!['Rusak', 'Dalam Perbaikan'].includes(a.status)) {
        throw new AppError(`Aset berstatus ${a.status}; selesaikan prosesnya (mis. pengembalian) sebelum validasi (HTTP 409)`, 409);
      }
      await c.query(`UPDATE damage_reports SET status='Divalidasi' WHERE id=$1`, [d.id]);
      await notify(c, { userIds: [d.reporter_id], tipe: 'DAMAGE_VALIDATED', pesan: `Laporan kerusakan ${a.kode_aset} telah divalidasi.`, refType: 'damage', refId: d.id, event: `DMG:${d.id}:VALID` });
    });
  });
}

export async function rejectDamage(fd) {
  await authz(['LAB_STAFF']);
  await run('/laboran/damage-reports', 'Laporan ditolak', async () => {
    const alasan = S(fd.get('alasan'));
    if (!alasan) throw new AppError('Alasan penolakan wajib diisi', 422);
    await tx(async (c) => {
      const d = (await c.query('SELECT * FROM damage_reports WHERE id=$1 FOR UPDATE', [S(fd.get('id'))])).rows[0];
      if (!d || d.status !== 'Dilaporkan') throw new AppError('Hanya laporan berstatus Dilaporkan yang dapat ditolak (HTTP 409)', 409);
      await c.query(`UPDATE damage_reports SET status='Ditolak' WHERE id=$1`, [d.id]);
      await notify(c, { userIds: [d.reporter_id], tipe: 'DAMAGE_REJECTED', pesan: `Laporan kerusakan Anda ditolak: ${alasan}`, refType: 'damage', refId: d.id, event: `DMG:${d.id}:REJECT` });
    });
  });
}

export async function assignDamage(fd) {
  const s = await authz(['LAB_STAFF']);
  const ip = ipOf();
  await run('/laboran/damage-reports', 'Teknisi ditugaskan. Aset: Dalam Perbaikan', async () => {
    const tech = S(fd.get('technician_id'));
    if (!tech) throw new AppError('Pilih teknisi', 422);
    await tx(async (c) => {
      const d = (await c.query('SELECT * FROM damage_reports WHERE id=$1 FOR UPDATE', [S(fd.get('id'))])).rows[0];
      if (!d || d.status !== 'Divalidasi') throw new AppError('Laporan harus divalidasi terlebih dahulu (HTTP 409)', 409);
      const a = await transitionAsset(c, await lockAsset(c, d.asset_id), 'Dalam Perbaikan', { actorId: s.uid, ip, aksi: 'TUGASKAN_PERBAIKAN' });
      const m = await c.query(`INSERT INTO maintenance_schedules (asset_id,technician_id,jenis,tgl_jadwal) VALUES ($1,$2,'Korektif',CURRENT_DATE) RETURNING id`, [a.id, tech]);
      await c.query(`UPDATE damage_reports SET status='Ditugaskan', handled_by=$2 WHERE id=$1`, [d.id, tech]);
      await notify(c, { userIds: [tech], tipe: 'REPAIR_ASSIGNED', pesan: `Anda ditugaskan memperbaiki ${a.kode_aset} (${a.nama}).`, refType: 'maintenance', refId: m.rows[0].id, event: `MNT:${m.rows[0].id}:ASSIGNED` });
      await notify(c, { userIds: [d.reporter_id], tipe: 'DAMAGE_ASSIGNED', pesan: `Laporan kerusakan ${a.kode_aset} sedang ditangani teknisi.`, refType: 'damage', refId: d.id, event: `DMG:${d.id}:ASSIGNED` });
    });
  });
}

/* ---------------- notifikasi ---------------- */
export async function markRead(fd) {
  const s = await authz();
  await query('UPDATE notifications SET is_read=TRUE WHERE id=$1 AND user_id=$2', [S(fd.get('id')), s.uid]);
  redirect(`/${slugOf(s)}/notifications`);
}
export async function markAllRead() {
  const s = await authz();
  await query(`UPDATE notifications SET is_read=TRUE WHERE user_id=$1 AND channel='IN_APP'`, [s.uid]);
  redirect(`/${slugOf(s)}/notifications`);
}
