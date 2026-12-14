import { getSession } from '@/lib/session';
import { query } from '@/lib/db';
import { fmtDateTime } from '@/lib/format';
import { markRead, markAllRead } from '@/lib/actions';
import { PageHeader, Empty } from '@/components/ui';

export default async function Notifications() {
  const s = await getSession();
  const { rows } = await query(`SELECT * FROM notifications WHERE user_id=$1 AND channel='IN_APP' ORDER BY created_at DESC LIMIT 50`, [s.uid]);
  return (
    <div className="max-w-3xl">
      <PageHeader title="Notifikasi" desc="Pemberitahuan in-app: jadwal pemeliharaan, tenggat pengembalian, dan laporan kerusakan">
        <form action={markAllRead}><button className="btn btn-ghost">Tandai semua dibaca</button></form>
      </PageHeader>
      <div className="card divide-y divide-slate-100">
        {rows.map((n) => (
          <div key={n.id} className={`flex items-start justify-between gap-4 p-4 ${n.is_read ? '' : 'bg-blue-50/60'}`}>
            <div>
              <div className="text-sm text-slate-800">{!n.is_read && <span className="mr-2 inline-block h-2 w-2 rounded-full bg-blue-600" />}{n.pesan}</div>
              <div className="mt-1 text-xs text-slate-400">{n.tipe} • {fmtDateTime(n.created_at)}</div>
            </div>
            {!n.is_read && <form action={markRead}><input type="hidden" name="id" value={n.id} /><button className="btn btn-ghost btn-sm">Dibaca</button></form>}
          </div>
        ))}
        {!rows.length && <Empty text="Belum ada notifikasi." />}
      </div>
    </div>
  );
}
