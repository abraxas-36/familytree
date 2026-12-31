import { randomUUID } from 'crypto';
import { NextResponse } from 'next/server';
import { requireMember } from '@/server/auth';
import { inTurn, readSite, readTree, writeSite, writeTree } from '@/server/storage';
import { applyChanges } from '@/utils/family';
import { isChanges, makesSense, mayApply, mergeChanges } from '@/utils/permissions';
import type { People } from '@/types/family';

export const dynamic = 'force-dynamic';

const MAX_BODY = 8 * 1024 * 1024;

export async function GET() {
  const account = await requireMember();
  return account instanceof NextResponse ? account : NextResponse.json(await readTree());
}

/** Takes the changed people, and the same people as they were before the change. */
export async function PATCH(request: Request) {
  const account = await requireMember();
  if (account instanceof NextResponse) return account;
  if (Number(request.headers.get('content-length')) > MAX_BODY) return NextResponse.json({ error: 'that is too much at once' }, { status: 413 });
  const body = await request.json().catch(() => null);
  if (!isChanges(body?.people) || !isChanges(body.was) || Object.values(body.was).includes(null)) {
    return NextResponse.json({ error: 'the changes were not understood' }, { status: 400 });
  }
  const { people: changes, was } = body as { people: People; was: People };

  return inTurn(async () => {
    const { people } = await readTree();
    const merged = mergeChanges(people, was, changes);
    if (!makesSense(people, merged)) {
      return NextResponse.json({ error: 'it does not fit the tree as it is now. Reload the page and try again' }, { status: 409 });
    }
    if (account.owner || mayApply(people, account.personId, merged)) {
      await writeTree({ people: applyChanges(people, merged) });
      return NextResponse.json({ status: 'saved' });
    }
    const site = await readSite();
    // Several files for one person arrive one by one, and should be one decision.
    const last = site.suggestions.at(-1);
    const ids = Object.keys(changes);
    if (last?.account === account.id && ids.length === 1 && last.changes[ids[0]] && changes[ids[0]] && JSON.stringify(last.was) === JSON.stringify(was)) {
      // A new id, so the owner cannot approve something added after they looked.
      last.id = randomUUID();
      last.changes = mergeChanges(last.changes as People, was, changes);
    } else {
      site.suggestions.push({ id: randomUUID(), account: account.id, at: new Date().toISOString(), was, changes });
    }
    await writeSite(site);
    return NextResponse.json({ status: 'waiting' });
  });
}
