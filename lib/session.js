import { cookies } from 'next/headers';
import { verifyToken, COOKIE } from './token';

export async function getSession() {
  const t = cookies().get(COOKIE)?.value;
  return t ? verifyToken(t) : null;
}
