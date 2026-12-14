import Link from 'next/link';
import { getSession } from '@/lib/session';
import { query } from '@/lib/db';
import { SLUG_TO_ROLE, DAMAGE_STATUS } from '@/lib/constants';
import { fmtDateTime } from '@/lib/format';
import { validateDamage, rejectDamage, assignDamage } from '@/lib/actions';
import { PageHeader, Flash, Badge, Stepper, Empty } from '@/components/ui';

export default async function DamagePage({ params, searchParams: sp }) {
  const s = await getSession();
  const role = SLUG_TO_ROLE[params.role];
  const v = [], w = [];
  if (role === 'BORROWER') { v.push(s.uid); w.push(`d.reporter_id=$${v.length}`); }
  if (role === 'TECHNICIAN') { v.push(s.uid); w.push(`d.handled_by=$${v.length}`); }
  if (DAMAGE_STATUS.includes(sp.status)) { v.push(sp.status); w.push(`d.status::text=$${v.length}`); }
  const [list, techs] = await Promise.all([
    query(`SELECT d.*, a.kode_aset, a.nama AS aset, a.id AS aid, u.nama AS pelapor, t.nama AS teknisi FROM damage_reports d JOIN assets a ON a.id=d.asset_id JOIN users u ON u.id=d.reporter_id LEFT JOIN users t ON t.id=d.handled_by
           ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY d.created_at DESC LIMIT 100`, v),
    role === 'LAB_STAFF' ? query(`SELECT id,nama FROM users WHERE role='TECHNICIAN' AND is_active ORDER BY nama`) : { rows: [] },
  ]);

  return (
    <div>
      <PageHeader title={role === 'BORROWER' ? 'Laporan Kerusakan Saya' : 'Laporan Kerusakan'} desc="Tiket: Dilaporkan → Divalidasi → Ditugaskan → Selesai. Laporan baru dibuat dari halaman detail aset." />
      <Flash sp={sp} />
      <form className="mb-4 flex gap-2">
        <select name="status" defaultValue={sp.status || ''} className="input max-w-xs"><option value="">Semua status</option>{DAMAGE_STATUS.map((x) => <option key={x}>{x}</option>)}</select>
        <button className="btn btn-ghost">Saring</button>
      </form>
      <div className="space-y-3">
        {list.rows.map((d) => (
          <div key={d.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2"><Badge v={d.tingkat} /><Badge v={d.status} /></div>
                <Link href={`/${params.role}/assets/${d.aid}`} className="mt-1 block font-medium text-blue-700 hover:underline">{d.kode_aset} — {d.aset}</Link>
                <p className="mt-1 text-sm text-slate-700">{d.deskripsi}</p>
                <div className="mt-1 text-xs text-slate-500">Pelapor: {d.pelapor} • {fmtDateTime(d.created_at)}{d.teknisi ? ` • Teknisi: ${d.teknisi}` : ''}</div>
                {d.foto_path && <a href={`/api/files/${d.foto_path}`} target="_blank" className="mt-1 inline-block text-xs text-blue-600 underline">Lihat foto</a>}
              </div>
              <Stepper steps={['Dilaporkan', 'Divalidasi', 'Ditugaskan', 'Selesai']} current={d.status} failed={d.status === 'Ditolak'} />
            </div>
            {role === 'LAB_STAFF' && d.status === 'Dilaporkan' && (
              <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-slate-100 pt-3">
                <form action={validateDamage}><input type="hidden" name="id" value={d.id} /><button className="btn btn-success btn-sm">Validasi (aset → Rusak)</button></form>
                <form action={rejectDamage} className="flex gap-2"><input type="hidden" name="id" value={d.id} /><input name="alasan" required placeholder="Alasan penolakan" className="input !w-64" /><button className="btn btn-danger btn-sm">Tolak</button></form>
              </div>
            )}
            {role === 'LAB_STAFF' && d.status === 'Divalidasi' && (
              <form action={assignDamage} className="mt-3 flex items-end gap-2 border-t border-slate-100 pt-3"><input type="hidden" name="id" value={d.id} />
                <select name="technician_id" required className="input !w-56"><option value="">Pilih teknisi</option>{techs.rows.map((t) => <option key={t.id} value={t.id}>{t.nama}</option>)}</select>
                <button className="btn btn-primary btn-sm">Tugaskan Perbaikan</button>
              </form>
            )}
            {role === 'TECHNICIAN' && d.status === 'Ditugaskan' && <p className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500">Kerjakan perbaikan melalui menu <Link className="text-blue-600 underline" href={`/${params.role}/maintenance`}>Tugas Pemeliharaan</Link>.</p>}
          </div>
        ))}
        {!list.rows.length && <div className="card"><Empty text="Belum ada laporan." /></div>}
      </div>
    </div>
  );
}
