import Link from 'next/link';
import { getSession } from '@/lib/session';
import { query } from '@/lib/db';
import { SLUG_TO_ROLE, ASSET_STATUS, CONDITIONS } from '@/lib/constants';
import { PageHeader, Flash, Badge, Pagination, Empty } from '@/components/ui';

const SIZE = 10;

export default async function AssetsPage({ params, searchParams: sp }) {
  const s = await getSession();
  const role = SLUG_TO_ROLE[params.role];
  const page = Math.max(1, parseInt(sp.page) || 1);
  const w = [], v = [];
  if (sp.q) { v.push(`%${sp.q}%`); w.push(`(a.kode_aset ILIKE $${v.length} OR a.nama ILIKE $${v.length} OR a.nomor_seri ILIKE $${v.length})`); }
  if (role === 'BORROWER') w.push(`a.status='Tersedia' AND a.dapat_dipinjam`);
  else if (ASSET_STATUS.includes(sp.status)) { v.push(sp.status); w.push(`a.status::text=$${v.length}`); }
  if (sp.category) { v.push(sp.category); w.push(`(a.category_id=$${v.length} OR c.parent_id=$${v.length})`); }
  if (sp.location) { v.push(sp.location); w.push(`a.location_id=$${v.length}`); }
  if (CONDITIONS.includes(sp.kondisi)) { v.push(sp.kondisi); w.push(`a.kondisi::text=$${v.length}`); }
  const where = w.length ? 'WHERE ' + w.join(' AND ') : '';
  const base = `FROM assets a JOIN asset_categories c ON c.id=a.category_id JOIN locations l ON l.id=a.location_id ${where}`;
  const [rows, cnt, cats, locs] = await Promise.all([
    query(`SELECT a.id,a.kode_aset,a.nama,a.merek_model,a.status,a.kondisi,c.nama AS kategori,l.gedung,l.ruang,l.rak ${base} ORDER BY a.created_at DESC, a.kode_aset DESC LIMIT ${SIZE} OFFSET ${(page - 1) * SIZE}`, v),
    query(`SELECT count(*)::int AS n ${base}`, v),
    query('SELECT id,nama FROM asset_categories ORDER BY nama'),
    query('SELECT id,gedung,ruang,rak FROM locations ORDER BY gedung,ruang'),
  ]);
  const keep = Object.fromEntries(Object.entries(sp).filter(([k, x]) => x && k !== 'page' && k !== 'ok' && k !== 'err'));
  const borrower = role === 'BORROWER';

  return (
    <div>
      <PageHeader title={borrower ? 'Katalog Aset' : 'Aset Laboratorium'} desc={borrower ? 'Aset berstatus Tersedia yang dapat dipinjam' : 'Cari dan saring aset berdasarkan kode, nama, kategori, lokasi, status, dan kondisi'}>
        {role === 'LAB_STAFF' && <Link href={`/${params.role}/assets/new`} className="btn btn-primary">+ Registrasi Aset</Link>}
      </PageHeader>
      <Flash sp={sp} />
      <form className="card mb-4 grid gap-3 p-4 md:grid-cols-6">
        <input name="q" defaultValue={sp.q || ''} placeholder="Cari kode / nama / nomor seri" className="input md:col-span-2" />
        <select name="category" defaultValue={sp.category || ''} className="input">
          <option value="">Semua kategori</option>
          {cats.rows.map((c) => <option key={c.id} value={c.id}>{c.nama}</option>)}
        </select>
        <select name="location" defaultValue={sp.location || ''} className="input">
          <option value="">Semua lokasi</option>
          {locs.rows.map((l) => <option key={l.id} value={l.id}>{l.gedung} / {l.ruang}{l.rak ? ` / ${l.rak}` : ''}</option>)}
        </select>
        {!borrower ? (
          <select name="status" defaultValue={sp.status || ''} className="input">
            <option value="">Semua status</option>
            {ASSET_STATUS.map((x) => <option key={x}>{x}</option>)}
          </select>
        ) : <span />}
        <div className="flex gap-2">
          <select name="kondisi" defaultValue={sp.kondisi || ''} className="input">
            <option value="">Kondisi</option>
            {CONDITIONS.map((x) => <option key={x}>{x}</option>)}
          </select>
          <button className="btn btn-primary">Cari</button>
        </div>
      </form>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Kode</th><th>Nama</th><th>Kategori</th><th>Lokasi</th><th>Status</th><th>Kondisi</th><th></th></tr></thead>
          <tbody>
            {rows.rows.map((a) => (
              <tr key={a.id}>
                <td className="whitespace-nowrap font-mono text-xs">{a.kode_aset}</td>
                <td><div className="font-medium text-slate-900">{a.nama}</div><div className="text-xs text-slate-500">{a.merek_model}</div></td>
                <td>{a.kategori}</td>
                <td className="text-xs">{a.gedung} / {a.ruang}{a.rak ? ` / ${a.rak}` : ''}</td>
                <td><Badge v={a.status} /></td>
                <td><Badge v={a.kondisi} /></td>
                <td><Link href={`/${params.role}/assets/${a.id}`} className="btn btn-ghost btn-sm">Detail</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.rows.length && <Empty text="Aset tidak ditemukan." />}
        <Pagination page={page} total={cnt.rows[0].n} size={SIZE} base={`/${params.role}/assets`} params={keep} />
      </div>
    </div>
  );
}
