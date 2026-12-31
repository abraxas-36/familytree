import { getAccount, isApproved, isConfigured } from '@/server/auth';
import { readSite } from '@/server/storage';
import ActionButton from './components/ActionButton';
import LoginForm from './components/LoginForm';
import ServerTree from './components/ServerTree';

export const dynamic = 'force-dynamic';

export default async function Home() {
  if (!isConfigured()) {
    return (
      <main className="centred">
        <h1>Set a password first</h1>
        <p>Add FAMILY_PASSWORD to .env.local and restart. Without it, anyone who finds this address could read your family&apos;s records.</p>
      </main>
    );
  }
  const account = await getAccount();
  if (!account) return <LoginForm />;
  if (!isApproved(account)) {
    return (
      <main className="centred">
        <h1>Almost there</h1>
        <p>Thank you, {account.name}. Your place on the family tree is being confirmed. Come back later and this page will show the tree.</p>
        <ActionButton url="/api/login" method="DELETE">Sign out</ActionButton>
      </main>
    );
  }
  if (account.id === 'local') return <ServerTree />;
  const { accounts, suggestions } = await readSite();
  const waiting = account.owner ? suggestions.length + accounts.filter(each => !isApproved(each)).length : 0;
  return <ServerTree me={account.personId} account={waiting ? `Approve (${waiting})` : 'Account'} />;
}
