import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSession } from '@/lib/session';
import { REPORTS, getReport } from '@/lib/reports';
import { PageHeader, Empty } from '@/components/ui';

export default async function Reports({ params, searchParams: sp }) {
  const s = await getSession();
  if (!['LAB_STAFF', 'LAB_HEAD'].includes(s.role)) notFound();
  const type = REPORTS[sp.type] ? sp.type : 'assets';
  const rep = await getReport(type);
  return (
    <div>
      <PageHeader title="Laporan & Ekspor" desc="Laporan aset, peminjaman, pemeliharaan, dan kerusakan. Ekspor PDF/CSV memuat tanda waktu pengunduhan.">
        <a className="btn btn-ghost" href={`/api/reports/${type}?format=csv`}>⬇ CSV</a>
        <a className="btn btn-primary" href={`/api/reports/${type}?format=pdf`}>⬇ PDF</a>
      </PageHeader>
      <div className="mb-4 flex flex-wrap gap-2">
        {Object.entries(REPORTS).map(([k, r]) => (
          <Link key={k} href={`/${params.role}/reports?type=${k}`} className={`btn btn-sm ${k === type ? 'btn-primary' : 'btn-ghost'}`}>{r.title}</Link>
        ))}
      </div>
      <div className="card overflow-x-auto">
        <table className="tbl"><thead><tr>{rep.cols.map(([, h]) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>{rep.rows.slice(0, 100).map((r, i) => <tr key={i}>{rep.cols.map(([k]) => <td key={k}>{r[k]}</td>)}</tr>)}</tbody></table>
        {!rep.rows.length && <Empty />}
        {rep.rows.length > 100 && <p className="p-3 text-center text-xs text-slate-400">Menampilkan 100 baris pertama dari {rep.rows.length}. Ekspor untuk data lengkap.</p>}
      </div>
    </div>
  );
}
