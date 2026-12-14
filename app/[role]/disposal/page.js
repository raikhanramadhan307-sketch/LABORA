import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getSession } from '@/lib/session';
import { query } from '@/lib/db';
import { approveDisposal } from '@/lib/actions';
import { PageHeader, Flash, Badge, Empty } from '@/components/ui';

export default async function Disposal({ params, searchParams: sp }) {
  const s = await getSession();
  if (s.role !== 'LAB_HEAD') notFound();
  const { rows } = await query(`SELECT a.id,a.kode_aset,a.nama,a.kondisi,c.nama AS kategori FROM assets a JOIN asset_categories c ON c.id=a.category_id WHERE a.status='Menunggu Penghapusan' ORDER BY a.created_at`);
  return (
    <div>
      <PageHeader title="Penghapusan Aset" desc="Aset berstatus Dihapuskan hanya setelah disetujui Kepala Laboratorium" />
      <Flash sp={sp} />
      <div className="card overflow-x-auto">
        <table className="tbl"><thead><tr><th>Kode</th><th>Nama</th><th>Kategori</th><th>Kondisi</th><th></th></tr></thead>
          <tbody>
            {rows.map((a) => (
              <tr key={a.id}><td className="font-mono text-xs">{a.kode_aset}</td><td>{a.nama}</td><td>{a.kategori}</td><td><Badge v={a.kondisi} /></td>
                <td className="flex gap-2"><Link className="btn btn-ghost btn-sm" href={`/${params.role}/assets/${a.id}`}>Detail</Link>
                  <form action={approveDisposal}><input type="hidden" name="id" value={a.id} /><button className="btn btn-danger btn-sm">Setujui Penghapusan</button></form></td></tr>
            ))}
          </tbody></table>
        {!rows.length && <Empty text="Tidak ada pengajuan penghapusan." />}
      </div>
    </div>
  );
}
