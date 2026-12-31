'use client';

import { useState } from 'react';
import { t } from '@/utils/language';
import { createServerStore } from '@/utils/store';
import FamilyApp from './FamilyApp';
import { useLanguage } from './LanguageSwitch';

/** `waiting` counts what the owner has to decide. Without it there are no accounts, as on your own computer. */
export default function ServerTree({ me, waiting }: { me?: string; waiting?: number }) {
  useLanguage();
  const [store] = useState(createServerStore);
  return (
    <FamilyApp store={store} me={me}>
      {waiting !== undefined && <a className="link" href="/account">{waiting ? t('Approve ({0})', waiting) : t('Account')}</a>}
    </FamilyApp>
  );
}
