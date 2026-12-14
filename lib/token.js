import { SignJWT, jwtVerify } from 'jose';

const key = () => new TextEncoder().encode(process.env.AUTH_SECRET || 'dev-secret-ubah-di-env');

export const COOKIE = 'limms_session';
export const cookieOpts = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.COOKIE_SECURE === 'true',
  path: '/',
  maxAge: 15 * 60, // JWT 15 menit (REQ-NFR-02)
};

export async function signToken(payload) {
  return new SignJWT(payload).setProtectedHeader({ alg: 'HS256' }).setIssuedAt().setExpirationTime('15m').sign(key());
}

export async function verifyToken(token) {
  try {
    const { payload } = await jwtVerify(token, key());
    return payload;
  } catch {
    return null;
  }
}
