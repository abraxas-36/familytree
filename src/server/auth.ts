import { createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { promisify } from 'util';
import { type Account, inTurn, readSite, writeSite } from './storage';

const COOKIE = 'family-tree';
const DAYS = 30;
const familyPassword = () => process.env.FAMILY_PASSWORD ?? '';
const mac = (key: string, text: string) => createHmac('sha256', key).update(text).digest('hex');
const same = (a: string, b: string) => timingSafeEqual(Buffer.from(mac('compare', a)), Buffer.from(mac('compare', b)));
const refusal = (error: string, status: number) => NextResponse.json({ error }, { status });

const derive = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;
async function hash(password: string, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${(await derive(password, salt, 32)).toString('hex')}`;
}

/** Without a family password only `npm run dev` works, because it listens on this computer alone. */
const LOCAL: Account = { id: 'local', name: 'You', email: '', password: '', owner: true };
export const isConfigured = () => !!familyPassword() || process.env.NODE_ENV !== 'production';

/** Whoever is signed in, approved or not. */
export async function getAccount(): Promise<Account | null> {
  if (!familyPassword()) return isConfigured() ? LOCAL : null;
  const [id, expires, signature] = ((await cookies()).get(COOKIE)?.value ?? '').split('.');
  if (!signature || !(Number(expires) > Date.now())) return null;
  const account = (await readSite()).accounts.find(each => each.id === id);
  return account && same(signature, mac(account.password, `${id}.${expires}`)) ? account : null;
}

export const isApproved = (account: Account) => !!(account.owner || account.personId);

/** Returns the account behind a request, or the refusal to send. */
export async function requireMember(): Promise<Account | NextResponse> {
  if (!isConfigured()) return refusal('FAMILY_PASSWORD is not set', 503);
  const account = await getAccount();
  if (!account) return refusal('please sign in', 401);
  return isApproved(account) ? account : refusal('your account is waiting for approval', 403);
}

export async function requireOwner(): Promise<Account | NextResponse> {
  const account = await requireMember();
  return account instanceof NextResponse || account.owner ? account : refusal('only the owner can do that', 403);
}

async function startSession(account: Account) {
  // Signed with the password hash, so removing an account ends its sessions.
  const text = `${account.id}.${Date.now() + DAYS * 24 * 3600 * 1000}`;
  (await cookies()).set(COOKIE, `${text}.${mac(account.password, text)}`, {
    httpOnly: true, sameSite: 'strict', maxAge: DAYS * 24 * 3600, path: '/', secure: process.env.NODE_ENV === 'production',
  });
}

export const signOut = async () => { (await cookies()).delete(COOKIE); };

// shortcut: counts are per server and per email, so a stranger who knows an email can lock it for 15 minutes. Limit by address if that happens.
const attempts = { since: 0, counts: new Map<string, number>() };
/** Counts a try before its password is checked, so many at once cannot slip through. */
function tooMany(key: string, limit: number): boolean {
  if (Date.now() - attempts.since > 15 * 60 * 1000) {
    attempts.since = Date.now();
    attempts.counts.clear();
  }
  const count = (attempts.counts.get(key) ?? 0) + 1;
  attempts.counts.set(key, count);
  return count > limit;
}
const TOO_MANY = 'Too many tries. Wait 15 minutes, then try again.';

const cleanEmail = (email: string) => email.trim().toLowerCase();

/** Both return what went wrong, or null when the person is signed in. */
export async function signIn(email: string, password: string): Promise<string | null> {
  const key = cleanEmail(email);
  if (tooMany(key, 10)) return TOO_MANY;
  const account = (await readSite()).accounts.find(each => each.email === key);
  // Hashing for unknown emails too, so the time taken does not say which emails have accounts.
  const attempt = await hash(password, account?.password.split(':')[0] ?? 'nobody');
  if (!account || !same(attempt, account.password)) return 'That email or password is not right.';
  attempts.counts.delete(key);
  await startSession(account);
  return null;
}

export async function signUp(name: string, email: string, password: string, family: string): Promise<string | null> {
  if (tooMany('sign-up', 30)) return TOO_MANY;
  if (!familyPassword() || !same(family, familyPassword())) return 'That family password is not right.';
  if (!name.trim() || !/^\S+@\S+$/.test(email.trim())) return 'Fill in your name and email.';
  if (password.length < 8) return 'Use at least 8 characters for your own password.';
  if (same(password, family)) return 'Choose your own password, not the family one.';
  const account: Account = { id: randomUUID(), name: name.trim(), email: cleanEmail(email), password: await hash(password) };
  const taken = await inTurn(async () => {
    const site = await readSite();
    if (site.accounts.some(each => each.email === account.email)) return true;
    if (!site.accounts.length) account.owner = true;
    await writeSite({ ...site, accounts: [...site.accounts, account] });
    return false;
  });
  if (taken) return 'That email already has an account. Sign in instead.';
  await startSession(account);
  return null;
}
