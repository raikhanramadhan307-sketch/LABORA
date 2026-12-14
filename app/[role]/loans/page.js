import Link from 'next/link';
import { getSession } from '@/lib/session';
import { query } from '@/lib/db';
import { SLUG_TO_ROLE, LOAN_STATUS, CONDITIONS } from '@/lib/constants';
import { fmtDate } from '@/lib/format';
import { cancelLoan, approveLoan, rejectLoan, handoverLoan, returnLoan } from '@/lib/actions';
import { PageHeader, Flash, Badge, Stepper, Empty } from '@/components/ui';

export default async function LoansPage({ params, searchParams: sp }) {
  const s = await getSession();
  const role = SLUG_TO_ROLE[params.role];
  const v = [], w = [];
  if (role === 'BORROWER') { v.push(s.uid); w.push(`l.borrower_id=$${v.length}`); }
  if (LOAN_STATUS.includes(sp.status)) { v.push(sp.status); w.push(`l.status::text=$${v.length}`); }
  const { rows } = await query(
    `SELECT l.*, a.nama AS aset, a.kode_aset, a.id AS aid, u.nama AS peminjam FROM loans l JOIN assets a ON a.id=l.asset_id JOIN users u ON u.id=l.borrower_id
     ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY l.created_at DESC LIMIT 100`, v);
  const staff = role === 'LAB_STAFF';

  return (
    <div>
      <PageHeader title={role === 'BORROWER' ? 'Peminjaman Saya' : 'Peminjaman & Pengembalian'} desc="Alur: Diajukan → Disetujui → Dipinjam → Dikembalikan">
        {role === 'BORROWER' && <Link href={`/${params.role}/assets`} className="btn btn-primary">+ Pinjam dari Katalog</Link>}
      </PageHeader>
      <Flash sp={sp} />
      <form className="mb-4 flex gap-2">
        <select name="status" defaultValue={sp.status || ''} className="input max-w-xs"><option value="">Semua status</option>{LOAN_STATUS.map((x) => <option key={x}>{x}</option>)}</select>
        <button className="btn btn-ghost">Saring</button>
      </form>
      <div className="space-y-3">
        {rows.map((l) => {
          const failed = ['Ditolak', 'Dibatalkan'].includes(l.status);
          return (
            <div key={l.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2"><span className="font-mono text-sm font-semibold">{l.nomor_pinjam}</span><Badge v={l.status} /></div>
                  <Link href={`/${params.role}/assets/${l.aid}`} className="mt-1 block font-medium text-blue-700 hover:underline">{l.kode_aset} — {l.aset}</Link>
                  <div className="text-xs text-slate-500">Peminjam: {l.peminjam} • Tujuan: {l.tujuan}</div>
                  <div className="text-xs text-slate-500">Pinjam {fmtDate(l.tgl_pinjam)} • Rencana kembali {fmtDate(l.tgl_rencana_kembali)} • Kembali {fmtDate(l.tgl_kembali)}</div>
                  {l.kondisi_awal && <div className="text-xs text-slate-500">Kondisi awal: {l.kondisi_awal}{l.kondisi_akhir ? ` • akhir: ${l.kondisi_akhir}` : ''}</div>}
                  {l.alasan_penolakan && <div className="mt-1 text-xs text-red-600">Alasan penolakan: {l.alasan_penolakan}</div>}
                </div>
                <Stepper steps={['Diajukan', 'Disetujui', 'Dipinjam', 'Dikembalikan']} current={l.status === 'Terlambat' ? 'Dipinjam' : l.status} failed={failed} />
              </div>

              {role === 'BORROWER' && ['Diajukan', 'Disetujui'].includes(l.status) && (
                <form action={cancelLoan} className="mt-3"><input type="hidden" name="id" value={l.id} /><button className="btn btn-ghost btn-sm">Batalkan Pengajuan</button></form>
              )}

              {staff && l.status === 'Diajukan' && (
                <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3">
                  <form action={approveLoan}><input type="hidden" name="id" value={l.id} /><button className="btn btn-success btn-sm">Setujui</button></form>
                  <form action={rejectLoan} className="flex gap-2"><input type="hidden" name="id" value={l.id} /><input name="alasan" required placeholder="Alasan penolakan (wajib)" className="input !w-64" /><button className="btn btn-danger btn-sm">Tolak</button></form>
                </div>
              )}
              {staff && l.status === 'Disetujui' && (
                <form action={handoverLoan} className="mt-3 flex items-end gap-2 border-t border-slate-100 pt-3"><input type="hidden" name="id" value={l.id} />
                  <div><label className="label">Kondisi awal saat serah terima</label><select name="kondisi_awal" className="input">{CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select></div>
                  <button className="btn btn-primary btn-sm">Serah Terima</button>
                </form>
              )}
              {staff && ['Dipinjam', 'Terlambat'].includes(l.status) && (
                <form action={returnLoan} className="mt-3 flex items-end gap-2 border-t border-slate-100 pt-3"><input type="hidden" name="id" value={l.id} />
                  <div><label className="label">Kondisi akhir (inspeksi)</label><select name="kondisi_akhir" className="input">{CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select></div>
                  <button className="btn btn-primary btn-sm">Catat Pengembalian</button>
                </form>
              )}
            </div>
          );
        })}
        {!rows.length && <div className="card"><Empty text="Belum ada peminjaman." /></div>}
      </div>
    </div>
  );
}
