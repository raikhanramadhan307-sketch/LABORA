import { pool } from './db';
import { notify, userIdsByRole } from './engine';

// Job penjadwal (SAD Tabel 10). Semua idempoten lewat dedup_key.
export async function loanOverdueScan() {
  const r = await pool.query(
    `UPDATE loans SET status='Terlambat' WHERE status='Dipinjam' AND tgl_rencana_kembali < CURRENT_DATE
     RETURNING id, borrower_id, nomor_pinjam`
  );
  if (!r.rowCount) return 0;
  const staff = await userIdsByRole(pool, ['LAB_STAFF']);
  for (const l of r.rows) {
    await notify(pool, {
      userIds: [l.borrower_id, ...staff],
      tipe: 'LOAN_OVERDUE',
      pesan: `Peminjaman ${l.nomor_pinjam} melewati tanggal rencana kembali (Terlambat).`,
      refType: 'loan',
      refId: l.id,
      event: `LOAN:${l.id}:OVERDUE`,
    });
  }
  return r.rowCount;
}

export async function maintenanceReminder() {
  const r = await pool.query(
    `SELECT s.id, s.technician_id, s.tgl_jadwal, (s.tgl_jadwal - CURRENT_DATE) AS d, a.kode_aset, a.nama
     FROM maintenance_schedules s JOIN assets a ON a.id = s.asset_id
     WHERE s.status='Terjadwal' AND (s.tgl_jadwal - CURRENT_DATE) IN (7,1)`
  );
  const staff = await userIdsByRole(pool, ['LAB_STAFF']);
  for (const s of r.rows) {
    const tag = s.d === 7 ? 'H7' : 'H1';
    await notify(pool, {
      userIds: [s.technician_id, ...staff],
      tipe: 'MAINTENANCE_REMINDER',
      pesan: `Pemeliharaan ${s.kode_aset} (${s.nama}) dijadwalkan ${s.d === 7 ? '7 hari lagi' : 'besok'} (${s.tgl_jadwal}).`,
      refType: 'maintenance',
      refId: s.id,
      event: `MNT:${s.id}:${tag}`,
    });
  }
  return r.rowCount;
}

export async function loanDueReminder() {
  const r = await pool.query(
    `SELECT l.id, l.borrower_id, l.nomor_pinjam, a.nama FROM loans l JOIN assets a ON a.id=l.asset_id
     WHERE l.status='Dipinjam' AND (l.tgl_rencana_kembali - CURRENT_DATE) = 1`
  );
  const staff = await userIdsByRole(pool, ['LAB_STAFF']);
  for (const l of r.rows) {
    await notify(pool, {
      userIds: [l.borrower_id, ...staff],
      tipe: 'LOAN_DUE',
      pesan: `Tenggat pengembalian ${l.nama} (${l.nomor_pinjam}) adalah besok.`,
      refType: 'loan',
      refId: l.id,
      event: `LOAN:${l.id}:H1`,
    });
  }
  return r.rowCount;
}

export async function dispatchNotifications() {
  if (!process.env.SMTP_HOST) return 0;
  const nodemailer = (await import('nodemailer')).default;
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
  const r = await pool.query(
    `SELECT n.id, n.pesan, n.tipe, n.retry_count, u.email FROM notifications n JOIN users u ON u.id=n.user_id
     WHERE n.channel='EMAIL' AND n.status_kirim='pending' AND n.retry_count < 3 ORDER BY n.created_at LIMIT 50`
  );
  for (const n of r.rows) {
    try {
      await transport.sendMail({ from: process.env.SMTP_FROM || 'Labora <no-reply@localhost>', to: n.email, subject: `[Labora] ${n.tipe}`, text: n.pesan });
      await pool.query(`UPDATE notifications SET status_kirim='sent' WHERE id=$1`, [n.id]);
    } catch {
      const rc = n.retry_count + 1;
      await pool.query(`UPDATE notifications SET retry_count=$2, status_kirim=$3 WHERE id=$1`, [n.id, rc, rc >= 3 ? 'failed' : 'pending']);
    }
  }
  return r.rowCount;
}

export async function runScans() {
  await loanOverdueScan();
  await maintenanceReminder();
  await loanDueReminder();
}
