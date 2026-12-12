import { CalendarDays, LayoutDashboard, LogOut, Ticket } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '../../shared/contracts';
import { createClient } from './api';
import { AdminPage } from './AdminPage';
import { AuthPage } from './AuthPage';
import { BookingsPage } from './BookingsPage';
import { EventsPage } from './EventsPage';
import { Brand, Notice } from './ui';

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

const navigation = [
  { path: 'events', label: 'Events', Icon: CalendarDays },
  { path: 'bookings', label: 'My bookings', Icon: Ticket },
  { path: 'manage', label: 'Manage events', Icon: LayoutDashboard },
] as const;

function pageFromHash() {
  return navigation.find(item => '#' + item.path === window.location.hash)?.path ?? 'events';
}

function SignedIn({ session, signOut }: { session: Session; signOut: (expired?: boolean) => void }) {
  const [page, setPage] = useState(pageFromHash);
  const [notice, setNotice] = useState('');
  const isAdmin = session.user.role === 'admin';
  const activePage = page === 'manage' && !isAdmin ? 'events' : page;
  const client = useMemo(() => createClient(session.token, () => signOut(true)), [session.token, signOut]);
  useEffect(() => {
    function onHashChange() {
      setPage(pageFromHash());
      window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content" onClick={event => {
        event.preventDefault();
        document.getElementById('main-content')?.focus();
      }}>Skip to content</a>
      <header className="site-header">
        <div className="shell header-inner">
          <Brand />
          <nav className="site-nav" aria-label="Main">
            {navigation.filter(item => item.path !== 'manage' || isAdmin).map(({ path, label, Icon }) => (
              <a href={'#' + path} key={path} aria-current={activePage === path ? 'page' : undefined}>
                <Icon size={17} aria-hidden="true" />{label}
              </a>
            ))}
          </nav>
          <div className="account-actions">
            <span className="account-avatar" title={session.user.name} aria-label={session.user.name}>
              {Array.from(session.user.name)[0]?.toUpperCase()}
            </span>
            <button className="sign-out" type="button" aria-label="Sign out" onClick={() => signOut()}>
              <LogOut size={17} aria-hidden="true" /><span>Sign out</span>
            </button>
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1}>
        {activePage === 'events' && <EventsPage client={client} notify={setNotice} />}
        {activePage === 'bookings' && <BookingsPage client={client} notify={setNotice} />}
        {activePage === 'manage' && <AdminPage client={client} notify={setNotice} />}
      </main>
      {notice && <Notice dismiss={() => setNotice('')}>{notice}</Notice>}
    </div>
  );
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

  if (!session) return <AuthPage notice={notice} onSession={value => {
    saveSession(value);
    setSession(value);
    setNotice('');
  }} />;
  return <SignedIn session={session} signOut={signOut} />;
}
