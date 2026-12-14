import fs from 'node:fs/promises';
import path from 'node:path';
import { getSession } from '@/lib/session';
import { STORAGE_DIR, mimeOf } from '@/lib/storage';

// Berkas hanya dapat diakses lewat endpoint terotorisasi (AD-08)
export async function GET(req, { params }) {
  if (!(await getSession())) return new Response('Unauthorized', { status: 401 });
  const name = path.basename(params.name);
  try {
    const buf = await fs.readFile(path.join(STORAGE_DIR, name));
    return new Response(buf, { headers: { 'Content-Type': mimeOf(name), 'Cache-Control': 'private, max-age=300' } });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
