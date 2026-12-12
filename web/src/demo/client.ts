import type { Booking, Event, EventInput } from '../../../shared/contracts';
import { sampleCatalog } from '../../../shared/catalog';
import { parseCode, ticketCode, ticketStatus, verification } from '../../../shared/tickets';
import { dateBoundary, instant, MAX_SEATS, priceMinor, wholeNumber } from '../../../shared/validation';
import { ApiError } from '../api';
import type { ApiClient } from '../api';

// The public build uses this adapter instead of the authenticated HTTP client.
// No real accounts, tokens, or shared database are involved.
type DemoEvent = Event & { deleted: boolean };
interface Store { events: DemoEvent[]; bookings: Booking[] }
const key = 'seatline.sample.v1';

function read(): Store {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null');
    if (Array.isArray(saved?.events) && Array.isArray(saved?.bookings)) return saved;
  } catch { /* Private browsing may block storage. Keep changes in memory. */ }
  return {
    events: sampleCatalog(Date.now()).map(e => ({ ...e, id: e.code, deleted: false })),
    bookings: [],
  };
}

const db = read();

export function resetDemo() {
  try { sessionStorage.removeItem(key); } catch { /* Reload clears the in-memory copy. */ }
  window.location.hash = 'events';
  window.location.reload();
}

function invalid(fields: Record<string, string>): never {
  throw new ApiError(422, { message: 'Check the highlighted fields.', fields });
}

function findEvent(id: string) {
  const event = db.events.find(item => item.id === id);
  if (!event) throw new ApiError(404, { message: 'Event not found.' });
  return event;
}

function findBooking(id: string) {
  const booking = db.bookings.find(item => item.id === id);
  if (!booking) throw new ApiError(404, { message: 'No booking matches this ticket in this tab.' });
  return { ...booking, event: findEvent(booking.event.id) };
}

function list(query: string, manage: boolean) {
  const params = new URLSearchParams(query);
  const read = (field: string) => params.get(field)?.trim().toLowerCase() ?? '';
  const min = read('minPrice') ? priceMinor(Number(read('minPrice'))) : 0;
  const max = read('maxPrice') ? priceMinor(Number(read('maxPrice'))) : Infinity;
  const start = read('from') ? dateBoundary(read('from')) : -Infinity;
  const end = read('to') ? dateBoundary(read('to'), true) : Infinity;
  if (min === null) invalid({ minPrice: 'Enter a valid minimum price.' });
  if (max === null || max < min) invalid({ maxPrice: 'Choose a valid maximum at least as high as the minimum.' });
  if (start === null) invalid({ from: 'Enter a valid start date.' });
  if (end === null || end < start) invalid({ to: 'Choose an end date on or after the start date.' });
  const events = db.events.filter(e => {
    const time = Date.parse(e.dateTime);
    const venue = e.venue.toLowerCase();
    const price = Math.round(e.price * 100);
    return !e.deleted && (manage || time > Date.now()) && time >= start && time <= end &&
      price >= min && price <= max && (!read('category') || e.category === read('category')) &&
      venue.includes(read('venue')) && (venue.includes(read('q')) || e.name.toLowerCase().includes(read('q')));
  });
  return { events: events.sort((a, b) => Date.parse(a.dateTime) - Date.parse(b.dateTime)) };
}

function saveEvent(input: EventInput, id?: string) {
  const code = input.code.trim().toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(code)) invalid({ code: 'Use letters, numbers, dashes or underscores.' });
  if (db.events.some(e => e.code === code && e.id !== id)) invalid({ code: 'Choose a unique event code.' });
  const name = input.name.trim();
  const venue = input.venue.trim();
  const category = input.category.trim().toLowerCase();
  if (!name || !venue || !category) invalid({ name: 'Enter a name, venue and category.' });
  if (instant(input.dateTime) === null) invalid({ dateTime: 'Enter a valid date.' });
  if (priceMinor(input.price) === null) invalid({ price: 'Enter a valid price.' });
  const fields = { name, category, code, venue, price: input.price, dateTime: input.dateTime };
  if (id) return { event: Object.assign(findEvent(id), fields) };
  const availableSeats = wholeNumber(input.availableSeats, 0, MAX_SEATS);
  if (availableSeats === null) invalid({ availableSeats: 'Enter a valid number of seats.' });
  const event = { ...fields, id: crypto.randomUUID(), deleted: false, availableSeats };
  db.events.push(event);
  return { event };
}

function handle(path: string, method: string, body: unknown) {
  const [route, query] = path.split('?');
  const [, resource, id, action] = route.split('/');
  const now = Date.now();
  if (resource === 'bookings') {
    if (id === 'me') return { bookings: db.bookings.map(b => findBooking(b.id)) };
    if (id === 'verify') {
      const reference = parseCode((body as { code: string }).code);
      if (!reference) invalid({ code: 'Enter the complete SL1 code printed on the ticket.' });
      return { verification: verification(findBooking(reference), now) };
    }
    const booking = findBooking(id);
    if (action === 'ticket') {
      if (ticketStatus(booking, now) !== 'valid') throw new ApiError(409, { message: 'This ticket is inactive.' });
      return { ticket: { booking, code: ticketCode(id) } };
    }
    if (action === 'cancel' && method === 'POST' && booking.status === 'confirmed' && Date.parse(booking.event.dateTime) > now) {
      db.bookings.find(b => b.id === id)!.status = 'cancelled';
      booking.event.availableSeats += booking.tickets;
      return { booking: findBooking(id) };
    }
    throw new ApiError(409, { message: 'This booking cannot be cancelled.' });
  }
  if (resource !== 'events') throw new ApiError(404);
  if (method === 'GET') return list(query, id === 'manage');
  if (!id || method === 'PUT') return saveEvent(body as EventInput, id);
  const event = findEvent(id);
  if (event.deleted) throw new ApiError(404);
  if (method === 'DELETE') {
    event.deleted = true;
    return;
  }
  if (action === 'add-seats') {
    const reserved = db.bookings.filter(b => b.event.id === id && b.status === 'confirmed')
      .reduce((total, b) => total + b.tickets, 0);
    const seats = wholeNumber((body as { seats: number }).seats, 1, MAX_SEATS - reserved - event.availableSeats);
    if (!seats) invalid({ seats: 'Enter a positive quantity within capacity.' });
    event.availableSeats += seats;
    return { event };
  }
  if (action !== 'book') throw new ApiError(404);
  const tickets = wholeNumber((body as { tickets: number }).tickets, 1, event.availableSeats);
  if (!tickets || Date.parse(event.dateTime) <= now) throw new ApiError(409, { message: 'Tickets are unavailable.' });
  const booking: Booking = {
    id: crypto.randomUUID(), userId: 'demo', event, tickets, ticketPrice: event.price,
    totalPrice: Math.round(event.price * 100) * tickets / 100,
    bookedAt: new Date(now).toISOString(), status: 'confirmed',
  };
  event.availableSeats -= tickets;
  db.bookings.unshift(booking);
  return { booking };
}

export const demoClient: ApiClient = async <T>(path: string, options?: { method?: string; body?: unknown }) => {
  const result = handle(path, options?.method ?? 'GET', options?.body);
  if (options?.method && options.method !== 'GET') {
    try { sessionStorage.setItem(key, JSON.stringify(db)); } catch { /* State remains available in memory. */ }
  }
  return structuredClone(result) as T;
};
