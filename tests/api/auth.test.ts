import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { attendee, fixture } from './support.ts';

test('registers an attendee, normalizes their email, and issues a bearer token', async t => {
  const { request } = await fixture(t);
  const result = await request('/api/auth/register', {
    method: 'POST',
    body: { ...attendee, name: '  Ananya Patel  ', email: ' Ananya@EXAMPLE.TEST ', role: 'admin' },
  });
  assert.equal(result.status, 201);
  assert.deepEqual(result.body.user, {
    id: result.body.user.id,
    name: 'Ananya Patel',
    email: 'ananya@example.test',
    role: 'attendee',
  });
  assert.match(result.body.user.id, /^[a-f0-9-]{36}$/);
  assert.equal(result.body.token.split('.').length, 3);
  const authenticated = await request('/api/auth/me', { token: result.body.token });
  assert.deepEqual(authenticated, { status: 200, body: { user: result.body.user } });
});

test('persists an account across a server restart and stores a salted password hash', async t => {
  const server = await fixture(t);
  const result = await server.request('/api/auth/register', { method: 'POST', body: attendee });
  assert.equal(result.status, 201);
  const db = new DatabaseSync(server.databasePath, { readOnly: true });
  try {
    const row = db.prepare('SELECT password_hash FROM users WHERE email = ?').get(attendee.email);
    assert.match(String(row?.password_hash), /^[a-f0-9]{32}:[a-f0-9]{128}$/);
  } finally {
    db.close();
  }
  await server.stop();
  const reopened = await server.open();
  const loggedIn = await reopened.request('/api/auth/login', { method: 'POST', body: {
    email: 'ANANYA@example.test',
    password: attendee.password,
  } });
  assert.equal(loggedIn.status, 200);
  assert.deepEqual(loggedIn.body.user, result.body.user);
});

test('rejects duplicate registrations, including concurrent attempts', async t => {
  const { request } = await fixture(t);
  const results = await Promise.all([
    request('/api/auth/register', { method: 'POST', body: attendee }),
    request('/api/auth/register', { method: 'POST', body: { ...attendee, email: 'ANANYA@example.test' } }),
  ]);
  assert.deepEqual(results.map(result => result.status).sort(), [201, 409]);
  assert.equal(results.find(result => result.status === 409)?.body.error.code, 'EMAIL_IN_USE');
});

test('rejects invalid registration data with field-level errors', async t => {
  const { request } = await fixture(t);
  const result = await request('/api/auth/register', {
    method: 'POST',
    body: { name: ' ', email: 'bad-address', password: 'short' },
  });
  assert.equal(result.status, 422);
  assert.deepEqual(Object.keys(result.body.error.fields).sort(), ['email', 'name', 'password']);
});

test('returns the same login error for an unknown account and a wrong password', async t => {
  const { request } = await fixture(t);
  await request('/api/auth/register', { method: 'POST', body: attendee });
  const wrong = await request('/api/auth/login', {
    method: 'POST', body: { email: attendee.email, password: 'wrong-password' },
  });
  const unknown = await request('/api/auth/login', {
    method: 'POST', body: { email: 'someone@example.test', password: 'wrong-password' },
  });
  assert.equal(wrong.status, 401);
  assert.deepEqual(unknown, wrong);
  assert.equal(wrong.body.error.code, 'INVALID_CREDENTIALS');
});

test('rejects a missing, invalid, or expired bearer token', async t => {
  const { request, setTime } = await fixture(t);
  const registered = await request('/api/auth/register', { method: 'POST', body: attendee });
  assert.equal((await request('/api/auth/me')).status, 401);
  assert.equal((await request('/api/auth/me', { token: 'not-a-token' })).status, 401);
  setTime(Date.parse('2027-02-02T10:00:00Z'));
  assert.equal((await request('/api/auth/me', { token: registered.body.token })).status, 401);
});
