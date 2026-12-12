import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import type { TestContext } from 'node:test';
import { createAccount } from '../../server/auth.ts';
import { attendee, fixture } from './support.ts';

export const eventInput = {
  code: 'INDIE-01',
  name: 'The Indie Sessions',
  venue: 'The Foundry',
  category: 'concert',
  dateTime: '2027-02-08T14:00:00.000Z',
  price: 450.25,
  availableSeats: 4,
};

export async function eventFixture(t: TestContext) {
  const server = await fixture(t);
  const admin = { name: 'Event Organizer', email: 'organizer@example.test', password: 'green-tree-house' };
  const db = new DatabaseSync(server.databasePath);
  try {
    await createAccount(db, admin, 'admin');
  } finally {
    db.close();
  }
  const [loggedIn, registered] = await Promise.all([
    server.request('/api/auth/login', { method: 'POST', body: admin }),
    server.request('/api/auth/register', { method: 'POST', body: attendee }),
  ]);
  assert.equal(loggedIn.status, 200);
  assert.equal(registered.status, 201);
  const adminToken: string = loggedIn.body.token;
  const attendeeToken: string = registered.body.token;

  async function createEvent(overrides: Partial<typeof eventInput> = {}) {
    const result = await server.request('/api/events', {
      method: 'POST', token: adminToken, body: { ...eventInput, ...overrides },
    });
    assert.equal(result.status, 201);
    return result.body.event;
  }
  return { ...server, adminToken, attendeeToken, attendeeId: registered.body.user.id as string, createEvent };
}
