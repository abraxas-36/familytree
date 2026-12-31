'use client';

import { FormEvent, useState } from 'react';
import { t } from '@/utils/language';
import LanguageSwitch, { useLanguage } from './LanguageSwitch';

export default function LoginForm() {
  useLanguage();
  const [joining, setJoining] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    const response = await fetch(joining ? '/api/signup' : '/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    }).catch(() => null);
    if (response?.ok) return location.reload();
    setError(t((await response?.json().catch(() => null))?.error ?? 'The server could not be reached.'));
    setBusy(false);
  };

  return (
    <main className="centred">
      <h1>Thum</h1>
      <form onSubmit={submit}>
        {joining && <label>{t('Your full name')}<input name="name" autoComplete="name" maxLength={200} required /></label>}
        <label>{t('Email')}<input name="email" type="email" autoComplete="username" maxLength={200} required /></label>
        <label>
          {t(joining ? 'Choose your own password' : 'Password')}
          <input name="password" type="password" autoComplete={joining ? 'new-password' : 'current-password'} minLength={joining ? 8 : undefined} maxLength={200} required />
        </label>
        {joining && <label>{t('Family password')}<input name="family" type="password" autoComplete="off" maxLength={200} required /></label>}
        <button className="primary" disabled={busy}>{t(joining ? 'Join the family' : 'Sign in')}</button>
        {error && <p role="alert">{error}</p>}
        <button type="button" className="link" onClick={() => { setJoining(!joining); setError(''); }}>
          {t(joining ? 'I already have an account' : 'Join with the family password')}
        </button>
      </form>
      <LanguageSwitch />
    </main>
  );
}
