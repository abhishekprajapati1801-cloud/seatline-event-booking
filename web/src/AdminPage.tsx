import { CalendarDays, MapPin, Pencil, Plus, ScanLine, Trash2 } from 'lucide-react';
import { VerifyTicket } from './tickets/VerifyTicket';
import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Event } from '../../shared/contracts';
import { ApiError, errorMessage } from './api';
import type { ApiClient } from './api';
import { categories, categoryLabel, dateLabel, hasStarted, localInput, money, timeLabel } from './format';
import { useNow, useResource } from './hooks';
import { Dialog, EmptyState, ErrorNote, TextField } from './ui';

type Action = { type: 'create' } | { type: 'edit' | 'seats' | 'delete'; event: Event };
type Complete = { close: () => void; done: (notice: string) => void };

function EventEditor({ event, client, close, done }: Complete & { event?: Event; client: ApiClient }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const currentDate = event ? localInput(event.dateTime) : '';

  async function save(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (pending) return;
    const data = new FormData(formEvent.currentTarget);
    const inputDate = String(data.get('dateTime'));
    const body = {
      code: data.get('code'), name: data.get('name'), venue: data.get('venue'),
      category: data.get('category'), price: Number(data.get('price')),
      dateTime: event && inputDate === currentDate ? event.dateTime : inputDate + ':00+05:30',
      ...(event ? {} : { availableSeats: Number(data.get('availableSeats')) }),
    };
    setPending(true);
    setError('');
    setFields({});
    try {
      const updated = await client<{ event: Event }>(event ? '/events/' + event.id : '/events', {
        method: event ? 'PUT' : 'POST', body,
      });
      done(updated.event.name + (event ? ' updated.' : ' created.'));
    } catch (err) {
      setError(errorMessage(err));
      if (err instanceof ApiError) setFields(err.fields);
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog title={event ? 'Edit event' : 'Create event'} onClose={close} busy={pending}>
      <form className="form-stack" onSubmit={save}>
        {error && <ErrorNote>{error}</ErrorNote>}
        <TextField label="Event name" name="name" defaultValue={event?.name} maxLength={100} required error={fields.name} />
        <div className="form-columns">
          <TextField label="Event code" name="code" defaultValue={event?.code} maxLength={32} required error={fields.code} />
          <TextField label="Category" name="category" list="event-categories" defaultValue={event?.category} maxLength={40} required error={fields.category} />
          <datalist id="event-categories">{categories.map(value => <option value={value} key={value} />)}</datalist>
        </div>
        <TextField label="Venue" name="venue" defaultValue={event?.venue} maxLength={120} required error={fields.venue} />
        <TextField label="Date and time (IST)" name="dateTime" type="datetime-local" defaultValue={currentDate} required error={fields.dateTime} />
        <div className={event ? undefined : 'form-columns'}>
          <TextField label="Ticket price (₹)" name="price" type="number" defaultValue={event?.price} min={0} max={1_000_000}
            step="0.01" required error={fields.price} />
          {!event && <TextField label="Available seats" name="availableSeats" type="number" min={0} max={1_000_000}
            step={1} required error={fields.availableSeats} />}
        </div>
        <div className="dialog-actions">
          <button className="button secondary" type="button" disabled={pending} onClick={close}>Back</button>
          <button className="button primary" type="submit" disabled={pending}>{pending ? 'Saving…' : event ? 'Save changes' : 'Create event'}</button>
        </div>
      </form>
    </Dialog>
  );
}

function StockDialog({ event, client, close, done }: Complete & { event: Event; client: ApiClient }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [field, setField] = useState('');
  async function add(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (pending) return;
    const seats = Number(new FormData(formEvent.currentTarget).get('seats'));
    setPending(true);
    setError('');
    setField('');
    try {
      await client('/events/' + event.id + '/add-seats', { method: 'POST', body: { seats } });
      done(seats + (seats === 1 ? ' seat added to ' : ' seats added to ') + event.name + '.');
    } catch (err) {
      setError(errorMessage(err));
      if (err instanceof ApiError) setField(err.fields.seats ?? '');
    } finally {
      setPending(false);
    }
  }
  return (
    <Dialog title="Add seats" onClose={close} busy={pending}>
      <p className="muted mb-4"><strong>{event.name}</strong> currently has {event.availableSeats} available {event.availableSeats === 1 ? 'seat' : 'seats'}.</p>
      <form className="form-stack" onSubmit={add}>
        {error && <ErrorNote>{error}</ErrorNote>}
        <TextField label="Seats to add" name="seats" type="number" min={1} max={1_000_000} step={1} required error={field} />
        <div className="dialog-actions">
          <button className="button secondary" type="button" disabled={pending} onClick={close}>Back</button>
          <button className="button primary" type="submit" disabled={pending}>{pending ? 'Adding…' : 'Add seats'}</button>
        </div>
      </form>
    </Dialog>
  );
}

function DeleteDialog({ event, client, close, done }: Complete & { event: Event; client: ApiClient }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      await client('/events/' + event.id, { method: 'DELETE' });
      done(event.name + ' was removed.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }
  return (
    <Dialog title="Delete event?" onClose={close} busy={pending}>
      <p className="muted">Remove <strong>{event.name}</strong> from listings and close it to new bookings?</p>
      {error && <div className="mt-4"><ErrorNote>{error}</ErrorNote></div>}
      <div className="dialog-actions mt-6">
        <button className="button secondary" type="button" disabled={pending} onClick={close}>Keep event</button>
        <button className="button danger" type="button" disabled={pending} onClick={remove}>{pending ? 'Deleting…' : 'Delete event'}</button>
      </div>
    </Dialog>
  );
}

export function AdminPage({ client, notify }: { client: ApiClient; notify: (message: string) => void }) {
  const events = useResource<{ events: Event[] }>(client, '/events/manage');
  const [action, setAction] = useState<Action>();
  const [checking, setChecking] = useState(false);
  const now = useNow();
  const rows = events.data?.events ?? [];
  const complete = {
    close: () => setAction(undefined),
    done: (message: string) => { setAction(undefined); events.refresh(); notify(message); },
  };
  return (
    <div className="shell inner-page">
      <header className="page-heading"><div>
        <h1>Manage events</h1>
        <p>Publish event details and manage ticket availability.</p>
      </div>
        <div className="ticket-actions">
        <button className="button secondary" type="button" onClick={() => setChecking(true)}>
          <ScanLine size={17} aria-hidden="true" />Verify ticket
        </button>
        <button className="button primary" type="button" onClick={() => setAction({ type: 'create' })}>
          <Plus size={17} aria-hidden="true" />Create event
        </button>
        </div>
      </header>
      {checking && <VerifyTicket client={client} close={() => setChecking(false)} />}
      {events.loading && !rows.length && <p className="muted" role="status">Loading events…</p>}
      {events.error && <div className="form-stack"><ErrorNote>{events.error}</ErrorNote>
        <button className="button secondary self-start" type="button" onClick={events.refresh}>Try again</button>
      </div>}
      {!events.loading && !events.error && rows.length === 0 && (
        <EmptyState title="No events yet">Create an event to publish it in the catalog.</EmptyState>
      )}
      {rows.length > 0 && (
        <div className="admin-list">
          <div className="admin-list-heading" aria-hidden="true"><span>Event</span><span>Date and venue</span><span>Availability</span><span>Actions</span></div>
          {rows.map(event => (
            <article className="admin-row" key={event.id} aria-label={event.name}>
              <div className="admin-name">
                <h2>{event.name}</h2>
                <p>{event.code} <span>·</span> {categoryLabel(event.category)}</p>
              </div>
              <div className="event-meta">
                <p><CalendarDays size={16} aria-hidden="true" /><time dateTime={event.dateTime}>{dateLabel(event.dateTime)} · {timeLabel(event.dateTime)} IST</time></p>
                <p><MapPin size={16} aria-hidden="true" /><span>{event.venue}</span></p>
              </div>
              <div className="admin-stock">
                <span className={'status-pill ' + (hasStarted(event.dateTime, now) || !event.availableSeats ? 'neutral' : 'confirmed')}>
                  {hasStarted(event.dateTime, now) ? 'Started' : event.availableSeats ? event.availableSeats + ' seats' : 'Sold out'}
                </span>
                <span>{money(event.price)} / ticket</span>
              </div>
              <div className="admin-actions">
                <button className="button secondary" type="button" aria-label={'Add seats to ' + event.name}
                  onClick={() => setAction({ type: 'seats', event })}><Plus size={15} aria-hidden="true" />Seats</button>
                <button className="icon-button" type="button" aria-label={'Edit ' + event.name} title="Edit event"
                  onClick={() => setAction({ type: 'edit', event })}><Pencil size={17} aria-hidden="true" /></button>
                <button className="icon-button destructive" type="button" aria-label={'Delete ' + event.name} title="Delete event"
                  onClick={() => setAction({ type: 'delete', event })}><Trash2 size={17} aria-hidden="true" /></button>
              </div>
            </article>
          ))}
        </div>
      )}
      {action?.type === 'create' && <EventEditor client={client} {...complete} />}
      {action?.type === 'edit' && <EventEditor event={action.event} client={client} {...complete} />}
      {action?.type === 'seats' && <StockDialog event={action.event} client={client} {...complete} />}
      {action?.type === 'delete' && <DeleteDialog event={action.event} client={client} {...complete} />}
    </div>
  );
}
