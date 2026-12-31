import { redirect } from 'next/navigation';
import { getAccount, isApproved, isConfigured } from '@/server/auth';
import { readSite, readTree } from '@/server/storage';
import { matchName, mergeChanges } from '@/utils/permissions';
import AccountView from '../components/AccountView';

export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const account = isConfigured() ? await getAccount() : null;
  if (!account || !isApproved(account)) redirect('/');
  const [{ people }, { accounts, suggestions }] = await Promise.all([readTree(), readSite()]);
  const guess = (name: string) => {
    const found = matchName(people, name);
    return found.length === 1 ? found[0] : undefined;
  };
  // Only what the page shows leaves the server: never a password hash, and other accounts only for the owner.
  const listed = (account.owner ? accounts : [account]).map(({ id, name, email, owner, personId }) => ({
    id, name, email, owner, personId: personId && people[personId] ? personId : undefined, approved: !!(owner || personId), guess: guess(name),
  }));
  const changes = suggestions.filter(each => account.owner || each.account === account.id)
    .map(({ id, account: author, at, was, changes }) => ({ id, author, at, changes: mergeChanges(people, was, changes) }));
  return <AccountView people={people} me={account.id} isOwner={!!account.owner} accounts={listed} suggestions={changes} />;
}
