import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import type { TestContext } from 'node:test';
import { eventFixture, eventInput } from './events-support.ts';
import { attendee, startingTime } from './support.ts';

async function bookingFixture(t: TestContext, overrides: Partial<typeof eventInput> = {}) {
  const context = await eventFixture(t);
  const event = await context.createEvent(overrides);
  const eventPath = '/api/events/' + event.id;

  const book = (tickets: unknown, token = context.attendeeToken) =>
    context.request(eventPath + '/book', { method: 'POST', token, body: { tickets } });
  const cancel = (id: string, token = context.attendeeToken) =>
    context.request('/api/bookings/' + id + '/cancel', { method: 'POST', token });
  const bookings = (token = context.attendeeToken) => context.request('/api/bookings/me', { token });
  async function availableSeats() {
    const list = await context.request('/api/events/manage', { token: context.adminToken });
    return list.body.events.find((row: { id: string }) => row.id === event.id).availableSeats;
  }
  return { ...context, event, eventPath, book, cancel, bookings, availableSeats };
}

test('requires authentication for all booking and seat mutation endpoints', async t => {
  const { request } = await eventFixture(t);
  for (const [method, path] of [
    ['POST', '/api/events/id/book'], ['POST', '/api/events/id/add-seats'],
    ['GET', '/api/bookings/me'], ['POST', '/api/bookings/id/cancel'],
  ]) {
    assert.equal((await request(path, { method })).status, 401, path);
  }
});

test('decrements seats and preserves a confirmed booking and its price after an edit and restart', async t => {
  const { request, book, availableSeats, event, eventPath, adminToken, attendeeId, attendeeToken, stop, open } =
    await bookingFixture(t, { price: 0.29 });
  const result = await book(3);
  assert.equal(result.status, 201);
  const booking = result.body.booking;
  assert.deepEqual(booking, {
    id: booking.id,
    event: { ...event, deleted: false, availableSeats: 1 },
    userId: attendeeId,
    tickets: 3,
    ticketPrice: 0.29,
    totalPrice: 0.87,
    bookedAt: new Date(startingTime).toISOString(),
    status: 'confirmed',
  });
  assert.equal(await availableSeats(), 1);
  const { availableSeats: _unused, ...details } = eventInput;
  assert.equal((await request(eventPath, { method: 'PUT', token: adminToken, body: { ...details, price: 799 } })).status, 200);
  await stop();
  const reopened = await open();
  const stored = await reopened.request('/api/bookings/me', { token: attendeeToken });
  assert.equal(stored.status, 200);
  assert.deepEqual(stored.body.bookings, [{ ...booking, event: { ...booking.event, price: 799 } }]);
});

test('rejects non-integer, zero, negative, string, and missing counts without writing', async t => {
  const { book, bookings, availableSeats } = await bookingFixture(t);
  for (const count of [undefined, 0, -1, 1.5, '2', null, {}, Number.MAX_SAFE_INTEGER + 1]) {
    const result = await book(count);
    assert.equal(result.status, 422, String(count));
    assert.ok(result.body.error.fields.tickets);
  }
  assert.equal(await availableSeats(), 4);
  assert.deepEqual((await bookings()).body.bookings, []);
});

test('rejects over-capacity requests and allows a valid request for the last seats', async t => {
  const { book, availableSeats, bookings } = await bookingFixture(t);
  const rejected = await book(5);
  assert.equal(rejected.status, 409);
  assert.equal(rejected.body.error.code, 'INSUFFICIENT_SEATS');
  assert.equal((await book(1_000_001)).body.error.code, 'INSUFFICIENT_SEATS');
  assert.equal(await availableSeats(), 4);
  assert.equal((await book(4)).status, 201);
  assert.equal((await book(1)).status, 409);
  assert.equal(await availableSeats(), 0);
  assert.equal((await bookings()).body.bookings.length, 1);
});

test('rejects booking at and after the start time', async t => {
  const dateTime = new Date(startingTime).toISOString();
  const { book, availableSeats, setTime } = await bookingFixture(t, { dateTime });
  const result = await book(1);
  assert.equal(result.status, 409);
  assert.equal(result.body.error.code, 'EVENT_STARTED');
  setTime(startingTime + 60_000);
  assert.equal((await book(1)).status, 409);
  assert.equal(await availableSeats(), 4);
});

test('lists the current user’s bookings and rejects cancellation by all other accounts', async t => {
  const { request, book, bookings, cancel, availableSeats, adminToken } = await bookingFixture(t);
  const other = await request('/api/auth/register', {
    method: 'POST', body: { ...attendee, email: 'other@example.test' },
  });
  const token = other.body.token;
  const result = await book(2);
  assert.equal(result.status, 201);
  const { id } = result.body.booking;
  assert.deepEqual((await bookings(token)).body.bookings, []);
  assert.equal((await cancel(id, token)).status, 404);
  assert.equal((await cancel(id, adminToken)).status, 404);
  assert.equal((await cancel('unknown-booking')).status, 404);
  assert.equal(await availableSeats(), 2);
});

