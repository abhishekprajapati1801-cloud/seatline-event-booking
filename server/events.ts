import { randomUUID } from 'node:crypto';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { Router } from 'express';
import { requireAdmin } from './auth.ts';
import { sqliteCode, writeTransaction } from './db.ts';
import { HttpError, invalid, record } from './http.ts';
import { dateBoundary, instant, MAX_PRICE, MAX_SEATS, priceMinor, textValue, wholeNumber } from './validation.ts';
import type { Event } from '../shared/contracts.ts';

export interface EventRow {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: string;
  starts_at_ms: number;
  price_minor: number;
  capacity: number;
  available_seats: number;
  deleted_at_ms: number | null;
}

export function eventView(row: EventRow): Event {
  const { id, code, name, venue, category } = row;
  return {
    id, code, name, venue, category,
    dateTime: new Date(row.starts_at_ms).toISOString(),
    price: row.price_minor / 100,
    availableSeats: row.available_seats,
  };
}

function eventData(value: unknown, creating: boolean) {
  const input = record(value);
  const code = textValue(input.code).toUpperCase();
  const name = textValue(input.name);
  const venue = textValue(input.venue);
  const category = textValue(input.category).toLowerCase();
  const date = instant(input.dateTime);
  const price = priceMinor(input.price);
  const seats = wholeNumber(input.availableSeats, 0, MAX_SEATS);
  const errors: Record<string, string> = {};
  if (!/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(code)) errors.code = 'Use 1 to 32 letters, numbers, dashes or underscores.';
  if (!name || name.length > 100) errors.name = 'Enter an event name of up to 100 characters.';
  if (!venue || venue.length > 120) errors.venue = 'Enter a venue of up to 120 characters.';
  if (!category || category.length > 40) errors.category = 'Enter a category of up to 40 characters.';
  if (date === null) errors.dateTime = 'Enter a valid date and time with a timezone.';
  if (price === null) errors.price = 'Enter a price from 0 to ' + MAX_PRICE + ' with at most two decimal places.';
  if ((creating || input.availableSeats !== undefined) && seats === null) {
    errors.availableSeats = 'Enter a whole number from 0 to ' + MAX_SEATS + '.';
  }
  if (Object.keys(errors).length) invalid(errors);
  return { code, name, venue, category, date: date!, price: price!, seats };
}

function withUniqueCode<T>(write: () => T) {
  try {
    return write();
  } catch (error) {
    if (sqliteCode(error) === 2067) {
      throw new HttpError(409, 'EVENT_CODE_IN_USE', 'An event already uses this code.', {
        code: 'Choose a unique event code.',
      });
    }
    throw error;
  }
}

export function findEvent(db: DatabaseSync, id: string) {
  return db.prepare('SELECT * FROM events WHERE id = ?').get(id) as EventRow | undefined;
}

export function activeEvent(db: DatabaseSync, id: string) {
  const event = findEvent(db, id);
  if (!event || event.deleted_at_ms !== null) throw new HttpError(404, 'EVENT_NOT_FOUND', 'This event could not be found.');
  return event;
}

export function createEvent(db: DatabaseSync, input: unknown): Event {
  const details = eventData(input, true);
  return withUniqueCode(() => {
    const row = db.prepare(`
      INSERT INTO events (id, code, name, venue, category, starts_at_ms, price_minor, capacity, available_seats)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING *
    `).get(randomUUID(), details.code, details.name, details.venue, details.category, details.date,
      details.price, details.seats, details.seats) as unknown as EventRow;
    return eventView(row);
  });
}

function updateEvent(db: DatabaseSync, id: string, input: unknown): Event {
  const details = eventData(input, false);
  return withUniqueCode(() => writeTransaction(db, () => {
    const current = activeEvent(db, id);
    const available = details.seats ?? current.available_seats;
    const capacity = current.capacity - current.available_seats + available;
    if (capacity > MAX_SEATS) {
      invalid({ availableSeats: 'Available seats plus already booked seats exceed the event capacity limit.' });
    }
    const row = db.prepare(`
      UPDATE events SET code = ?, name = ?, venue = ?, category = ?, starts_at_ms = ?, price_minor = ?,
        capacity = ?, available_seats = ? WHERE id = ? RETURNING *
    `).get(details.code, details.name, details.venue, details.category, details.date,
      details.price, capacity, available, id) as unknown as EventRow;
    return eventView(row);
  }));
}

