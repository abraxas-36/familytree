'use client';

import { FormEvent, useState } from 'react';

export default function LoginForm() {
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
    else setError(response?.status === 401 ? 'That password is not right.' : 'The server could not be reached.');
  };

  return (
    <main className="centred">
      <h1>Thum family tree</h1>
      <form onSubmit={submit}>
        <label>
          Password
          <input type="password" autoComplete="current-password" autoFocus required value={password}
            onChange={event => setPassword(event.target.value)} />
        </label>
        <button className="primary">Open</button>
        {error && <p role="alert">{error}</p>}
      </form>
    </main>
  );
}
