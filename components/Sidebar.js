'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { LayoutDashboard, Package, ArrowLeftRight, Wrench, TriangleAlert, Bell, FileText, Users, Database, KeyRound, LogOut, Trash2, Timer, Menu, X, FlaskConical } from 'lucide-react';
import { logout } from '@/lib/actions';

const ICONS = { LayoutDashboard, Package, ArrowLeftRight, Wrench, TriangleAlert, Bell, FileText, Users, Database, KeyRound, Trash2, Timer };

export default function Sidebar({ slug, items, user, roleLabel, unread }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="no-print fixed left-3 top-3 z-30 rounded-lg bg-slate-900 p-2 text-white lg:hidden" aria-label="Buka menu">
        <Menu size={20} />
      </button>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-slate-900 text-slate-300 transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center justify-between px-5 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white"><FlaskConical size={22} /></div>
            <div>
              <div className="text-lg font-bold leading-none text-white">Labora</div>
              <div className="mt-1 text-[10px] uppercase tracking-wider text-slate-400">LIMMS</div>
            </div>
          </div>
          <button onClick={() => setOpen(false)} className="lg:hidden"><X size={18} /></button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3">
          {items.map((it) => {
            const href = `/${slug}/${it.href}`;
            const active = path === href || path.startsWith(href + '/');
            const Icon = ICONS[it.icon] || Package;
            return (
              <Link key={it.href} href={href} onClick={() => setOpen(false)} className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${active ? 'bg-blue-600 text-white' : 'hover:bg-slate-800 hover:text-white'}`}>
                <Icon size={18} />
                <span className="flex-1">{it.label}</span>
                {it.href === 'notifications' && unread > 0 && <span className="rounded-full bg-red-500 px-1.5 text-[10px] font-bold text-white">{unread}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-slate-800 p-4">
          <div className="mb-3">
            <div className="truncate text-sm font-semibold text-white">{user.nama}</div>
            <div className="truncate text-xs text-slate-400">{roleLabel}</div>
          </div>
          <form action={logout}>
            <button className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-800 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-red-600 hover:text-white">
              <LogOut size={16} /> Keluar
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