function deleteEvent(db: DatabaseSync, id: string, now: number) {
  const result = db.prepare('UPDATE events SET deleted_at_ms = ? WHERE id = ? AND deleted_at_ms IS NULL').run(now, id);
  if (result.changes === 0) throw new HttpError(404, 'EVENT_NOT_FOUND', 'This event could not be found.');
}

function listEvents(db: DatabaseSync, now: number | null) {
  const upcoming = now === null ? '' : 'AND starts_at_ms > ?';
  const args = now === null ? [] : [now];
  const rows = db.prepare(`SELECT * FROM events WHERE deleted_at_ms IS NULL ${upcoming} ORDER BY starts_at_ms, id`)
    .all(...args) as unknown as EventRow[];
  return rows.map(eventView);
}

function searchEvents(db: DatabaseSync, now: number, query: Record<string, unknown>) {
  const conditions = ['deleted_at_ms IS NULL', 'starts_at_ms > ?'];
  const args: SQLInputValue[] = [now];
  const errors: Record<string, string> = {};
  const read = (key: string) => {
    const value = query[key];
    if (value === undefined) return '';
    if (typeof value !== 'string' || value.length > 120) {
      errors[key] = 'Use one filter value of up to 120 characters.';
      return '';
    }
    return value.trim();
  };
  const add = (condition: string, ...values: SQLInputValue[]) => {
    conditions.push(condition);
    args.push(...values);
  };

  const q = read('q').toLowerCase();
  if (q) add('(instr(fold_text(name), ?) > 0 OR instr(fold_text(venue), ?) > 0)', q, q);
  for (const key of ['name', 'venue'] as const) {
    const value = read(key).toLowerCase();
    if (value) add(`instr(fold_text(${key}), ?) > 0`, value);
  }
  const category = read('category').toLowerCase();
  if (category) add('category = ?', category);

  const from = read('from');
  const to = read('to');
  const start = from ? dateBoundary(from) : null;
  const end = to ? dateBoundary(to, true) : null;
  if (from && start === null) errors.from = 'Enter a valid start date.';
  if (to && end === null) errors.to = 'Enter a valid end date.';
  if (start !== null) add('starts_at_ms >= ?', start);
  if (end !== null) add('starts_at_ms <= ?', end);
  if (start !== null && end !== null && start > end) errors.to = 'Choose an end date on or after the start date.';

  const min = read('minPrice');
  const max = read('maxPrice');
  const minimum = min && /^\d+(\.\d{1,2})?$/.test(min) ? priceMinor(Number(min)) : null;
  const maximum = max && /^\d+(\.\d{1,2})?$/.test(max) ? priceMinor(Number(max)) : null;
  if (min && minimum === null) errors.minPrice = 'Enter a valid minimum price.';
  if (max && maximum === null) errors.maxPrice = 'Enter a valid maximum price.';
  if (minimum !== null) add('price_minor >= ?', minimum);
  if (maximum !== null) add('price_minor <= ?', maximum);
  if (minimum !== null && maximum !== null && minimum > maximum) errors.maxPrice = 'Enter a maximum at least as high as the minimum.';
  if (Object.keys(errors).length) invalid(errors);

  const rows = db.prepare(`SELECT * FROM events WHERE ${conditions.join(' AND ')} ORDER BY starts_at_ms, id`)
    .all(...args) as unknown as EventRow[];
  return rows.map(eventView);
}

export function eventRoutes(db: DatabaseSync, now: () => number) {
  const router = Router();
  router.get('/', (_request, response) => {
    response.json({ events: listEvents(db, now()) });
  });
  router.get('/search', (request, response) => {
    response.json({ events: searchEvents(db, now(), request.query) });
  });
  router.get('/manage', requireAdmin, (_request, response) => {
    response.json({ events: listEvents(db, null) });
  });
  router.post('/', requireAdmin, (request, response) => {
    response.status(201).json({ event: createEvent(db, request.body) });
  });
  router.put('/:id', requireAdmin, (request, response) => {
    response.json({ event: updateEvent(db, request.params.id, request.body) });
  });
  router.delete('/:id', requireAdmin, (request, response) => {
    deleteEvent(db, request.params.id, now());
    response.status(204).end();
  });
  return router;
}
