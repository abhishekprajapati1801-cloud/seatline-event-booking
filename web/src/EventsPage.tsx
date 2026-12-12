import { ArrowDown, ArrowRight, CalendarDays, LayoutGrid, MapPin, Mic2, Minus, Plus, Search, SlidersHorizontal, Theater, Trophy, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Booking, Event } from '../../shared/contracts';
import { ApiError, errorMessage } from './api';
import type { ApiClient } from './api';
import { categoryImage, categoryLabel, dateLabel, dayLabel, hasStarted, money, monthLabel, timeLabel } from './format';
import { useNow, useResource } from './hooks';
import { Dialog, EmptyState, ErrorNote, TextField } from './ui';

const initialFilters = { q: '', category: '', venue: '', from: '', to: '', minPrice: '', maxPrice: '' };
type Filters = typeof initialFilters;
const categoryTabs = [
  { value: '', label: 'All events', Icon: LayoutGrid },
  { value: 'concert', label: 'Concerts', Icon: Mic2 },
  { value: 'conference', label: 'Conferences', Icon: Users },
  { value: 'theatre', label: 'Theatre', Icon: Theater },
  { value: 'sports', label: 'Sports', Icon: Trophy },
];
const advancedFields = [
  { name: 'venue', label: 'Venue', type: 'text', placeholder: 'Find a venue' },
  { name: 'category', label: 'Category', type: 'text', placeholder: 'Any category' },
  { name: 'from', label: 'From date', type: 'date' },
  { name: 'to', label: 'To date', type: 'date' },
  { name: 'minPrice', label: 'Min price (₹)', type: 'number' },
  { name: 'maxPrice', label: 'Max price (₹)', type: 'number' },
] as const;

