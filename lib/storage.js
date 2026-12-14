import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { AppError } from './engine';

export const STORAGE_DIR = path.resolve(process.env.STORAGE_DIR || './isolated_storage/assets');
const ALLOWED = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.pdf': 'application/pdf' };
export const mimeOf = (name) => ALLOWED[path.extname(name).toLowerCase()] || 'application/octet-stream';

// Simpan berkas ke direktori non-publik + hitung checksum SHA-256 (REQ-FUN-03)
export async function saveFile(file) {
  const ext = path.extname(file.name || '').toLowerCase();
  if (!ALLOWED[ext]) throw new AppError('Format berkas harus JPG, PNG, atau PDF', 422);
  if (file.size > 5 * 1024 * 1024) throw new AppError('Ukuran berkas maksimal 5 MB', 422);
  const buf = Buffer.from(await file.arrayBuffer());
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const name = `${crypto.randomUUID()}${ext}`;
  await fs.mkdir(STORAGE_DIR, { recursive: true });
  await fs.writeFile(path.join(STORAGE_DIR, name), buf);
  return { name, sha256 };
}
