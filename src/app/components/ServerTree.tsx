'use client';

import { useState } from 'react';
import { createServerStore } from '@/utils/store';
import FamilyApp from './FamilyApp';

export default function ServerTree() {
  const [store] = useState(createServerStore);
  return <FamilyApp store={store} />;
}
