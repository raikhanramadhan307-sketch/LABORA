import { redirect, notFound } from 'next/navigation';
import { getSession } from '@/lib/session';
import { query } from '@/lib/db';
import { ROLES, SLUG_TO_ROLE, NAV } from '@/lib/constants';
import Sidebar from '@/components/Sidebar';

export const dynamic = 'force-dynamic';

export default async function RoleLayout({ children, params }) {
  const s = await getSession();
  if (!s) redirect('/login');
  const role = SLUG_TO_ROLE[params.role];
  if (!role) notFound();
  if (role !== s.role) redirect(`/${ROLES[s.role].slug}/dashboard`);

  const { rows } = await query('SELECT id, nama, is_active FROM users WHERE id=$1', [s.uid]);
  if (!rows[0] || !rows[0].is_active) redirect('/api/logout');
  const unread = (await query(`SELECT count(*)::int AS n FROM notifications WHERE user_id=$1 AND channel='IN_APP' AND NOT is_read`, [s.uid])).rows[0].n;

  return (
    <div className="min-h-screen">
      <Sidebar slug={params.role} items={NAV[role]} user={rows[0]} roleLabel={ROLES[role].label} unread={unread} />
      <main className="min-h-screen p-5 pt-16 lg:ml-64 lg:p-8">
        <div className="no-print mb-4 flex justify-end">
          <span className="rounded-full bg-amber-100 px-3 py-1 text-[11px] font-semibold text-amber-800">[DATA UJI] Data sintetis untuk pengujian</span>
        </div>
        {children}
      </main>
    </div>
  );
}
