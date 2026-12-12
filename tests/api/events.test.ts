import assert from 'node:assert/strict';
import test from 'node:test';
import { eventInput, eventFixture } from './events-support.ts';
import { fixture } from './support.ts';

test('requires a bearer token on the event listing, search, and mutation endpoints', async t => {
  const { request } = await fixture(t);
  for (const [method, endpoint] of [
    ['GET', ''], ['GET', '/search'], ['GET', '/manage'], ['POST', ''], ['PUT', '/test'], ['DELETE', '/test'],
  ]) {
    const result = await request('/api/events' + endpoint, { method });
    assert.equal(result.status, 401, method + ' ' + endpoint);
  }
});

test('permits event administration only for an administrator', async t => {
  const { request, attendeeToken } = await eventFixture(t);
  for (const [method, endpoint] of [['POST', ''], ['GET', '/manage'], ['PUT', '/test'], ['DELETE', '/test']]) {
    const result = await request('/api/events' + endpoint, { method, token: attendeeToken });
    assert.equal(result.status, 403, method + ' ' + endpoint);
  }
});

test('lists upcoming events in start order, including sold-out events, and excludes events at their start', async t => {
  const { request, createEvent, attendeeToken, adminToken } = await eventFixture(t);
  const later = await createEvent({ code: 'LATER-001' });
  const sooner = await createEvent({
    code: '  sooner-02  ', dateTime: '2027-02-02T09:00:00+05:30', availableSeats: 0,
  });
  const started = await createEvent({ code: 'STARTED', dateTime: '2027-02-01T10:00:00.000Z' });
  const result = await request('/api/events', { token: attendeeToken });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.events.map((item: { id: string }) => item.id), [sooner.id, later.id]);
  assert.deepEqual(result.body.events[0], {
    id: sooner.id, code: 'SOONER-02', name: eventInput.name, venue: eventInput.venue,
    category: 'concert', dateTime: '2027-02-02T03:30:00.000Z', price: 450.25, availableSeats: 0,
  });
  const managed = await request('/api/events/manage', { token: adminToken });
  assert.deepEqual(managed.body.events.map((item: { id: string }) => item.id), [started.id, sooner.id, later.id]);
});

test('rejects duplicate event codes on create and update without writing partial changes', async t => {
  const { request, createEvent, adminToken } = await eventFixture(t);
  const first = await createEvent();
  const second = await createEvent({ code: 'JAZZ-02' });
  const duplicate = await request('/api/events', {
    method: 'POST', token: adminToken, body: { ...eventInput, code: '  indie-01  ' },
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.body.error.code, 'EVENT_CODE_IN_USE');
  const update = await request('/api/events/' + second.id, {
    method: 'PUT', token: adminToken, body: { ...eventInput, code: first.code, name: 'Never Written' },
  });
  assert.equal(update.status, 409);
  assert.equal(update.body.error.code, 'EVENT_CODE_IN_USE');
  const result = await request('/api/events/search?name=Never%20Written', { token: adminToken });
  assert.deepEqual(result.body.events, []);
});

test('combines case-insensitive text, category, IST day boundaries, and inclusive price filters', async t => {
  const { request, createEvent, attendeeToken } = await eventFixture(t);
  const matching = await createEvent({
    dateTime: '2027-02-07T23:59:59.500+05:30',
  });
  await createEvent({ code: 'EXPENSIVE', price: 450.26, dateTime: matching.dateTime });
  await createEvent({ code: 'OTHER-VENUE', venue: 'Riverside Arena', dateTime: matching.dateTime });
  await createEvent({ code: 'OTHER-CATEGORY', category: 'theatre', dateTime: matching.dateTime });
  await createEvent({ code: 'OTHER-DATE', dateTime: '2027-02-08T00:00:00+05:30' });
  await createEvent({ code: 'OTHER-NAME', name: 'Jazz on the Lawn', dateTime: matching.dateTime });
  const filters = 'name=INDIE&venue=foundry&category=Concert&from=2027-02-07&to=2027-02-07&minPrice=450.25&maxPrice=450.25';
  const result = await request('/api/events/search?' + filters, { token: attendeeToken });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.events, [matching]);
});

test('matches general search against the name or venue and retains punctuation literally', async t => {
  const { request, createEvent, attendeeToken } = await eventFixture(t);
  const first = await createEvent({ name: '100% Live' });
  const second = await createEvent({ code: 'LOFT-02', name: 'Jazz Night', venue: 'Live Loft' });
  const match = await request('/api/events/search?q=live', { token: attendeeToken });
  assert.deepEqual(match.body.events.map((item: { id: string }) => item.id).sort(), [first.id, second.id].sort());
  const literal = await request('/api/events/search?q=100%25', { token: attendeeToken });
  assert.deepEqual(literal.body.events, [first]);
});

test('rejects invalid filters and malformed event payloads with actionable errors', async t => {
  const { request, adminToken } = await eventFixture(t);
  for (const query of [
    'from=2027-02-30', 'from=2027-03-01&to=2027-02-28', 'minPrice=9&maxPrice=8',
    'minPrice=-1', 'maxPrice=123.456', 'venue=a&venue=b',
  ]) {
    const result = await request('/api/events/search?' + query, { token: adminToken });
    assert.equal(result.status, 422, query);
    assert.equal(result.body.error.code, 'VALIDATION_ERROR');
  }
  const bad = await request('/api/events', {
    method: 'POST', token: adminToken,
    body: { ...eventInput, name: '', code: 'bad code', price: 25.001, dateTime: '2027-02-30T10:00:00+05:30', availableSeats: -1 },
  });
  assert.equal(bad.status, 422);
  assert.deepEqual(Object.keys(bad.body.error.fields).sort(), ['availableSeats', 'code', 'dateTime', 'name', 'price']);
});

test('allows an administrator to update event details without overwriting stock if seats are omitted', async t => {
  const { request, createEvent, adminToken } = await eventFixture(t);
  const original = await createEvent({ availableSeats: 7 });
  const { availableSeats: _available, ...details } = eventInput;
  const result = await request('/api/events/' + original.id, {
    method: 'PUT', token: adminToken, body: { ...details, code: 'INDIE-EDIT', name: 'Indie Sessions II', price: 600 },
  });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body.event, { ...original, code: 'INDIE-EDIT', name: 'Indie Sessions II', price: 600 });
});

test('deletes an event from listings while keeping its code reserved', async t => {
  const { request, createEvent, adminToken } = await eventFixture(t);
  const event = await createEvent();
  const path = '/api/events/' + event.id;
  const deleted = await request(path, { method: 'DELETE', token: adminToken });
  assert.equal(deleted.status, 204);
  assert.deepEqual((await request('/api/events', { token: adminToken })).body.events, []);
  assert.deepEqual((await request('/api/events/manage', { token: adminToken })).body.events, []);
  assert.equal((await request(path, { method: 'DELETE', token: adminToken })).status, 404);
  assert.equal((await request(path, { method: 'PUT', token: adminToken, body: eventInput })).status, 404);
  const again = await request('/api/events', { method: 'POST', token: adminToken, body: eventInput });
  assert.equal(again.status, 409);
});
