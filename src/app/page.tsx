import { getAccount, isApproved, isConfigured } from '@/server/auth';
import { readSite } from '@/server/storage';
import LoginForm from './components/LoginForm';
import ServerTree from './components/ServerTree';
import WaitingPage from './components/WaitingPage';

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
  if (!isApproved(account)) return <WaitingPage name={account.name} />;
  if (account.id === 'local') return <ServerTree />;
  const { accounts, suggestions } = await readSite();
  const waiting = account.owner ? suggestions.length + accounts.filter(each => !isApproved(each)).length : 0;
  return <ServerTree me={account.personId} waiting={waiting} />;
}
