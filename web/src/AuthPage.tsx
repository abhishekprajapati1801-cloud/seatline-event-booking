import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Session } from '../../shared/contracts';
import { ApiError, createClient, errorMessage } from './api';
import { Brand, ErrorNote, TextField } from './ui';

const api = createClient();

export function AuthPage({ onSession, notice }: { onSession: (session: Session) => void; notice: string }) {
  const [registering, setRegistering] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setError('');
    setFields({});
    setPending(true);
    try {
      const session = await api<Session>('/auth/' + (registering ? 'register' : 'login'), { method: 'POST', body });
      onSession(session);
    } catch (err) {
      setError(errorMessage(err));
      if (err instanceof ApiError) setFields(err.fields);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="auth-shell">
      <header className="site-header"><div className="shell header-inner"><Brand /></div></header>
      <main className="auth-layout shell">
        <div className="auth-image" aria-hidden="true" />
        <section className="auth-panel" aria-labelledby="auth-title">
          <h1 id="auth-title">{registering ? 'Create an account' : 'Sign in'}</h1>
          <p className="muted mt-2">
            {registering ? 'Create an account to browse events and book tickets.' : 'Sign in to find events and manage your bookings.'}
          </p>
          {(error || notice) && <div className="mt-5"><ErrorNote>{error || notice}</ErrorNote></div>}
          <form className="form-stack mt-6" onSubmit={submit}>
            {registering && <TextField label="Full name" name="name" autoComplete="name" minLength={2} maxLength={80} required error={fields.name} />}
            <TextField label="Email address" name="email" type="email" autoComplete="email" maxLength={254} required error={fields.email} />
            <TextField label="Password" name="password" type="password" placeholder={registering ? 'At least 10 characters' : undefined}
              autoComplete={registering ? 'new-password' : 'current-password'} minLength={registering ? 10 : undefined}
              maxLength={128} required error={fields.password} />
            <button type="submit" className="button primary justify-between" disabled={pending}>
              {pending ? 'Please wait…' : registering ? 'Create account' : 'Sign in'}
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </form>
          <p className="auth-switch">
            {registering ? 'Already have an account? ' : 'New to Seatline? '}
            <button className="text-button" type="button" disabled={pending} onClick={() => {
              setRegistering(value => !value);
              setError('');
              setFields({});
            }}>{registering ? 'Sign in' : 'Create an account'}</button>
          </p>
        </section>
      </main>
    </div>
  );
}
