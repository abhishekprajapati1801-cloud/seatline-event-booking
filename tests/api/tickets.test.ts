import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventFixture } from './events-support.ts';
import { startingTime } from './support.ts';

async function reserved(t: import('node:test').TestContext) {
  const scenario = await eventFixture(t);
  const { request, adminToken, attendeeToken, createEvent } = scenario;
  const event = await createEvent({ dateTime: new Date(startingTime + 3_600_000).toISOString() });
  const result = await request('/api/events/' + event.id + '/book', {
    method: 'POST', token: attendeeToken, body: { tickets: 2 },
  });
  const booking = result.body.booking;
  const code = 'SL1:' + booking.id;
  const pass = (token?: string) => request('/api/bookings/' + booking.id + '/ticket', { token });
  const verify = (token = adminToken, value = code) => request('/api/bookings/verify', {
    method: 'POST', token, body: { code: value },
  });
  return { ...scenario, event, booking, code, pass, verify };
}

test('only the booking owner receives a pass and the original purchase total', async t => {
  const { pass, attendeeToken, adminToken, booking, code } = await reserved(t);
  assert.equal((await pass()).status, 401);
  assert.equal((await pass(adminToken)).status, 404);
  const result = await pass(attendeeToken);
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { ticket: { booking, code } });
  assert.equal(result.body.ticket.booking.totalPrice, 900.5);
});

test('organizer verification returns only event, quantity and validity', async t => {
  const { verify, attendeeToken, adminToken, event } = await reserved(t);
  assert.equal((await verify(attendeeToken)).status, 403);
  assert.equal((await verify(adminToken, 'made-up')).status, 422);
  assert.equal((await verify(adminToken, 'SL1:97c712d3-99a3-4b94-aa89-07117cd40d11')).status, 404);
  const result = await verify();
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { verification: {
    eventName: event.name, eventCode: event.code, tickets: 2, status: 'valid',
  } });
});

test('a previously downloaded ticket fails verification after cancellation', async t => {
  const { verify, request, booking, pass, attendeeToken } = await reserved(t);
  await request('/api/bookings/' + booking.id + '/cancel', { method: 'POST', token: attendeeToken });
  assert.equal((await pass(attendeeToken)).status, 409);
  assert.equal((await verify()).body.verification.status, 'cancelled');
});

test('tickets expire at the start instant', async t => {
  const { verify, pass, attendeeToken, setTime, event } = await reserved(t);
  setTime(Date.parse(event.dateTime));
  assert.equal((await pass(attendeeToken)).status, 409);
  assert.equal((await verify()).body.verification.status, 'expired');
});

test('removing an event invalidates its tickets', async t => {
  const { verify, request, event, adminToken, pass, attendeeToken } = await reserved(t);
  await request('/api/events/' + event.id, { method: 'DELETE', token: adminToken });
  assert.equal((await pass(attendeeToken)).status, 409);
  assert.equal((await verify()).body.verification.status, 'removed');
});
