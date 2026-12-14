import { notFound } from 'next/navigation';
import { getSession } from '@/lib/session';
import { query } from '@/lib/db';
import { setCategoryInterval } from '@/lib/actions';
import { PageHeader, Flash } from '@/components/ui';

export default async function Intervals({ searchParams: sp }) {
  const s = await getSession();
  if (s.role !== 'LAB_HEAD') notFound();
  const { rows } = await query('SELECT c.id,c.nama,c.interval_pemeliharaan_hari AS i, p.nama AS induk FROM asset_categories c LEFT JOIN asset_categories p ON p.id=c.parent_id ORDER BY COALESCE(p.nama,c.nama), c.parent_id NULLS FIRST');
  return (
    <div className="max-w-3xl">
      <PageHeader title="Interval Pemeliharaan" desc="Tetapkan interval pemeliharaan preventif bawaan tiap kategori (hari). Jadwal berikutnya dibuat otomatis setelah pemeliharaan selesai." />
      <Flash sp={sp} />
      <div className="card divide-y divide-slate-100">
        {rows.map((c) => (
          <form key={c.id} action={setCategoryInterval} className="flex items-center justify-between gap-3 p-4"><input type="hidden" name="id" value={c.id} />
            <div><div className="font-medium">{c.nama}</div>{c.induk && <div className="text-xs text-slate-400">sub dari {c.induk}</div>}</div>
            <div className="flex items-center gap-2"><input name="interval" type="number" min="1" defaultValue={c.i || ''} placeholder="—" className="input !w-24" /><span className="text-sm text-slate-500">hari</span><button className="btn btn-primary btn-sm">Simpan</button></div>
          </form>
        ))}
      </div>
    </div>
  );
}
