import { NextResponse } from 'next/server';
import { requireOwner } from '@/server/auth';
import { deleteUnused, inTurn, readSite, readTree, writeSite, writeTree } from '@/server/storage';
import { applyChanges, isUnknown } from '@/utils/family';
import { filesIn, makesSense, mergeChanges } from '@/utils/permissions';

const refuse = (error: string, status = 409) => NextResponse.json({ error }, { status });
const done = () => NextResponse.json({ ok: true });

/** The owner's decisions about accounts and waiting changes. */
export async function POST(request: Request) {
  const owner = await requireOwner();
  if (owner instanceof NextResponse) return owner;
  const { action, id, person } = await request.json().catch(() => null) ?? {};

  return inTurn(async () => {
    const [{ people }, site] = await Promise.all([readTree(), readSite()]);
    const account = site.accounts.find(each => each.id === id);
    const suggestion = site.suggestions.find(each => each.id === id);

    if (action === 'link' && account) {
      if (typeof person !== 'string' || !Object.hasOwn(people, person) || people[person].kind || isUnknown(people[person])) return refuse('Choose who this is first.');
      if (site.accounts.some(each => each !== account && each.personId === person)) return refuse('Another account is already connected to that person.');
      account.personId = person;
      await writeSite(site);
      return done();
    }
    if (action === 'remove' && account && !account.owner) {
      const theirs = site.suggestions.filter(each => each.account === id);
      await writeSite({ accounts: site.accounts.filter(each => each !== account), suggestions: site.suggestions.filter(each => each.account !== id) });
      await deleteUnused(theirs.flatMap(each => filesIn(each.changes)));
      return done();
    }
    if (action === 'decline' && suggestion) {
      await writeSite({ ...site, suggestions: site.suggestions.filter(each => each !== suggestion) });
      await deleteUnused(filesIn(suggestion.changes));
      return done();
    }
    if (action === 'approve' && suggestion) {
      const merged = mergeChanges(people, suggestion.was, suggestion.changes);
      if (!makesSense(people, merged)) return refuse('This no longer fits the tree. Decline it, and ask them to make the change again.');
      const before = Object.fromEntries(Object.keys(merged).filter(each => people[each]).map(each => [each, people[each]]));
      await writeTree({ people: applyChanges(people, merged) });
      await writeSite({ ...site, suggestions: site.suggestions.filter(each => each !== suggestion) });
      await deleteUnused([...filesIn(before), ...filesIn(suggestion.changes)]);
      return done();
    }
    return refuse('That has changed or is already dealt with. Reload the page.');
  });
}
