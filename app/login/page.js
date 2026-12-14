import { redirect } from 'next/navigation';
import { FlaskConical } from 'lucide-react';
import { login } from '@/lib/actions';
import { getSession } from '@/lib/session';
import { ROLES } from '@/lib/constants';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

const DEMO = [
  ['sysadmin@limms.test', 'Administrator Sistem'],
  ['laboran@limms.test', 'Laboran'],
  ['teknisi@limms.test', 'Teknisi'],
  ['kepalalab@limms.test', 'Kepala Laboratorium'],
  ['peminjam@limms.test', 'Peminjam'],
];

export default async function LoginPage({ searchParams: sp }) {
  const s = await getSession();
  if (s && !sp.err) {
    const { rows } = await query('SELECT is_active FROM users WHERE id=$1', [s.uid]).catch(() => ({ rows: [] }));
    if (rows[0]?.is_active) redirect(`/${ROLES[s.role].slug}/dashboard`);
  }
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-slate-800 to-blue-900 p-4">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center text-white">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600"><FlaskConical size={30} /></div>
          <h1 className="text-3xl font-bold">Labora</h1>
          <p className="mt-1 text-sm text-slate-300">Laboratory Inventory & Maintenance Management System</p>
        </div>
        <div className="card p-7">
          <h2 className="mb-5 text-lg font-semibold text-slate-900">Masuk ke akun Anda</h2>
          {sp.err && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{sp.err}</div>}
          <form action={login} className="space-y-4">
            <div>
              <label className="label">Email</label>
              <input name="email" type="email" required className="input" placeholder="nama@kampus.ac.id" autoComplete="username" />
            </div>
            <div>
              <label className="label">Kata Sandi</label>
              <input name="password" type="password" required className="input" placeholder="••••••••" autoComplete="current-password" />
            </div>
            <button className="btn btn-primary w-full py-2.5">Masuk</button>
          </form>
        </div>
        <div className="mt-4 rounded-xl bg-white/10 p-4 text-xs text-slate-200 backdrop-blur">
          <div className="mb-2 font-semibold">[DATA UJI] Akun demo — kata sandi: <code className="rounded bg-black/30 px-1.5 py-0.5">Password123!</code></div>
          <ul className="space-y-0.5">
            {DEMO.map(([e, r]) => (
              <li key={e} className="flex justify-between"><span>{e}</span><span className="text-slate-400">{r}</span></li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
