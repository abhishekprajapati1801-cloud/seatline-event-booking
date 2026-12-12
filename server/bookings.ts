import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { Router } from 'express';
import type { Booking } from '../shared/contracts.ts';
import { parseCode, ticketCode, ticketStatus, verification } from '../shared/tickets.ts';
import { currentUser, requireAdmin } from './auth.ts';
import { writeTransaction } from './db.ts';
import { activeEvent, eventView } from './events.ts';
import type { EventRow } from './events.ts';
import { HttpError, invalid, record } from './http.ts';
import { wholeNumber } from '../shared/validation.ts';

interface BookingRow extends EventRow {
  booking_id: string;
  user_id: string;
  tickets: number;
  ticket_price_minor: number;
  total_price_minor: number;
  booked_at_ms: number;
  status: Booking['status'];
}

const bookingSelect = `
  SELECT e.*, b.id AS booking_id, b.user_id, b.tickets, b.ticket_price_minor,
    b.total_price_minor, b.booked_at_ms, b.status
  FROM bookings AS b JOIN events AS e ON e.id = b.event_id
`;

function bookingView(row: BookingRow): Booking {
  return {
    id: row.booking_id,
    event: { ...eventView(row), deleted: row.deleted_at_ms !== null },
    userId: row.user_id,
    tickets: row.tickets,
    ticketPrice: row.ticket_price_minor / 100,
    totalPrice: row.total_price_minor / 100,
    bookedAt: new Date(row.booked_at_ms).toISOString(),
    status: row.status,
  };
}

function ownedBooking(db: DatabaseSync, id: string, userId: string): BookingRow {
  const row = db.prepare(bookingSelect + ' WHERE b.id = ? AND b.user_id = ?').get(id, userId);
  if (!row) throw new HttpError(404, 'BOOKING_NOT_FOUND', 'This booking could not be found.');
  return row as unknown as BookingRow;
}

function createBooking(db: DatabaseSync, eventId: string, userId: string, input: unknown, now: () => number) {
  const tickets = wholeNumber(record(input).tickets, 1, Number.MAX_SAFE_INTEGER);
  if (tickets === null) return invalid({ tickets: 'Enter a positive whole number within the supported numeric range.' });
  return writeTransaction(db, () => {
    const event = activeEvent(db, eventId);
    const time = now();
    if (event.starts_at_ms <= time) {
      throw new HttpError(409, 'EVENT_STARTED', 'This event has already started.');
    }
    if (event.available_seats < tickets) {
      throw new HttpError(409, 'INSUFFICIENT_SEATS', 'There are not enough seats available.');
    }
    const id = randomUUID();
    db.prepare('UPDATE events SET available_seats = available_seats - ? WHERE id = ?').run(tickets, eventId);
    db.prepare(`
      INSERT INTO bookings (id, user_id, event_id, tickets, ticket_price_minor, total_price_minor, booked_at_ms)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, userId, eventId, tickets, event.price_minor, event.price_minor * tickets, time);
    return bookingView(ownedBooking(db, id, userId));
  });
}

function cancelBooking(db: DatabaseSync, id: string, userId: string, now: () => number) {
  return writeTransaction(db, () => {
    const booking = ownedBooking(db, id, userId);
    if (booking.status === 'cancelled') {
      throw new HttpError(409, 'BOOKING_ALREADY_CANCELLED', 'This booking has already been cancelled.');
    }
    if (booking.starts_at_ms <= now()) {
      throw new HttpError(409, 'EVENT_STARTED', 'Cancellation closes when the event starts.');
    }
    db.prepare("UPDATE bookings SET status = 'cancelled' WHERE id = ?").run(id);
    db.prepare('UPDATE events SET available_seats = available_seats + ? WHERE id = ?').run(booking.tickets, booking.id);
    return bookingView(ownedBooking(db, id, userId));
  });
}

export function bookingRoutes(db: DatabaseSync, now: () => number) {
  const eventBooking = Router();
  eventBooking.post('/:id/book', (request, response) => {
    const booking = createBooking(db, request.params.id, currentUser(response).id, request.body, now);
    response.status(201).json({ booking });
  });

  const history = Router();
  history.get('/:id/ticket', (request, response) => {
    const booking = bookingView(ownedBooking(db, request.params.id, currentUser(response).id));
    if (ticketStatus(booking, now()) !== 'valid') {
      throw new HttpError(409, 'TICKET_INACTIVE', 'This ticket is no longer active.');
    }
    response.json({ ticket: { booking, code: ticketCode(booking.id) } });
  });
  history.post('/verify', requireAdmin, (request, response) => {
    const id = parseCode(record(request.body).code);
    if (!id) return invalid({ code: 'Enter the complete SL1 code printed on the ticket.' });
    const row = db.prepare(bookingSelect + ' WHERE b.id = ?').get(id) as BookingRow | undefined;
    if (!row) throw new HttpError(404, 'TICKET_NOT_FOUND', 'No booking matches this ticket.');
    response.json({ verification: verification(bookingView(row), now()) });
  });
  history.get('/me', (_request, response) => {
    const rows = db.prepare(bookingSelect + ' WHERE b.user_id = ? ORDER BY b.booked_at_ms DESC, b.id')
      .all(currentUser(response).id) as unknown as BookingRow[];
    response.json({ bookings: rows.map(bookingView) });
  });
  history.post('/:id/cancel', (request, response) => {
    const booking = cancelBooking(db, request.params.id, currentUser(response).id, now);
    response.json({ booking });
  });
  return { eventBooking, history };
}
