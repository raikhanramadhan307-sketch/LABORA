import Link from 'next/link';

export function Flash({ sp }) {
  if (!sp) return null;
  return (
    <>
      {sp.ok && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{sp.ok}</div>}
      {sp.err && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{sp.err}</div>}
    </>
  );
}

export function PageHeader({ title, desc, children }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        {desc && <p className="mt-1 text-sm text-slate-500">{desc}</p>}
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

const TONES = {
  green: 'bg-emerald-100 text-emerald-700',
  blue: 'bg-blue-100 text-blue-700',
  amber: 'bg-amber-100 text-amber-700',
  red: 'bg-red-100 text-red-700',
  orange: 'bg-orange-100 text-orange-700',
  yellow: 'bg-yellow-100 text-yellow-800',
  slate: 'bg-slate-100 text-slate-600',
  indigo: 'bg-indigo-100 text-indigo-700',
  teal: 'bg-teal-100 text-teal-700',
  purple: 'bg-purple-100 text-purple-700',
};
const MAP = {
  Terdaftar: 'yellow', Tersedia: 'green', Dipinjam: 'blue', 'Dalam Pemeliharaan': 'amber', Rusak: 'red', 'Dalam Perbaikan': 'orange', 'Menunggu Penghapusan': 'purple', Dihapuskan: 'slate',
  Diajukan: 'yellow', Disetujui: 'teal', Dikembalikan: 'green', Terlambat: 'red', Ditolak: 'red', Dibatalkan: 'slate',
  Terjadwal: 'blue', Berjalan: 'amber', Selesai: 'green',
  Dilaporkan: 'yellow', Divalidasi: 'blue', Ditugaskan: 'indigo',
  Baik: 'green', 'Rusak Ringan': 'amber', 'Rusak Berat': 'red',
  Preventif: 'teal', Korektif: 'orange', Ringan: 'green', Sedang: 'amber', Berat: 'red',
};
export function Badge({ v, tone }) {
  if (!v) return null;
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${TONES[tone || MAP[v] || 'slate']}`}>{v}</span>;
}

export function Stat({ label, value, tone = 'blue', href }) {
  const c = { blue: 'text-blue-600 bg-blue-50', green: 'text-emerald-600 bg-emerald-50', red: 'text-red-600 bg-red-50', amber: 'text-amber-600 bg-amber-50', slate: 'text-slate-600 bg-slate-100' }[tone];
  const inner = (
    <div className="card flex items-center gap-4 p-5 transition hover:shadow-md">
      <div className={`flex h-12 w-12 items-center justify-center rounded-xl text-xl font-bold ${c}`}>{value}</div>
      <div className="text-sm font-medium text-slate-600">{label}</div>
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

export function Bars({ items }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <p className="text-sm text-slate-400">Belum ada data.</p>;
  return (
    <div className="space-y-2.5">
      {items.map((i) => (
        <div key={i.label}>
          <div className="mb-1 flex justify-between text-xs text-slate-600">
            <span>{i.label}</span>
            <span className="font-semibold">{i.value}</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full bg-blue-500" style={{ width: `${(i.value / max) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Panel({ title, children, action }) {
  return (
    <div className="card p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-semibold text-slate-900">{title}</h2>
        {action}
      </div>
      {children}
    </div>
  );
}

export function Empty({ text = 'Belum ada data.' }) {
  return <p className="py-8 text-center text-sm text-slate-400">{text}</p>;
}

export function Pagination({ page, total, size, base, params = {} }) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages <= 1) return null;
  const href = (p) => {
    const q = new URLSearchParams({ ...params, page: String(p) });
    return `${base}?${q.toString()}`;
  };
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm text-slate-500">
      <span>Halaman {page} dari {pages} ({total} data)</span>
      <div className="flex gap-2">
        {page > 1 && <Link className="btn btn-ghost btn-sm" href={href(page - 1)}>‹ Sebelumnya</Link>}
        {page < pages && <Link className="btn btn-ghost btn-sm" href={href(page + 1)}>Berikutnya ›</Link>}
      </div>
    </div>
  );
}

export function Stepper({ steps, current, failed }) {
  const idx = steps.indexOf(current);
  return (
    <ol className="flex items-center gap-1 text-[11px]">
      {steps.map((s, i) => (
        <li key={s} className="flex items-center gap-1">
          <span className={`rounded-full px-2 py-0.5 font-semibold ${failed ? 'bg-red-100 text-red-700' : i <= idx ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-400'}`}>{s}</span>
          {i < steps.length - 1 && <span className="text-slate-300">›</span>}
        </li>
      ))}
    </ol>
  );
}

export function Field({ label, children }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
    </div>
  );
}
