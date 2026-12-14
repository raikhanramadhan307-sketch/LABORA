import { notFound } from 'next/navigation';
import { getSession } from '@/lib/session';
import { query } from '@/lib/db';
import { createAsset } from '@/lib/actions';
import { CONDITIONS } from '@/lib/constants';
import { PageHeader, Flash, Field } from '@/components/ui';

export default async function NewAsset({ params, searchParams: sp }) {
  const s = await getSession();
  if (s.role !== 'LAB_STAFF') notFound();
  const [cats, locs] = await Promise.all([query('SELECT id,nama FROM asset_categories ORDER BY nama'), query('SELECT id,gedung,ruang,rak FROM locations ORDER BY gedung,ruang')]);
  return (
    <div className="max-w-3xl">
      <PageHeader title="Registrasi Aset Baru" desc="Kode aset AST/YYYY/XXXX dibuat otomatis. Aset baru berstatus Terdaftar sampai diverifikasi." />
      <Flash sp={sp} />
      <form action={createAsset} className="card grid gap-4 p-6 md:grid-cols-2">
        <Field label="Nama Aset *"><input name="nama" required className="input" /></Field>
        <Field label="Merek / Model"><input name="merek_model" className="input" /></Field>
        <Field label="Nomor Seri (unik) *"><input name="nomor_seri" required className="input" /></Field>
        <Field label="Kategori *">
          <select name="category_id" required className="input"><option value="">Pilih kategori</option>{cats.rows.map((c) => <option key={c.id} value={c.id}>{c.nama}</option>)}</select>
        </Field>
        <Field label="Lokasi Awal *">
          <select name="location_id" required className="input"><option value="">Pilih lokasi</option>{locs.rows.map((l) => <option key={l.id} value={l.id}>{l.gedung} / {l.ruang}{l.rak ? ` / ${l.rak}` : ''}</option>)}</select>
        </Field>
        <Field label="Kondisi Awal"><select name="kondisi" className="input">{CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select></Field>
        <Field label="Tahun Perolehan"><input name="tahun_perolehan" type="number" min="1990" max="2100" className="input" /></Field>
        <Field label="Sumber Dana"><input name="sumber_dana" className="input" placeholder="mis. Hibah, BOPTN" /></Field>
        <Field label="Foto / Lampiran (JPG, PNG, PDF ≤ 5 MB)"><input name="foto" type="file" accept=".jpg,.jpeg,.png,.pdf" className="input" /></Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" name="dapat_dipinjam" defaultChecked /> Aset dapat dipinjam</label>
        <div className="md:col-span-2"><button className="btn btn-primary">Simpan Registrasi</button></div>
      </form>
    </div>
  );
}
