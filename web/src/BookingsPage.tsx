import { CalendarDays, MapPin, Ticket } from 'lucide-react';
import { useState } from 'react';
import type { Booking } from '../../shared/contracts';
import { errorMessage } from './api';
import type { ApiClient } from './api';
import { categoryImage, dateLabel, hasStarted, money, timeLabel } from './format';
import { useNow, useResource } from './hooks';
import { Dialog, EmptyState, ErrorNote } from './ui';
import { TicketDialog } from './tickets/TicketDialog';

function CancelDialog({ booking, client, close, done, allowed }: {
  booking: Booking; client: ApiClient; close: () => void; done: () => void; allowed: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function cancel() {
    if (!allowed || pending) return;
    setError('');
    setPending(true);
    try {
      await client('/bookings/' + booking.id + '/cancel', { method: 'POST' });
      done();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }
  return (
    <Dialog title="Cancel booking?" onClose={close} busy={pending}>
      <p className="muted">Cancel {booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'} for <strong>{booking.event.name}</strong>? The seats will be released.</p>
      {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
      {!allowed && <div className="mt-4"><ErrorNote>Cancellation closes when the event starts.</ErrorNote></div>}
      <div className="dialog-actions mt-6">
        <button className="button secondary" type="button" disabled={pending} onClick={close}>Keep booking</button>
        <button className="button danger" type="button" disabled={pending || !allowed} onClick={cancel}>
          {pending ? 'Cancelling…' : 'Cancel booking'}
        </button>
      </div>
    </Dialog>
  );
}

export function BookingsPage({ client, notify }: { client: ApiClient; notify: (message: string) => void }) {
  const bookings = useResource<{ bookings: Booking[] }>(client, '/bookings/me');
  const [selected, setSelected] = useState<Booking>();
  const [ticketId, setTicketId] = useState<string>();
  const now = useNow();
  const rows = bookings.data?.bookings ?? [];
  return (
    <div className="shell inner-page">
      <header className="page-heading"><div>
        <h1>My bookings</h1>
        <p>Review your tickets and manage reservations before the event starts.</p>
      </div></header>
      {bookings.loading && !rows.length && <p className="muted" role="status">Loading bookings…</p>}
      {bookings.error && <div className="form-stack"><ErrorNote>{bookings.error}</ErrorNote>
        <button className="button secondary self-start" type="button" onClick={bookings.refresh}>Try again</button>
      </div>}
      {!bookings.loading && !bookings.error && !rows.length && (
        <EmptyState title="No bookings yet" action={<a className="button primary" href="#events">Explore events</a>}>
          Your tickets will appear here after you book an event.
        </EmptyState>
      )}
      <div className="booking-list">
        {rows.map(booking => (
          <article className="booking-card" key={booking.id}>
            <img className="booking-image" src={categoryImage(booking.event.category)} alt="" width="155" height="132" />
            <div className="booking-content">
              <div className="booking-title">
                <h2>{booking.event.name}</h2>
                <span className={'status-pill ' + booking.status}>{booking.status === 'confirmed' ? 'Confirmed' : 'Cancelled'}</span>
              </div>
              <div className="event-meta">
                <p><CalendarDays size={16} aria-hidden="true" /><time dateTime={booking.event.dateTime}>{dateLabel(booking.event.dateTime)} · {timeLabel(booking.event.dateTime)} IST</time></p>
                <p><MapPin size={16} aria-hidden="true" /><span>{booking.event.venue}</span></p>
              </div>
              <p className="booking-date">
                {booking.event.deleted ? 'Event removed · ' : ''}Booked {dateLabel(booking.bookedAt)}
              </p>
            </div>
            <div className="booking-summary">
              <span className="ticket-count"><Ticket size={16} aria-hidden="true" />{booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'}</span>
              <strong>{money(booking.totalPrice)}</strong>
              {booking.status === 'confirmed' && !hasStarted(booking.event.dateTime, now) && (
                <div className="ticket-actions">
                  {!booking.event.deleted && <button type="button" className="button primary"
                    onClick={() => setTicketId(booking.id)}>View ticket</button>}
                  <button type="button" className="button secondary" onClick={() => setSelected(booking)}>Cancel booking</button>
                </div>
              )}
            </div>
          </article>
        ))}
      </div>
      {ticketId && <TicketDialog id={ticketId} client={client} close={() => { setTicketId(undefined); bookings.refresh(); }} />}
      {selected && <CancelDialog booking={selected} client={client} allowed={!hasStarted(selected.event.dateTime, now)} close={() => setSelected(undefined)}
        done={() => { setSelected(undefined); bookings.refresh(); notify('Booking cancelled. The seats have been released.'); }} />}
    </div>
  );
}
