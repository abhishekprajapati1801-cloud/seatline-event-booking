import { CalendarDays, LayoutDashboard, LogOut, Ticket } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ApiClient } from './api';
import type { User } from '../../shared/contracts';
import { AdminPage } from './AdminPage';
import { BookingsPage } from './BookingsPage';
import { EventsPage } from './EventsPage';
import { Brand, Notice } from './ui';

const navigation = [
  { path: 'events', label: 'Events', Icon: CalendarDays },
  { path: 'bookings', label: 'My bookings', Icon: Ticket },
  { path: 'manage', label: 'Manage events', Icon: LayoutDashboard },
] as const;

function pageFromHash() {
  return navigation.find(item => '#' + item.path === window.location.hash)?.path ?? 'events';
}

export function Workspace({ user, client, signOut }: { user: User; client: ApiClient; signOut?: () => void }) {
  const [page, setPage] = useState(pageFromHash);
  const [notice, setNotice] = useState('');
  const isAdmin = user.role === 'admin';
  const activePage = page === 'manage' && !isAdmin ? 'events' : page;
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
            <span className="account-avatar" title={user.name} aria-label={user.name}>
              {Array.from(user.name)[0]?.toUpperCase()}
            </span>
            {signOut ? <button className="sign-out" type="button" aria-label="Sign out" onClick={() => signOut()}>
              <LogOut size={17} aria-hidden="true" /><span>Sign out</span>
            </button> : <span className="demo-tag">Demo</span>}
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
