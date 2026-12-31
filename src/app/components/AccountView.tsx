'use client';

import Link from 'next/link';
import type { Changes, People } from '@/types/family';
import { describeChanges } from '@/utils/describe';
import { isUnknown, lifespan, nameOf } from '@/utils/family';
import { t } from '@/utils/language';
import ActionButton from './ActionButton';
import LanguageSwitch, { useLanguage } from './LanguageSwitch';
import LinkPerson from './LinkPerson';

interface Listed { id: string; name: string; email: string; owner?: boolean; personId?: string; approved: boolean; guess?: string }
interface Props {
  people: People;
  me: string;
  isOwner: boolean;
  accounts: Listed[];
  suggestions: { id: string; author: string; at: string; changes: Changes }[];
}

/** Someone's own account. For the owner also everyone else's, and what waits for a decision. */
export default function AccountView({ people, me, isOwner, accounts, suggestions }: Props) {
  useLanguage();
  const account = accounts.find(each => each.id === me);
  const named = (id?: string) => (id ? nameOf(people[id]) : t('nobody on the tree'));
  const options = Object.keys(people).filter(id => !people[id].kind && !isUnknown(people[id]))
    .map((id): [string, string] => [id, [people[id].name, lifespan(people[id])].filter(Boolean).join(', ')])
    .sort(([, a], [, b]) => a.localeCompare(b));
  const link = (each: Listed, action: string) => (
    <LinkPerson key={each.personId} account={each.id} chosen={each.personId ?? each.guess} options={options} action={action} />
  );
  const joining = accounts.filter(each => !each.approved);

  return (
    <main className="account">
      <div className="section-title">
        <Link className="link" href="/">{t('Back to the tree')}</Link>
        <LanguageSwitch />
      </div>
      <h1>{account?.name}</h1>
      {account && (isOwner
        ? <div className="actions">{t('You on the tree')} {link(account, t('Save'))}</div>
        : <p>{t('You on the tree')}: {named(account.personId)}</p>)}

      {isOwner && (
        <section>
          <h2>{t('People asking to join')}</h2>
          {!joining.length && <p>{t('Nobody is waiting.')}</p>}
          {joining.map(each => (
            <article key={each.id}>
              <h3>{each.name}</h3>
              <p>{each.email}</p>
              <p>{t(each.guess ? 'This looks like the person below. Check that it is really them.' : 'No single match on the tree. Choose who they are, or add them to the tree first.')}</p>
              <div className="actions">
                {link(each, t('Approve'))}
                <ActionButton url="/api/account" body={{ action: 'remove', id: each.id }}>{t('Decline')}</ActionButton>
              </div>
            </article>
          ))}
        </section>
      )}

      <section>
        <h2>{t('Changes waiting for approval')}</h2>
        {!suggestions.length && <p>{t('Nothing is waiting.')}</p>}
        {suggestions.map(({ id, author, at, changes }) => (
          <article key={id}>
            {isOwner && <p>{accounts.find(each => each.id === author)?.name}, <time dateTime={at}>{at.slice(0, 10)}</time></p>}
            {describeChanges(people, changes).map(({ who, lines, files }, i) => (
              <div key={i}>
                <h3>{who}</h3>
                <ul>
                  {lines.map(line => <li key={line}>{line}</li>)}
                  {files.map(file => <li key={file.id}><a href={`/api/files/${file.id}`} target="_blank" rel="noopener">{file.label}</a></li>)}
                </ul>
              </div>
            ))}
            {isOwner && (
              <div className="actions">
                <ActionButton url="/api/account" className="primary" body={{ action: 'approve', id }}>{t('Approve')}</ActionButton>
                <ActionButton url="/api/account" body={{ action: 'decline', id }}>{t('Decline')}</ActionButton>
              </div>
            )}
          </article>
        ))}
      </section>

      {isOwner && (
        <section>
          <h2>{t('Family members')}</h2>
          <p>{t('Someone who forgets their password can join again after you remove their account. Their place on the tree stays.')}</p>
          {accounts.filter(each => each.approved && !each.owner).map(each => (
            <article key={each.id}>
              <h3>{each.name}</h3>
              <p>{each.email}</p>
              <p>{t('On the tree')}: {named(each.personId)}</p>
              <ActionButton url="/api/account" className="link" question={t('Remove this account?')} body={{ action: 'remove', id: each.id }}>{t('Remove account')}</ActionButton>
            </article>
          ))}
        </section>
      )}
      <section><ActionButton url="/api/login" method="DELETE">{t('Sign out')}</ActionButton></section>
    </main>
  );
}
