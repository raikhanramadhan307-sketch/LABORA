import { notFound } from 'next/navigation';
import { getSession } from '@/lib/session';
import { query } from '@/lib/db';
import { ROLES } from '@/lib/constants';
import { createUser, updateUser } from '@/lib/actions';
import { PageHeader, Flash, Field, Badge } from '@/components/ui';

export default async function UsersPage({ searchParams: sp }) {
  const s = await getSession();
  if (s.role !== 'SYSADMIN') notFound();
  const { rows } = await query('SELECT id,nama,email,nim_nip,role,is_active FROM users ORDER BY role, nama');
  return (
    <div>
      <PageHeader title="Akun & Peran" desc="Kelola akun pengguna dan penetapan peran RBAC" />
      <Flash sp={sp} />
      <details className="card mb-4 p-5">
        <summary className="cursor-pointer font-semibold">+ Tambah Akun</summary>
        <form action={createUser} className="mt-4 grid gap-3 md:grid-cols-5">
          <Field label="Nama *"><input name="nama" required className="input" /></Field>
          <Field label="Email *"><input type="email" name="email" required className="input" /></Field>
          <Field label="NIM / NIP"><input name="nim_nip" className="input" /></Field>
          <Field label="Peran *"><select name="role" className="input">{Object.entries(ROLES).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}</select></Field>
          <Field label="Kata sandi awal *"><input type="text" name="password" required minLength={8} className="input" /></Field>
          <div className="md:col-span-5"><button className="btn btn-primary">Simpan Akun</button></div>
        </form>
      </details>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Nama</th><th>Email</th><th>NIM/NIP</th><th>Status</th><th>Peran & Aktif</th></tr></thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id}>
                <td className="font-medium">{u.nama}</td><td>{u.email}</td><td>{u.nim_nip || '-'}</td>
                <td><Badge v={u.is_active ? 'Aktif' : 'Nonaktif'} tone={u.is_active ? 'green' : 'slate'} /></td>
                <td>
                  <form action={updateUser} className="flex items-center gap-2"><input type="hidden" name="id" value={u.id} />
                    <select name="role" defaultValue={u.role} className="input !w-44">{Object.entries(ROLES).map(([k, r]) => <option key={k} value={k}>{r.label}</option>)}</select>
                    <select name="is_active" defaultValue={String(u.is_active)} className="input !w-28"><option value="true">Aktif</option><option value="false">Nonaktif</option></select>
                    <button className="btn btn-ghost btn-sm">Simpan</button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
