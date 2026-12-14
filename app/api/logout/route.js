import { NextResponse } from 'next/server';
import { COOKIE } from '@/lib/token';

export async function GET(req) {
  const res = NextResponse.redirect(new URL('/login', req.url));
  res.cookies.delete(COOKIE);
  return res;
}
