import { getSession } from '@/lib/session';
import { query } from '@/lib/db';
import { ROLES } from '@/lib/constants';
import { changePassword } from '@/lib/actions';
import { PageHeader, Flash, Field } from '@/components/ui';

export default async function Profile({ searchParams: sp }) {
  const s = await getSession();
  const u = (await query('SELECT nama,email,nim_nip,role FROM users WHERE id=$1', [s.uid])).rows[0];
  return (
    <div className="max-w-xl">
      <PageHeader title="Akun & Kata Sandi" desc="Setiap akun dapat mengganti kata sandinya sendiri" />
      <Flash sp={sp} />
      <div className="card mb-4 p-6">
        <dl className="grid gap-3 sm:grid-cols-2">
          <div><dt className="label !mb-0">Nama</dt><dd className="text-sm">{u.nama}</dd></div>
          <div><dt className="label !mb-0">Peran</dt><dd className="text-sm">{ROLES[u.role].label}</dd></div>
          <div><dt className="label !mb-0">Email</dt><dd className="text-sm">{u.email}</dd></div>
          <div><dt className="label !mb-0">NIM / NIP</dt><dd className="text-sm">{u.nim_nip || '-'}</dd></div>
        </dl>
      </div>
      <form action={changePassword} className="card space-y-4 p-6">
        <h2 className="font-semibold">Ganti Kata Sandi</h2>
        <Field label="Kata sandi lama"><input type="password" name="old" required className="input" autoComplete="current-password" /></Field>
        <Field label="Kata sandi baru (min. 8 karakter)"><input type="password" name="new" required minLength={8} className="input" autoComplete="new-password" /></Field>
        <Field label="Konfirmasi kata sandi baru"><input type="password" name="confirm" required minLength={8} className="input" autoComplete="new-password" /></Field>
        <button className="btn btn-primary">Simpan Kata Sandi</button>
      </form>
    </div>
  );
}
