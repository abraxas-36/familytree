import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getAccount, isApproved, isConfigured } from '@/server/auth';
import { type Account, readSite, readTree } from '@/server/storage';
import type { People } from '@/types/family';
import { lifespan } from '@/utils/family';
import { describeChanges, matchName, mergeChanges } from '@/utils/permissions';
import ActionButton from '../components/ActionButton';
import LinkPerson from '../components/LinkPerson';

export const dynamic = 'force-dynamic';

const optionsOf = (people: People) => Object.keys(people).filter(id => !people[id].kind)
  .map((id): [string, string] => [id, [people[id].name, lifespan(people[id])].filter(Boolean).join(', ')])
  .sort(([, a], [, b]) => a.localeCompare(b));

export default async function AccountPage() {
  const account = isConfigured() ? await getAccount() : null;
  if (!account || !isApproved(account)) redirect('/');
  const [{ people }, { accounts, suggestions }] = await Promise.all([readTree(), readSite()]);
  const nameOf = (id?: string) => (id && people[id] ? people[id].name : 'nobody on the tree');
  const mine = account.owner ? suggestions : suggestions.filter(each => each.account === account.id);
  const options = optionsOf(people);
  const guess = (name: string) => {
    const found = matchName(people, name);
    return found.length === 1 ? found[0] : undefined;
  };
  const link = (each: Account, action: string) => (
    <LinkPerson key={each.personId} account={each.id} chosen={each.personId && people[each.personId] ? each.personId : guess(each.name)} options={options} action={action} />
  );
  const joining = accounts.filter(each => !isApproved(each));

  return (
    <main className="account">
      <Link className="link" href="/">Back to the tree</Link>
      <h1>{account.name}</h1>
      {account.owner ? <div className="actions">You are {link(account, 'Save')}</div> : <p>You are {nameOf(account.personId)} on the tree.</p>}

      {account.owner && (
        <section>
          <h2>People asking to join</h2>
          {!joining.length && <p>Nobody is waiting.</p>}
          {joining.map(each => (
            <article key={each.id}>
              <h3>{each.name}</h3>
              <p>{each.email}. {guess(each.name) ? 'This looks like the person below. Check that it is really them.' : 'No single match on the tree. Choose who they are, or add them to the tree first.'}</p>
              <div className="actions">
                {link(each, 'Approve')}
                <ActionButton url="/api/account" body={{ action: 'remove', id: each.id }}>Decline</ActionButton>
              </div>
            </article>
          ))}
        </section>
      )}

      <section>
        <h2>Changes waiting for approval</h2>
        {!mine.length && <p>Nothing is waiting.</p>}
        {mine.map(({ id, account: author, at, was, changes }) => (
          <article key={id}>
            {account.owner && <p>From {accounts.find(each => each.id === author)?.name}, <time dateTime={at}>{at.slice(0, 10)}</time></p>}
            {describeChanges(people, mergeChanges(people, was, changes)).map(({ who, lines, files }, i) => (
              <div key={i}>
                <h3>{who}</h3>
                <ul>
                  {lines.map(line => <li key={line}>{line}</li>)}
                  {files.map(file => <li key={file.id}><a href={`/api/files/${file.id}`} target="_blank" rel="noopener">{file.label}</a></li>)}
                </ul>
              </div>
            ))}
            {account.owner && (
              <div className="actions">
                <ActionButton url="/api/account" className="primary" body={{ action: 'approve', id }}>Approve</ActionButton>
                <ActionButton url="/api/account" body={{ action: 'decline', id }}>Decline</ActionButton>
              </div>
            )}
          </article>
        ))}
      </section>

      {account.owner && (
        <section>
          <h2>Family members</h2>
          <p>Someone who forgets their password can join again after you remove their account. Their place on the tree stays.</p>
          {accounts.filter(each => each.personId && !each.owner).map(each => (
            <article key={each.id}>
              <h3>{each.name}</h3>
              <p>{each.email}, {nameOf(each.personId)} on the tree</p>
              <ActionButton url="/api/account" className="link" question="Remove this account?" body={{ action: 'remove', id: each.id }}>Remove account</ActionButton>
            </article>
          ))}
        </section>
      )}
      <section><ActionButton url="/api/login" method="DELETE">Sign out</ActionButton></section>
    </main>
  );
}
