import Link from 'next/link';
import { getSession } from '@/lib/session';
import { query } from '@/lib/db';
import { SLUG_TO_ROLE, MAINT_STATUS, CONDITIONS } from '@/lib/constants';
import { fmtDate, fmtDateTime, todayStr } from '@/lib/format';
import { createSchedule, assignTechnician, cancelSchedule, startMaintenance, completeMaintenance } from '@/lib/actions';
import { PageHeader, Flash, Badge, Field, Empty } from '@/components/ui';

export default async function MaintenancePage({ params, searchParams: sp }) {
  const s = await getSession();
  const role = SLUG_TO_ROLE[params.role];
  const v = [], w = [];
  if (role === 'TECHNICIAN') { v.push(s.uid); w.push(`m.technician_id=$${v.length}`); }
  if (MAINT_STATUS.includes(sp.status)) { v.push(sp.status); w.push(`m.status::text=$${v.length}`); }
  const [list, techs] = await Promise.all([
    query(`SELECT m.*, a.kode_aset, a.nama AS aset, a.id AS aid, u.nama AS teknisi FROM maintenance_schedules m JOIN assets a ON a.id=m.asset_id LEFT JOIN users u ON u.id=m.technician_id
           ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY (m.status IN ('Selesai','Dibatalkan')), m.tgl_jadwal LIMIT 100`, v),
    role === 'LAB_STAFF' ? query(`SELECT id,nama FROM users WHERE role='TECHNICIAN' AND is_active ORDER BY nama`) : { rows: [] },
  ]);

  return (
    <div>
      <PageHeader title={role === 'TECHNICIAN' ? 'Tugas Pemeliharaan' : 'Penjadwalan Pemeliharaan'} desc="Pemeliharaan preventif berinterval dan perbaikan korektif" />
      <Flash sp={sp} />
      {role === 'LAB_STAFF' && (
        <details className="card mb-4 p-5">
          <summary className="cursor-pointer font-semibold text-slate-900">+ Buat Jadwal Pemeliharaan</summary>
          <form action={createSchedule} className="mt-4 grid gap-3 md:grid-cols-5">
            <Field label="Kode Aset *"><input name="kode_aset" required placeholder="AST/2026/0001" className="input" /></Field>
            <Field label="Jenis"><select name="jenis" className="input"><option>Preventif</option><option>Korektif</option></select></Field>
            <Field label="Tanggal *"><input type="date" name="tgl_jadwal" min={todayStr()} defaultValue={todayStr()} required className="input" /></Field>
            <Field label="Teknisi"><select name="technician_id" className="input"><option value="">— belum ditugaskan —</option>{techs.rows.map((t) => <option key={t.id} value={t.id}>{t.nama}</option>)}</select></Field>
            <div className="flex items-end"><button className="btn btn-primary w-full">Simpan Jadwal</button></div>
          </form>
        </details>
      )}
      <form className="mb-4 flex gap-2">
        <select name="status" defaultValue={sp.status || ''} className="input max-w-xs"><option value="">Semua status</option>{MAINT_STATUS.map((x) => <option key={x}>{x}</option>)}</select>
        <button className="btn btn-ghost">Saring</button>
      </form>
      <div className="space-y-3">
        {list.rows.map((m) => (
          <div key={m.id} className="card p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2"><Badge v={m.jenis} /><Badge v={m.status} /></div>
                <Link href={`/${params.role}/assets/${m.aid}`} className="mt-1 block font-medium text-blue-700 hover:underline">{m.kode_aset} — {m.aset}</Link>
                <div className="text-xs text-slate-500">Jadwal {fmtDate(m.tgl_jadwal)} • Teknisi: {m.teknisi || <em>belum ditugaskan</em>}</div>
                {m.hasil && <div className="mt-1 text-xs text-slate-600">Hasil: {m.hasil} ({fmtDateTime(m.selesai_pada)})</div>}
              </div>
              {role === 'LAB_STAFF' && m.status === 'Terjadwal' && (
                <div className="flex flex-wrap items-center gap-2">
                  <form action={assignTechnician} className="flex gap-2"><input type="hidden" name="id" value={m.id} />
                    <select name="technician_id" defaultValue={m.technician_id || ''} className="input !w-44"><option value="">Pilih teknisi</option>{techs.rows.map((t) => <option key={t.id} value={t.id}>{t.nama}</option>)}</select>
                    <button className="btn btn-ghost btn-sm">Tugaskan</button>
                  </form>
                  <form action={cancelSchedule}><input type="hidden" name="id" value={m.id} /><button className="btn btn-ghost btn-sm text-red-600">Batalkan</button></form>
                </div>
              )}
            </div>
            {role === 'TECHNICIAN' && m.status === 'Terjadwal' && (
              <form action={startMaintenance} className="mt-3 border-t border-slate-100 pt-3"><input type="hidden" name="id" value={m.id} /><button className="btn btn-primary btn-sm">Mulai Pekerjaan</button></form>
            )}
            {role === 'TECHNICIAN' && m.status === 'Berjalan' && (
              <form action={completeMaintenance} className="mt-3 grid gap-3 border-t border-slate-100 pt-3 md:grid-cols-4"><input type="hidden" name="id" value={m.id} />
                <div className="md:col-span-2"><Field label="Hasil / temuan *"><textarea name="hasil" required rows={2} className="input" /></Field></div>
                <Field label="Hasil akhir">
                  <select name="outcome" className="input">
                    {m.jenis === 'Preventif' ? (<><option value="layak">Aset layak pakai</option><option value="rusak">Ditemukan kerusakan</option></>) : (<><option value="selesai">Berhasil diperbaiki</option><option value="tidak_dapat">Tidak dapat diperbaiki</option></>)}
                  </select>
                </Field>
                <Field label="Kondisi akhir"><select name="kondisi" className="input">{CONDITIONS.map((c) => <option key={c}>{c}</option>)}</select></Field>
                <div className="md:col-span-4"><button className="btn btn-success btn-sm">Selesaikan</button></div>
              </form>
            )}
          </div>
        ))}
        {!list.rows.length && <div className="card"><Empty text="Belum ada jadwal." /></div>}
      </div>
    </div>
  );
}
