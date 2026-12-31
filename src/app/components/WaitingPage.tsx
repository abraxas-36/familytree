'use client';

import { t } from '@/utils/language';
import ActionButton from './ActionButton';
import LanguageSwitch, { useLanguage } from './LanguageSwitch';

/** What someone sees between joining and being confirmed. */
export default function WaitingPage({ name }: { name: string }) {
  useLanguage();
  return (
    <main className="centred">
      <h1>{t('Almost there')}</h1>
      <p>{t('Thank you, {0}. Your place on the family tree is being confirmed. Come back later and this page will show the tree.', name)}</p>
      <ActionButton url="/api/login" method="DELETE">{t('Sign out')}</ActionButton>
      <LanguageSwitch />
    </main>
  );
}
