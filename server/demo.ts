import { sampleCatalog } from '../shared/catalog.ts';
import type { DatabaseSync } from 'node:sqlite';
import { createAccount } from './auth.ts';
import { writeTransaction } from './db.ts';
import { createEvent } from './events.ts';
import type { Role } from '../shared/contracts.ts';

export const demoAccounts = {
  attendee: { name: 'Demo Attendee', email: 'demo@seatline.test', password: 'SeatlineDemo123!' },
  admin: { name: 'Demo Organizer', email: 'organizer@seatline.test', password: 'SeatlineDemo123!' },
};

export async function ensureAccount(db: DatabaseSync, input: { name: string; email: string; password: string }, role: Role) {
  const exists = db.prepare('SELECT role FROM users WHERE email = ?').get(input.email.trim().toLowerCase());
  if (!exists) await createAccount(db, input, role);
  else if (exists.role !== role) throw new Error('The requested account already exists with another role.');
}

export async function seedDemo(db: DatabaseSync, now = Date.now()) {
  await ensureAccount(db, demoAccounts.attendee, 'attendee');
  await ensureAccount(db, demoAccounts.admin, 'admin');

  const eventExists = db.prepare('SELECT 1 FROM events WHERE code = ?');
  writeTransaction(db, () => {
    for (const event of sampleCatalog(now)) {
      if (!eventExists.get(event.code)) createEvent(db, event);
    }
  });
}