function EventCard({ event, now, onBook }: { event: Event; now: number; onBook: () => void }) {
  const started = hasStarted(event.dateTime, now);
  const soldOut = event.availableSeats === 0;
  return (
    <article className="event-card">
      <div className="event-image">
        <img src={categoryImage(event.category)} alt="" width="900" height="507" />
        <time className="calendar-tile" dateTime={event.dateTime} aria-label={dateLabel(event.dateTime)}>
          <span>{monthLabel(event.dateTime)}</span><strong>{dayLabel(event.dateTime)}</strong>
        </time>
      </div>
      <div className="event-details">
        <div className="event-labels">
          <span className={'category-pill ' + event.category.replace(/[^a-z]/g, '')}>{categoryLabel(event.category)}</span>
          {!soldOut && <span className="seats-left"><span />{event.availableSeats} seats left</span>}
        </div>
        <h3>{event.name}</h3>
        <div className="event-meta">
          <p><CalendarDays size={16} aria-hidden="true" /><time dateTime={event.dateTime}>{dateLabel(event.dateTime)} · {timeLabel(event.dateTime)}</time></p>
          <p><MapPin size={16} aria-hidden="true" /><span>{event.venue}</span></p>
        </div>
        <div className="event-action">
          <p><strong>{event.price === 0 ? 'Free' : money(event.price)}</strong>{event.price !== 0 && <small>per ticket</small>}</p>
          <button className="button primary" type="button" disabled={started || soldOut}
            aria-label={started || soldOut ? undefined : 'Book ' + event.name} onClick={onBook}>
            {started ? 'Started' : soldOut ? 'Sold out' : 'Book'}
            {!started && !soldOut && <ArrowRight size={16} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </article>
  );
}

function BookDialog({ event, now, client, close, confirm, refresh }: {
  event: Event; now: number; client: ApiClient; close: () => void;
  confirm: (message: string) => void; refresh: () => void;
}) {
  const [quantity, setQuantity] = useState('1');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const tickets = Number(quantity);
  const open = !hasStarted(event.dateTime, now) && event.availableSeats > 0;
  const valid = Number.isInteger(tickets) && tickets >= 1 && tickets <= event.availableSeats;

  async function book(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (pending || !open || !valid) return;
    setError('');
    setPending(true);
    try {
      const { booking } = await client<{ booking: Booking }>('/events/' + event.id + '/book', {
        method: 'POST', body: { tickets },
      });
      confirm(`Booked ${booking.tickets} ${booking.tickets === 1 ? 'ticket' : 'tickets'} for ${booking.event.name}.`);
    } catch (err) {
      setError(errorMessage(err));
      if (err instanceof ApiError && (err.status === 409 || err.status === 404)) refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog title="Book tickets" onClose={close} busy={pending}>
      <div className="dialog-event">
        <img src={categoryImage(event.category)} alt="" width="96" height="70" />
        <div>
          <p className="dialog-event-name">{event.name}</p>
          <p>{dateLabel(event.dateTime)} · {timeLabel(event.dateTime)} IST</p>
          <p>{event.venue}</p>
        </div>
      </div>
      <form className="form-stack mt-5" onSubmit={book}>
        {error && <ErrorNote>{error}</ErrorNote>}
        {!open && <ErrorNote>{event.availableSeats === 0 ? 'This event is sold out.' : 'This event has started.'}</ErrorNote>}
        <div className="quantity-row">
          <div><label className="field-label mb-1" htmlFor="ticket-quantity">Tickets</label><p className="muted text-sm">{event.availableSeats} available</p></div>
          <div className="stepper">
            <button aria-label="Decrease tickets" type="button" disabled={pending || tickets <= 1} onClick={() => setQuantity(String(Math.max(1, tickets - 1)))}>
              <Minus size={18} aria-hidden="true" />
            </button>
            <input id="ticket-quantity" type="number" min={1} max={Math.max(1, event.availableSeats)} step={1}
              required value={quantity} onChange={formEvent => setQuantity(formEvent.target.value)} />
            <button aria-label="Increase tickets" type="button" disabled={pending || tickets >= event.availableSeats} onClick={() => setQuantity(String(Math.min(event.availableSeats, tickets + 1)))}>
              <Plus size={18} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="dialog-total"><span>Booking total</span><strong>{valid ? money(Math.round(event.price * 100) * tickets / 100) : '—'}</strong></div>
        <div className="dialog-actions">
          <button className="button secondary" type="button" onClick={close} disabled={pending}>Back</button>
          <button className="button primary" type="submit" disabled={pending || !open || !valid}>
            {pending ? 'Booking…' : 'Confirm booking'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function EventsPage({ client, notify }: { client: ApiClient; notify: (message: string) => void }) {
  const [draft, setDraft] = useState<Filters>(initialFilters);
  const [applied, setApplied] = useState<Filters>(initialFilters);
  const [advanced, setAdvanced] = useState(false);
  const [bookingEvent, setBookingEvent] = useState<Event>();
  const now = useNow();
  const params = new URLSearchParams(Object.entries(applied).map(([key, value]) => [key, value.trim()]).filter(([, value]) => value));
  const path = params.size ? '/events/search?' + params : '/events';
  const events = useResource<{ events: Event[] }>(client, path);
  const rows = events.data?.events ?? [];
  const fieldErrors = events.fields ?? {};
  const hasFieldErrors = Object.keys(fieldErrors).length > 0;
  useEffect(() => {
    if (hasFieldErrors) setAdvanced(true);
  }, [hasFieldErrors]);

  function update(key: keyof Filters, value: string) {
    setDraft(previous => ({ ...previous, [key]: value }));
  }
  function clear() {
    setDraft(initialFilters);
    setApplied(initialFilters);
  }
  function category(value: string) {
    update('category', value);
    setApplied(previous => ({ ...previous, category: value }));
  }

  return (
    <div className="shell events-page">
      <section className="hero">
        <div className="hero-content">
          <h1>Find your<br />next event.</h1>
          <p>Explore upcoming concerts, theatre, sports, and conferences.</p>
          <button className="button hero-button" type="button" onClick={() => {
            document.getElementById('event-list-title')?.focus({ preventScroll: true });
            document.getElementById('event-list')?.scrollIntoView({ block: 'start' });
          }}>Browse events <ArrowDown size={17} aria-hidden="true" /></button>
        </div>
      </section>

      <section className="events-section" id="event-list" aria-labelledby="event-list-title">
        <div className="section-heading">
          <h2 id="event-list-title" tabIndex={-1}>Upcoming events</h2>
          <p>All times are in IST</p>
        </div>
        <form className="search-form" role="search" onSubmit={event => { event.preventDefault(); setApplied(draft); }}>
          <div className="search-bar">
            <label className="search-field">
              <Search size={20} aria-hidden="true" />
              <input type="search" aria-label="Search events or venues" placeholder="Search events or venues" maxLength={120}
                value={draft.q} onChange={event => update('q', event.target.value)} />
            </label>
            <button type="button" className={'button secondary filter-button' + (advanced ? ' chosen' : '')}
              aria-expanded={advanced} aria-controls="advanced-filters" onClick={() => setAdvanced(value => !value)}>
              <SlidersHorizontal size={17} aria-hidden="true" /> <span>Filters</span>
            </button>
            <button type="submit" className="button primary search-submit">Search</button>
          </div>
          <div className="advanced-filters" id="advanced-filters" hidden={!advanced}>
            {advancedFields.map(({ label, name, type, ...extra }) => (
              <TextField key={name} label={label} name={name} type={type} {...extra}
                value={draft[name]} maxLength={type === 'text' ? 120 : undefined}
                min={type === 'number' ? 0 : undefined} step={type === 'number' ? '0.01' : undefined}
                error={fieldErrors[name]}
                onChange={event => update(name, event.target.value)} />
            ))}
          </div>
        </form>
        <div className="results-bar">
          <div className="category-tabs" role="group" aria-label="Event categories">
            {categoryTabs.map(({ value, label, Icon }) => (
              <button className="category-tab" key={value} type="button" aria-pressed={applied.category.toLowerCase() === value}
                onClick={() => category(value)}><Icon size={15} aria-hidden="true" />{label}</button>
            ))}
          </div>
          <div className="results-count">
            {params.size > 0 && <button type="button" className="text-button" onClick={clear}>Clear filters</button>}
            <span aria-live="polite">{events.loading ? 'Loading…' : events.error ? '' : rows.length + (rows.length === 1 ? ' event' : ' events')}</span>
          </div>
        </div>
        <div aria-busy={events.loading}>
          {events.error ? (
            <div className="form-stack"><ErrorNote>{events.error}</ErrorNote>
              {!hasFieldErrors && <button className="button secondary self-start" type="button" onClick={events.refresh}>Try again</button>}
            </div>
          ) : rows.length ? (
            <div className="event-grid">{rows.map(event => <EventCard key={event.id} event={event} now={now} onBook={() => setBookingEvent(event)} />)}</div>
          ) : !events.loading && (
            <EmptyState title={params.size ? 'No matching events' : 'No upcoming events'}
              action={params.size > 0 && <button className="button secondary" type="button" onClick={clear}>Clear filters</button>}>
              {params.size ? 'Try a different search or broaden your filters.' : 'Check back when new events are added.'}
            </EmptyState>
          )}
        </div>
      </section>
      {bookingEvent && <BookDialog client={client} now={now} event={rows.find(row => row.id === bookingEvent.id) ?? bookingEvent}
        close={() => setBookingEvent(undefined)} refresh={events.refresh}
        confirm={message => { setBookingEvent(undefined); events.refresh(); notify(message); }} />}
    </div>
  );
}
