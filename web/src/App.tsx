import { useCallback, useMemo, useState } from 'react';
import type { Session } from '../../shared/contracts';
import { createClient } from './api';
import { AuthPage } from './AuthPage';
import { Workspace } from './Workspace';

const storageKey = 'seatline.session';

function savedSession(): Session | null {
  try {
    const session = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
    return typeof session?.token === 'string' && typeof session?.user?.name === 'string' ? session : null;
  } catch {
    return null;
  }
}

function saveSession(value: Session | null) {
  try {
    if (value) sessionStorage.setItem(storageKey, JSON.stringify(value));
    else sessionStorage.removeItem(storageKey);
  } catch {
    // A browser that blocks session storage can still use the active tab.
  }
}

export function App() {
  const [session, setSession] = useState(savedSession);
  const [notice, setNotice] = useState('');
  const signOut = useCallback((expired = false) => {
    saveSession(null);
    setSession(null);
    setNotice(expired ? 'Your session expired. Sign in again to continue.' : '');
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const client = useMemo(() => createClient(session?.token, () => signOut(true)), [session?.token, signOut]);
  if (!session) return <AuthPage notice={notice} onSession={value => {
    saveSession(value);
    setSession(value);
    setNotice('');
  }} />;
  return <Workspace user={session.user} client={client} signOut={signOut} />;
}
