import { isIP } from 'node:net';

export class AppError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.isAppError = true;
    this.status = status;
  }
}

// Mesin status aset terpusat (AD-03): hanya transisi di tabel ini yang sah
const ASSET_TRANSITIONS = new Set(
  [
    ['Terdaftar', 'Tersedia'],
    ['Tersedia', 'Dipinjam'],
    ['Dipinjam', 'Tersedia'],
    ['Dipinjam', 'Rusak'],
    ['Tersedia', 'Dalam Pemeliharaan'],
    ['Dalam Pemeliharaan', 'Tersedia'],
    ['Dalam Pemeliharaan', 'Rusak'],
    ['Tersedia', 'Rusak'],
    ['Rusak', 'Dalam Perbaikan'],
    ['Dalam Perbaikan', 'Tersedia'],
    ['Dalam Perbaikan', 'Menunggu Penghapusan'],
    ['Menunggu Penghapusan', 'Dihapuskan'],
  ].map((p) => p.join('>'))
);

export async function lockAsset(c, id) {
  const r = await c.query('SELECT * FROM assets WHERE id=$1 FOR UPDATE', [id]);
  if (!r.rows[0]) throw new AppError('Aset tidak ditemukan', 404);
  return r.rows[0];
}

// Riwayat perubahan append-only (REQ-NFR-05)
export async function logHistory(c, { assetId, actorId, aksi, before, after, ip }) {
  await c.query(
    'INSERT INTO asset_histories (asset_id, actor_id, aksi, before_state, after_state, ip_address) VALUES ($1,$2,$3,$4,$5,$6)',
    [assetId, actorId || null, aksi, before ? JSON.stringify(before) : null, after ? JSON.stringify(after) : null, ip && isIP(ip) ? ip : null]
  );
}

export async function transitionAsset(c, asset, to, { actorId, ip, aksi, kondisi }) {
  if (!ASSET_TRANSITIONS.has(`${asset.status}>${to}`)) {
    throw new AppError(`Transisi status aset "${asset.status}" → "${to}" tidak diizinkan (HTTP 409)`, 409);
  }
  const k = kondisi || asset.kondisi;
  const r = await c.query('UPDATE assets SET status=$2, kondisi=$3 WHERE id=$1 RETURNING *', [asset.id, to, k]);
  await logHistory(c, {
    assetId: asset.id,
    actorId,
    ip,
    aksi: aksi || 'UBAH_STATUS',
    before: { status: asset.status, kondisi: asset.kondisi },
    after: { status: to, kondisi: k },
  });
  return r.rows[0];
}

// Notifikasi idempoten: dedup_key = kejadian + penerima + kanal (REQ-NFR-04)
export async function notify(c, { userIds, tipe, pesan, refType, refId, event }) {
  const emailOn = !!process.env.SMTP_HOST;
  for (const uid of [...new Set(userIds.filter(Boolean))]) {
    await c.query(
      `INSERT INTO notifications (user_id, tipe, pesan, channel, status_kirim, ref_type, ref_id, dedup_key)
       VALUES ($1,$2,$3,'IN_APP','sent',$4,$5,$6) ON CONFLICT (dedup_key) DO NOTHING`,
      [uid, tipe, pesan, refType || null, refId || null, `${event}:${uid}:IN_APP`]
    );
    if (emailOn) {
      await c.query(
        `INSERT INTO notifications (user_id, tipe, pesan, channel, status_kirim, ref_type, ref_id, dedup_key)
         VALUES ($1,$2,$3,'EMAIL','pending',$4,$5,$6) ON CONFLICT (dedup_key) DO NOTHING`,
        [uid, tipe, pesan, refType || null, refId || null, `${event}:${uid}:EMAIL`]
      );
    }
  }
}

export async function userIdsByRole(c, roles) {
  const r = await c.query('SELECT id FROM users WHERE is_active AND role = ANY($1::user_role[])', [roles]);
  return r.rows.map((x) => x.id);
}

export async function notifyRoles(c, roles, opts) {
  return notify(c, { ...opts, userIds: await userIdsByRole(c, roles) });
}
