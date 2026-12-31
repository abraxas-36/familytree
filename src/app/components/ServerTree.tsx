'use client';

import { useState } from 'react';
import { createServerStore } from '@/utils/store';
import FamilyApp from './FamilyApp';

/** `account` is what the link to the account page says. */
export default function ServerTree({ me, account }: { me?: string; account?: string }) {
  const [store] = useState(createServerStore);
  return <FamilyApp store={store} me={me}>{account && <a className="link" href="/account">{account}</a>}</FamilyApp>;
}
