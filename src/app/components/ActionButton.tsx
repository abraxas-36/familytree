'use client';

import { type ReactNode, useState } from 'react';
import { t } from '@/utils/language';
import ConfirmButton from './ConfirmButton';

interface Props {
  url: string;
  method?: 'POST' | 'DELETE';
  body?: object;
  className?: string;
  /** Asks this first. */
  question?: string;
  children: ReactNode;
}

/** Sends one request, then reloads the page to show what changed. */
export default function ActionButton({ url, method = 'POST', body, className, question, children }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async () => {
    setBusy(true);
    const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) }).catch(() => null);
    if (response?.ok) return location.reload();
    setError(t((await response?.json().catch(() => null))?.error ?? 'The server could not be reached.'));
    setBusy(false);
  };
  return (
    <>
      {question
        ? <ConfirmButton className={className} label={String(children)} question={question} onConfirm={send} />
        : <button type="button" className={className} disabled={busy} onClick={send}>{children}</button>}
      {error && <span role="alert">{error}</span>}
    </>
  );
}
