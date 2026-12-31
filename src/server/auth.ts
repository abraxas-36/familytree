import { createHmac, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

const COOKIE = 'family-tree';
const password = () => process.env.FAMILY_PASSWORD ?? '';
const sign = (text: string) => createHmac('sha256', text).update('family-tree-session').digest();

/** Without a password only `npm run dev` works, because it listens on this computer alone. */
export type Access = 'open' | 'locked' | 'unconfigured';

export async function getAccess(): Promise<Access> {
  if (!password()) return process.env.NODE_ENV === 'production' ? 'unconfigured' : 'open';
  const session = Buffer.from((await cookies()).get(COOKIE)?.value ?? '', 'hex');
  const expected = sign(password());
  return session.length === expected.length && timingSafeEqual(session, expected) ? 'open' : 'locked';
}

/** Returns the refusal to send, or null when the request may go on. */
export async function refuse(): Promise<NextResponse | null> {
  const access = await getAccess();
  if (access === 'open') return null;
  return access === 'locked'
    ? NextResponse.json({ error: 'please sign in' }, { status: 401 })
    : NextResponse.json({ error: 'FAMILY_PASSWORD is not set' }, { status: 503 });
}

export async function signIn(attempt: string): Promise<boolean> {
  if (!password() || !timingSafeEqual(sign(attempt), sign(password()))) {
    await new Promise(resolve => setTimeout(resolve, 800));
    return false;
  }
  (await cookies()).set(COOKIE, sign(password()).toString('hex'), {
    httpOnly: true, sameSite: 'strict', maxAge: 30 * 24 * 3600, path: '/',
    secure: process.env.NODE_ENV === 'production',
  });
  return true;
}
