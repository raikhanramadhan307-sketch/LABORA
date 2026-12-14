import Link from 'next/link';
import { getSession } from '@/lib/session';
import { query } from '@/lib/db';
import { runScans } from '@/lib/scheduler';
import { ROLES, SLUG_TO_ROLE } from '@/lib/constants';
import { fmtDate } from '@/lib/format';
import { PageHeader, Flash, Stat, Bars, Panel, Badge, Empty } from '@/components/ui';

function List({ rows, href }) {
  if (!rows.length) return <Empty text="Tidak ada data." />;
  return (
    <ul className="divide-y divide-slate-100">
      {rows.map((r, i) => (
        <li key={i} className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <div className="min-w-0">
            <div className="truncate font-medium text-slate-800">{r.a}</div>
            <div className="truncate text-xs text-slate-500">{r.b}</div>
          </div>
          {r.badge && <Badge v={r.badge} />}
        </li>
      ))}
    </ul>
  );
}

export default async function Dashboard({ params, searchParams: sp }) {
  const s = await getSession();
  const role = SLUG_TO_ROLE[params.role];
  const slug = params.role;
  await runScans().catch(() => {});

  const [byStatus, byCat, byKondisi] = await Promise.all([
    query(`SELECT status::text AS label, count(*)::int AS value FROM assets GROUP BY 1 ORDER BY 2 DESC`),
    query(`SELECT COALESCE(p.nama,c.nama) AS label, count(*)::int AS value FROM assets a JOIN asset_categories c ON c.id=a.category_id LEFT JOIN asset_categories p ON p.id=c.parent_id GROUP BY 1 ORDER BY 2 DESC`),
    query(`SELECT kondisi::text AS label, count(*)::int AS value FROM assets GROUP BY 1 ORDER BY 2 DESC`),
  ]);
  const total = byStatus.rows.reduce((a, r) => a + r.value, 0);
  const cnt = (l) => byStatus.rows.find((r) => r.label === l)?.value || 0;

  const own = role === 'BORROWER';
  const loanStat = (await query(
    `SELECT count(*) FILTER (WHERE status='Dipinjam')::int AS aktif, count(*) FILTER (WHERE status='Terlambat')::int AS terlambat, count(*) FILTER (WHERE status='Diajukan')::int AS diajukan FROM loans ${own ? 'WHERE borrower_id=$1' : ''}`,
    own ? [s.uid] : []
  )).rows[0];
  const maintDue = (await query(
    `SELECT count(*)::int AS n FROM maintenance_schedules WHERE status IN ('Terjadwal','Berjalan') AND tgl_jadwal <= CURRENT_DATE + 7 ${role === 'TECHNICIAN' ? 'AND technician_id=$1' : ''}`,
    role === 'TECHNICIAN' ? [s.uid] : []
  )).rows[0].n;

  let panels = null;
  if (role === 'LAB_STAFF') {
    const [p1, p2, p3, p4] = await Promise.all([
      query(`SELECT l.nomor_pinjam a, a.nama||' • '||u.nama b, l.status::text badge FROM loans l JOIN assets a ON a.id=l.asset_id JOIN users u ON u.id=l.borrower_id WHERE l.status IN ('Diajukan','Disetujui') ORDER BY l.created_at LIMIT 5`),
      query(`SELECT l.nomor_pinjam a, a.nama||' • '||u.nama||' • tenggat '||l.tgl_rencana_kembali b, l.status::text badge FROM loans l JOIN assets a ON a.id=l.asset_id JOIN users u ON u.id=l.borrower_id WHERE l.status='Terlambat' ORDER BY l.tgl_rencana_kembali LIMIT 5`),
      query(`SELECT a.kode_aset||' '||a.nama a, m.jenis::text||' • '||m.tgl_jadwal b, m.status::text badge FROM maintenance_schedules m JOIN assets a ON a.id=m.asset_id WHERE m.status IN ('Terjadwal','Berjalan') ORDER BY m.tgl_jadwal LIMIT 5`),
      query(`SELECT a.kode_aset||' '||a.nama a, left(d.deskripsi,60) b, d.status::text badge FROM damage_reports d JOIN assets a ON a.id=d.asset_id WHERE d.status IN ('Dilaporkan','Divalidasi') ORDER BY d.created_at LIMIT 5`),
    ]);
    panels = [['Pengajuan Peminjaman', p1.rows, 'loans'], ['Peminjaman Terlambat', p2.rows, 'loans'], ['Pemeliharaan Mendekat', p3.rows, 'maintenance'], ['Laporan Kerusakan Baru', p4.rows, 'damage-reports']];
  } else if (role === 'LAB_HEAD') {
    const [p1, p2] = await Promise.all([
      query(`SELECT kode_aset||' '||nama a, status::text b, status::text badge FROM assets WHERE status='Menunggu Penghapusan' LIMIT 5`),
      query(`SELECT a.kode_aset||' '||a.nama a, m.jenis::text||' • '||m.tgl_jadwal b, m.status::text badge FROM maintenance_schedules m JOIN assets a ON a.id=m.asset_id WHERE m.status IN ('Terjadwal','Berjalan') AND m.tgl_jadwal <= CURRENT_DATE+7 ORDER BY m.tgl_jadwal LIMIT 5`),
    ]);
    panels = [['Menunggu Persetujuan Penghapusan', p1.rows, 'disposal'], ['Pemeliharaan Jatuh Tempo (≤7 hari)', p2.rows, 'maintenance']];
  } else if (role === 'TECHNICIAN') {
    const [p1, p2] = await Promise.all([
      query(`SELECT a.kode_aset||' '||a.nama a, m.jenis::text||' • '||m.tgl_jadwal b, m.status::text badge FROM maintenance_schedules m JOIN assets a ON a.id=m.asset_id WHERE m.technician_id=$1 AND m.status IN ('Terjadwal','Berjalan') ORDER BY m.tgl_jadwal LIMIT 6`, [s.uid]),
      query(`SELECT a.kode_aset||' '||a.nama a, left(d.deskripsi,60) b, d.status::text badge FROM damage_reports d JOIN assets a ON a.id=d.asset_id WHERE d.handled_by=$1 AND d.status='Ditugaskan' LIMIT 6`, [s.uid]),
    ]);
    panels = [['Tugas Pemeliharaan Saya', p1.rows, 'maintenance'], ['Perbaikan Ditugaskan', p2.rows, 'damage-reports']];
  } else if (role === 'BORROWER') {
    const [p1, p2] = await Promise.all([
      query(`SELECT l.nomor_pinjam a, a.nama||' • kembali '||l.tgl_rencana_kembali b, l.status::text badge FROM loans l JOIN assets a ON a.id=l.asset_id WHERE l.borrower_id=$1 ORDER BY l.created_at DESC LIMIT 5`, [s.uid]),
      query(`SELECT a.kode_aset||' '||a.nama a, left(d.deskripsi,60) b, d.status::text badge FROM damage_reports d JOIN assets a ON a.id=d.asset_id WHERE d.reporter_id=$1 ORDER BY d.created_at DESC LIMIT 5`, [s.uid]),
    ]);
    panels = [['Peminjaman Terbaru Saya', p1.rows, 'loans'], ['Laporan Kerusakan Saya', p2.rows, 'damage-reports']];
  } else {
    const p = await query(`SELECT role::text a, count(*)::int||' akun' b FROM users GROUP BY role ORDER BY role`);
    panels = [['Akun per Peran', p.rows, 'users']];
  }

  return (
    <div>
      <PageHeader title={`Halo, ${s.nama}`} desc={`Dasbor ${ROLES[role].label} • ringkasan inventaris laboratorium`} />
      <Flash sp={sp} />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Total Aset" value={total} tone="blue" href={`/${slug}/assets`} />
        <Stat label="Aset Tersedia" value={cnt('Tersedia')} tone="green" />
        <Stat label={own ? 'Peminjaman Aktif Saya' : 'Peminjaman Aktif'} value={loanStat.aktif} tone="blue" />
        <Stat label="Terlambat" value={loanStat.terlambat} tone="red" />
        <Stat label="Aset Rusak / Diperbaiki" value={cnt('Rusak') + cnt('Dalam Perbaikan')} tone="red" />
        <Stat label="Dalam Pemeliharaan" value={cnt('Dalam Pemeliharaan')} tone="amber" />
        <Stat label="Pemeliharaan ≤7 Hari" value={maintDue} tone="amber" />
        <Stat label={own ? 'Pengajuan Saya' : 'Menunggu Persetujuan'} value={loanStat.diajukan} tone="slate" />
      </div>
      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Panel title="Aset per Status"><Bars items={byStatus.rows} /></Panel>
        <Panel title="Aset per Kategori"><Bars items={byCat.rows} /></Panel>
        <Panel title="Aset per Kondisi"><Bars items={byKondisi.rows} /></Panel>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {panels.map(([title, rows, href]) => (
          <Panel key={title} title={title} action={<Link href={`/${slug}/${href}`} className="text-xs font-medium text-blue-600 hover:underline">Lihat semua →</Link>}>
            <List rows={rows} />
          </Panel>
        ))}
      </div>
    </div>
  );
}
