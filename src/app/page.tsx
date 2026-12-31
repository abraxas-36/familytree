import { getAccess } from '@/server/auth';
import LoginForm from './components/LoginForm';
import ServerTree from './components/ServerTree';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const access = await getAccess();
  if (access === 'open') return <ServerTree />;
  if (access === 'locked') return <LoginForm />;
  return (
    <main className="centred">
      <h1>Set a password first</h1>
      <p>Add FAMILY_PASSWORD to .env.local and restart. Without it, anyone who finds this address could read your family&apos;s records.</p>
    </main>
  );
}
