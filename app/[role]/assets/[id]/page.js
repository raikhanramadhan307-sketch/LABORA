import Link from 'next/link';
import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { getSession } from '@/lib/session';
import { query } from '@/lib/db';
import { SLUG_TO_ROLE, CONDITIONS, SEVERITY } from '@/lib/constants';
import { fmtDateTime, todayStr } from '@/lib/format';
import { verifyAsset, uploadAttachment, moveAsset, updateCondition, updateAsset, requestDisposal, approveDisposal, createLoan, createDamage } from '@/lib/actions';
import { PageHeader, Flash, Badge, Panel, Field } from '@/components/ui';
import PrintButton from '@/components/PrintButton';

export default async function AssetDetail({ params, searchParams: sp }) {
  const s = await getSession();
  const role = SLUG_TO_ROLE[params.role];
  if (!/^[0-9a-f-]{36}$/.test(params.id)) notFound();
  const { rows } = await query(
    `SELECT a.*, c.nama AS kategori, c.interval_pemeliharaan_hari AS interval, l.gedung, l.ruang, l.rak
     FROM assets a JOIN asset_categories c ON c.id=a.category_id JOIN locations l ON l.id=a.location_id WHERE a.id=$1`, [params.id]);
  const a = rows[0];
  if (!a) notFound();
  if (role === 'BORROWER' && !(a.status === 'Tersedia' && a.dapat_dipinjam)) notFound();

  const canHistory = ['LAB_STAFF', 'LAB_HEAD', 'SYSADMIN'].includes(role);
  const [hist, locs, qr] = await Promise.all([
    canHistory ? query(`SELECT h.*, u.nama AS actor FROM asset_histories h LEFT JOIN users u ON u.id=h.actor_id WHERE h.asset_id=$1 ORDER BY h.created_at DESC LIMIT 30`, [a.id]) : { rows: [] },
    role === 'LAB_STAFF' ? query('SELECT id,gedung,ruang,rak FROM locations ORDER BY gedung,ruang') : { rows: [] },
    QRCode.toDataURL(a.kode_aset, { margin: 1, width: 180 }),
  ]);
  const back = `/${params.role}/assets/${a.id}`;
  const Back = () => <input type="hidden" name="back" value={back} />;
  const Id = () => <input type="hidden" name="id" value={a.id} />;
  const isImg = a.foto_path && /\.(jpe?g|png)$/i.test(a.foto_path);
  const info = [['Kode Aset', a.kode_aset], ['Nomor Seri', a.nomor_seri], ['Merek / Model', a.merek_model || '-'], ['Kategori', a.kategori], ['Lokasi', `${a.gedung} / ${a.ruang}${a.rak ? ` / ${a.rak}` : ''}`], ['Tahun Perolehan', a.tahun_perolehan || '-'], ['Sumber Dana', a.sumber_dana || '-'], ['Dapat Dipinjam', a.dapat_dipinjam ? 'Ya' : 'Tidak'], ['Interval Pemeliharaan', a.interval ? `${a.interval} hari` : '-'], ['Terdaftar', fmtDateTime(a.created_at)]];

  return (
    <div>
      <PageHeader title={a.nama} desc={a.kode_aset}>
        <Link href={`/${params.role}/assets`} className="btn btn-ghost">← Kembali</Link>
      </PageHeader>
      <Flash sp={sp} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Panel title="Informasi Aset" action={<div className="flex gap-2"><Badge v={a.status} /><Badge v={a.kondisi} /></div>}>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {info.map(([k, val]) => (<div key={k}><dt className="label !mb-0">{k}</dt><dd className="text-sm text-slate-800">{val}</dd></div>))}
            </dl>
            {a.foto_path && (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <div className="label">Foto / Lampiran</div>
                {isImg ? <img src={`/api/files/${a.foto_path}`} alt={a.nama} className="max-h-56 rounded-lg border border-slate-200" /> : <a className="text-sm text-blue-600 underline" href={`/api/files/${a.foto_path}`} target="_blank">Buka lampiran</a>}
                <div className="mt-2 break-all font-mono text-[10px] text-slate-400">SHA-256: {a.checksum_sha256}</div>
              </div>
            )}
          </Panel>

          {role === 'BORROWER' && (
            <Panel title="Ajukan Peminjaman">
              <form action={createLoan} className="grid gap-3 sm:grid-cols-2">
                <input type="hidden" name="asset_id" value={a.id} />
                <div className="sm:col-span-2"><Field label="Tujuan Peminjaman *"><input name="tujuan" required className="input" placeholder="mis. Praktikum Jaringan Komputer" /></Field></div>
                <Field label="Tanggal Pinjam *"><input type="date" name="tgl_pinjam" defaultValue={todayStr()} min={todayStr()} required className="input" /></Field>
                <Field label="Rencana Kembali *"><input type="date" name="tgl_rencana_kembali" min={todayStr()} required className="input" /></Field>
                <div className="sm:col-span-2"><button className="btn btn-primary">Ajukan Peminjaman</button></div>
              </form>
            </Panel>
          )}

          {canHistory && (
            <Panel title="Riwayat Perubahan (append-only)">
              <div className="overflow-x-auto">
                <table className="tbl">
                  <thead><tr><th>Waktu</th><th>Aksi</th><th>Aktor</th><th>Sebelum → Sesudah</th></tr></thead>
                  <tbody>
                    {hist.rows.map((h) => (
                      <tr key={h.id}>
                        <td className="whitespace-nowrap text-xs">{fmtDateTime(h.created_at)}</td>
                        <td className="text-xs font-semibold">{h.aksi}</td>
                        <td className="text-xs">{h.actor || 'Penjadwal'}</td>
                        <td className="max-w-xs break-words font-mono text-[10px] text-slate-500">{h.before_state ? JSON.stringify(h.before_state) : '∅'} → {h.after_state ? JSON.stringify(h.after_state) : '∅'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!hist.rows.length && <p className="py-4 text-center text-sm text-slate-400">Belum ada riwayat.</p>}
              </div>
            </Panel>
          )}
        </div>

        <div className="space-y-4">
          <Panel title="Label QR" action={<PrintButton />}>
            <div className="flex flex-col items-center gap-2 text-center">
              <img src={qr} alt={`QR ${a.kode_aset}`} width={160} height={160} />
              <div className="font-mono text-sm font-semibold">{a.kode_aset}</div>
              <div className="text-xs text-slate-500">{a.nama}</div>
            </div>
          </Panel>

          {role === 'LAB_STAFF' && (
            <Panel title="Tindakan Laboran">
              <div className="space-y-4">
                {a.status === 'Terdaftar' && (
                  <form action={verifyAsset}><Id /><Back /><button className="btn btn-success w-full">Verifikasi Fisik & Pelabelan QR</button><p className="mt-1 text-[11px] text-slate-400">Terdaftar → Tersedia</p></form>
                )}
                <form action={moveAsset} className="space-y-2"><Id /><Back />
                  <Field label="Mutasi Lokasi"><select name="location_id" className="input">{locs.rows.map((l) => <option key={l.id} value={l.id}>{l.gedung} / {l.ruang}{l.rak ? ` / ${l.rak}` : ''}</option>)}</select></Field>
                  <button className="btn btn-ghost btn-sm">Pindahkan</button>
                </form>
                <form action={updateCondition} className="space-y-2"><Id /><Back />
                  <Field label="Perbarui Kondisi"><select name="kondisi" defaultValue={a.kondisi} className="input">{CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select></Field>
                  <button className="btn btn-ghost btn-sm">Simpan Kondisi</button>
                </form>
                <form action={uploadAttachment} className="space-y-2"><Id /><Back />
                  <Field label="Unggah Foto / Lampiran"><input type="file" name="foto" accept=".jpg,.jpeg,.png,.pdf" className="input" /></Field>
                  <button className="btn btn-ghost btn-sm">Unggah</button>
                </form>
                <details className="rounded-lg border border-slate-200 p-3">
                  <summary className="cursor-pointer text-sm font-medium">Ubah Data Aset</summary>
                  <form action={updateAsset} className="mt-3 space-y-2"><Id /><Back />
                    <Field label="Nama"><input name="nama" defaultValue={a.nama} required className="input" /></Field>
                    <Field label="Merek / Model"><input name="merek_model" defaultValue={a.merek_model || ''} className="input" /></Field>
                    <Field label="Tahun Perolehan"><input name="tahun_perolehan" type="number" defaultValue={a.tahun_perolehan || ''} className="input" /></Field>
                    <Field label="Sumber Dana"><input name="sumber_dana" defaultValue={a.sumber_dana || ''} className="input" /></Field>
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="dapat_dipinjam" defaultChecked={a.dapat_dipinjam} /> Dapat dipinjam</label>
                    <button className="btn btn-primary btn-sm">Simpan</button>
                  </form>
                </details>
              </div>
            </Panel>
          )}

          {role === 'TECHNICIAN' && (
            <Panel title="Tindakan Teknisi">
              <form action={updateCondition} className="space-y-2"><Id /><Back />
                <Field label="Perbarui Kondisi"><select name="kondisi" defaultValue={a.kondisi} className="input">{CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select></Field>
                <button className="btn btn-ghost btn-sm">Simpan Kondisi</button>
              </form>
            </Panel>
          )}

          {['LAB_STAFF', 'TECHNICIAN'].includes(role) && a.status === 'Dalam Perbaikan' && (
            <Panel title="Penghapusan Aset">
              <form action={requestDisposal}><Id /><Back /><button className="btn btn-danger w-full">Ajukan Penghapusan</button><p className="mt-1 text-[11px] text-slate-400">Aset tidak dapat diperbaiki → Menunggu Penghapusan</p></form>
            </Panel>
          )}

          {role === 'LAB_HEAD' && a.status === 'Menunggu Penghapusan' && (
            <Panel title="Persetujuan Penghapusan">
              <form action={approveDisposal}><Id /><Back /><button className="btn btn-danger w-full">Setujui Penghapusan</button></form>
            </Panel>
          )}

          {['BORROWER', 'LAB_STAFF'].includes(role) && a.status !== 'Dihapuskan' && (
            <Panel title="Laporkan Kerusakan">
              <form action={createDamage} className="space-y-2"><input type="hidden" name="asset_id" value={a.id} /><Back />
                <Field label="Tingkat Keparahan"><select name="tingkat" className="input">{SEVERITY.map((x) => <option key={x}>{x}</option>)}</select></Field>
                <Field label="Deskripsi *"><textarea name="deskripsi" required rows={3} className="input" /></Field>
                <Field label="Foto (maks. 5 MB)"><input type="file" name="foto" accept=".jpg,.jpeg,.png" className="input" /></Field>
                <button className="btn btn-danger btn-sm">Kirim Laporan</button>
              </form>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
