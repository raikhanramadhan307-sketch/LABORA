import { notFound } from 'next/navigation';
import { getSession } from '@/lib/session';
import { query } from '@/lib/db';
import { createCategory, updateCategory, createLocation } from '@/lib/actions';
import { PageHeader, Flash, Field, Panel } from '@/components/ui';

export default async function MasterPage({ searchParams: sp }) {
  const s = await getSession();
  if (s.role !== 'SYSADMIN') notFound();
  const [cats, locs] = await Promise.all([
    query(`SELECT c.*, p.nama AS induk FROM asset_categories c LEFT JOIN asset_categories p ON p.id=c.parent_id ORDER BY COALESCE(p.nama,c.nama), c.parent_id NULLS FIRST, c.nama`),
    query('SELECT * FROM locations ORDER BY gedung, ruang, rak'),
  ]);
  return (
    <div>
      <PageHeader title="Kategori & Lokasi" desc="Master data kategori hierarkis dan lokasi penempatan aset" />
      <Flash sp={sp} />
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Kategori & Subkategori">
          <form action={createCategory} className="mb-5 grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-2">
            <Field label="Nama *"><input name="nama" required className="input" /></Field>
            <Field label="Induk (opsional)"><select name="parent_id" className="input"><option value="">— kategori utama —</option>{cats.rows.filter((c) => !c.parent_id).map((c) => <option key={c.id} value={c.id}>{c.nama}</option>)}</select></Field>
            <Field label="Interval pemeliharaan (hari)"><input type="number" min="1" name="interval" className="input" /></Field>
            <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" name="dapat_dipinjam" defaultChecked /> Dapat dipinjam</label>
            <div className="sm:col-span-2"><button className="btn btn-primary btn-sm">Tambah Kategori</button></div>
          </form>
          <div className="space-y-2">
            {cats.rows.map((c) => (
              <form key={c.id} action={updateCategory} className={`flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-2 ${c.parent_id ? 'ml-6' : ''}`}>
                <input type="hidden" name="id" value={c.id} />
                <input name="nama" defaultValue={c.nama} className="input !w-44" />
                <input name="interval" type="number" min="1" defaultValue={c.interval_pemeliharaan_hari || ''} placeholder="hari" className="input !w-20" />
                <label className="flex items-center gap-1 text-xs"><input type="checkbox" name="dapat_dipinjam" defaultChecked={c.dapat_dipinjam} />dipinjam</label>
                {c.induk && <span className="text-[11px] text-slate-400">sub dari {c.induk}</span>}
                <button className="btn btn-ghost btn-sm ml-auto">Simpan</button>
              </form>
            ))}
          </div>
        </Panel>
        <Panel title="Lokasi">
          <form action={createLocation} className="mb-5 grid gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-3">
            <Field label="Gedung *"><input name="gedung" required className="input" /></Field>
            <Field label="Ruang *"><input name="ruang" required className="input" /></Field>
            <Field label="Rak / Lemari"><input name="rak" className="input" /></Field>
            <div className="sm:col-span-3"><button className="btn btn-primary btn-sm">Tambah Lokasi</button></div>
          </form>
          <table className="tbl"><thead><tr><th>Gedung</th><th>Ruang</th><th>Rak</th></tr></thead>
            <tbody>{locs.rows.map((l) => <tr key={l.id}><td>{l.gedung}</td><td>{l.ruang}</td><td>{l.rak || '-'}</td></tr>)}</tbody></table>
        </Panel>
      </div>
    </div>
  );
}