test('marks a booking cancelled and restores seats exactly once', async t => {
  const { book, cancel, bookings, availableSeats } = await bookingFixture(t);
  const placed = await book(2);
  assert.equal(placed.status, 201);
  const { id } = placed.body.booking;
  assert.equal(await availableSeats(), 2);
  const result = await cancel(id);
  assert.equal(result.status, 200);
  assert.equal(result.body.booking.status, 'cancelled');
  assert.equal(result.body.booking.event.availableSeats, 4);
  const repeat = await cancel(id);
  assert.equal(repeat.status, 409);
  assert.equal(repeat.body.error.code, 'BOOKING_ALREADY_CANCELLED');
  assert.equal(await availableSeats(), 4);
  assert.deepEqual((await bookings()).body.bookings, [result.body.booking]);
});

test('rejects cancellation once the event starts and leaves the booking confirmed', async t => {
  const start = startingTime + 60_000;
  const { book, cancel, bookings, availableSeats, setTime } =
    await bookingFixture(t, { dateTime: new Date(start).toISOString() });
  const placed = await book(2);
  assert.equal(placed.status, 201);
  setTime(start);
  const result = await cancel(placed.body.booking.id);
  assert.equal(result.status, 409);
  assert.equal(result.body.error.code, 'EVENT_STARTED');
  assert.equal(await availableSeats(), 2);
  assert.equal((await bookings()).body.bookings[0].status, 'confirmed');
});

test('sells the last seat only once with two independent server threads', async t => {
  const { book, workerRequest, eventPath, attendeeToken, availableSeats, bookings } =
    await bookingFixture(t, { availableSeats: 1 });
  const competing = await workerRequest();
  const outcomes = await Promise.all([
    book(1),
    competing(eventPath + '/book', { method: 'POST', token: attendeeToken, body: { tickets: 1 } }),
  ]);
  assert.deepEqual(outcomes.map(result => result.status).sort(), [201, 409]);
  assert.equal(await availableSeats(), 0);
  assert.equal((await bookings()).body.bookings.length, 1);
});

test('restores seats once when two independent server threads cancel the same booking', async t => {
  const { book, cancel, attendeeToken, workerRequest, availableSeats } = await bookingFixture(t);
  const placed = await book(2);
  assert.equal(placed.status, 201);
  const { id } = placed.body.booking;
  const competing = await workerRequest();
  const outcomes = await Promise.all([
    cancel(id), competing('/api/bookings/' + id + '/cancel', { method: 'POST', token: attendeeToken }),
  ]);
  assert.deepEqual(outcomes.map(result => result.status).sort(), [200, 409]);
  assert.equal(await availableSeats(), 4);
});

function addFailureTrigger(databasePath: string, sql: string) {
  const db = new DatabaseSync(databasePath);
  try {
    db.exec(sql);
  } finally {
    db.close();
  }
}

test('rolls back the seat decrement if the booking insert fails', async t => {
  const { book, bookings, availableSeats, databasePath } = await bookingFixture(t);
  assert.equal((await bookings()).status, 200);
  addFailureTrigger(databasePath, `
    CREATE TRIGGER fail_booking BEFORE INSERT ON bookings
    BEGIN SELECT RAISE(ABORT, 'test: booking write failed'); END;
  `);
  assert.equal((await book(1)).status, 500);
  assert.equal(await availableSeats(), 4);
  assert.deepEqual((await bookings()).body.bookings, []);
});

test('rolls back the cancelled status if the seat restoration fails', async t => {
  const { book, cancel, bookings, databasePath, availableSeats } = await bookingFixture(t);
  const placed = await book(2);
  assert.equal(placed.status, 201);
  addFailureTrigger(databasePath, `
    CREATE TRIGGER fail_restore BEFORE UPDATE OF available_seats ON events
    BEGIN SELECT RAISE(ABORT, 'test: inventory update failed'); END;
  `);
  assert.equal((await cancel(placed.body.booking.id)).status, 500);
  assert.equal(await availableSeats(), 2);
  assert.equal((await bookings()).body.bookings[0].status, 'confirmed');
});

test('supports administrator seat additions and rejects bad counts and capacity overflow', async t => {
  const { request, eventPath, adminToken, attendeeToken, availableSeats } = await bookingFixture(t);
  const add = (seats: unknown, token = adminToken) => request(eventPath + '/add-seats', {
    method: 'POST', token, body: { seats },
  });
  assert.equal((await add(4, attendeeToken)).status, 403);
  for (const invalidSeats of [0, -1, '4', 1.5, undefined]) assert.equal((await add(invalidSeats)).status, 422);
  assert.equal((await add(1_000_000)).status, 409);
  assert.equal(await availableSeats(), 4);
  const updated = await add(5);
  assert.equal(updated.status, 200);
  assert.equal(updated.body.event.availableSeats, 9);
  assert.equal(await availableSeats(), 9);
});

test('retains bookings for deleted events and allows their owner to cancel before start', async t => {
  const { request, eventPath, adminToken, book, bookings, cancel } = await bookingFixture(t);
  const placed = await book(2);
  assert.equal(placed.status, 201);
  assert.equal((await request(eventPath, { method: 'DELETE', token: adminToken })).status, 204);
  assert.equal((await book(1)).status, 404);
  const history = await bookings();
  assert.equal(history.body.bookings[0].event.deleted, true);
  const result = await cancel(placed.body.booking.id);
  assert.equal(result.status, 200);
  assert.equal(result.body.booking.status, 'cancelled');
  assert.equal(result.body.booking.event.availableSeats, 4);
});
