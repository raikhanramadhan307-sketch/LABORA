'use client';
export default function PrintButton({ label = 'Cetak Label' }) {
  return <button type="button" onClick={() => window.print()} className="btn btn-ghost btn-sm no-print">{label}</button>;
}
