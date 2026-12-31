'use client';

import { FormEvent, useState } from 'react';
import { t } from '@/utils/language';
import LanguageSwitch, { useLanguage } from './LanguageSwitch';

export default function LoginForm() {
  useLanguage();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const response = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    }).catch(() => null);
    if (response?.ok) location.reload();
    else setError(t(response?.status === 401 ? 'That password is not right.' : 'The server could not be reached.'));
  };

  return (
    <main className="centred">
      <h1>Thum</h1>
      <form onSubmit={submit}>
        <label>
          {t('Password')}
          <input type="password" autoComplete="current-password" autoFocus required value={password}
            onChange={event => setPassword(event.target.value)} />
        </label>
        <button className="primary">{t('Open')}</button>
        {error && <p role="alert">{error}</p>}
      </form>
      <LanguageSwitch />
    </main>
  );
}
