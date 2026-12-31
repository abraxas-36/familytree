'use client';

import { useState } from 'react';
import { t } from '@/utils/language';
import ActionButton from './ActionButton';

interface Props { account: string; chosen?: string; options: [id: string, name: string][]; action: string }

/** Chooses who on the tree an account belongs to. */
export default function LinkPerson({ account, chosen = '', options, action }: Props) {
  const [person, setPerson] = useState(chosen);
  return (
    <>
      <select aria-label={t('On the tree')} value={person} onChange={event => setPerson(event.target.value)}>
        <option value="">{t('Choose someone on the tree')}</option>
        {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
      </select>
      <ActionButton url="/api/account" className="primary" body={{ action: 'link', id: account, person }}>{action}</ActionButton>
    </>
  );
}
