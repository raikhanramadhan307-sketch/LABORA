import { NextResponse } from 'next/server';
import { verifyToken, signToken, COOKIE, cookieOpts } from './lib/token';
import { ROLES } from './lib/constants';

export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'] };

const SLUGS = Object.values(ROLES).map((r) => r.slug);

export async function middleware(req) {
  const { pathname } = req.nextUrl;
  if (pathname === '/api/logout' || pathname === '/login') return NextResponse.next();

  const tok = req.cookies.get(COOKIE)?.value;
  const p = tok ? await verifyToken(tok) : null;

  if (!p) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    if (tok) url.searchParams.set('err', 'Sesi berakhir karena tidak aktif selama 15 menit. Silakan login kembali.');
    const res = NextResponse.redirect(url);
    if (tok) res.cookies.delete(COOKIE);
    return res;
  }

  const slug = ROLES[p.role]?.slug;
  const seg = pathname.split('/')[1];
  if (pathname === '/') return NextResponse.redirect(new URL(`/${slug}/dashboard`, req.url));
  if (SLUGS.includes(seg) && seg !== slug) {
    return NextResponse.redirect(new URL(`/${slug}/dashboard?err=${encodeURIComponent('Anda tidak berwenang mengakses halaman tersebut (HTTP 403)')}`, req.url));
  }

  // Sesi geser: token diperbarui selama pengguna aktif (idle timeout 15 menit)
  const res = NextResponse.next();
  const t = await signToken({ uid: p.uid, role: p.role, nama: p.nama, email: p.email });
  res.cookies.set(COOKIE, t, cookieOpts);
  return res;
}
