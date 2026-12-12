import type { DatabaseSync } from 'node:sqlite';
import { createAccount } from './auth.ts';
import { writeTransaction } from './db.ts';
import { createEvent } from './events.ts';
import type { Role } from '../shared/contracts.ts';

export const demoAccounts = {
  attendee: { name: 'Demo Attendee', email: 'demo@seatline.test', password: 'SeatlineDemo123!' },
  admin: { name: 'Demo Organizer', email: 'organizer@seatline.test', password: 'SeatlineDemo123!' },
};

const demoEvents = [
  { code: 'NEON-01', name: 'Neon Nights Live', venue: 'The Foundry, Ahmedabad', category: 'concert', offset: 7, time: '19:30', price: 799, availableSeats: 42 },
  { code: 'DESIGN-01', name: 'Design Assembly', venue: 'Riverfront Centre, Ahmedabad', category: 'conference', offset: 14, time: '10:00', price: 1299, availableSeats: 68 },
  { code: 'MONO-01', name: 'The Last Monologue', venue: 'Scrapyard Theatre, Ahmedabad', category: 'theatre', offset: 15, time: '18:00', price: 499, availableSeats: 12 },
  { code: 'FIVE-01', name: 'Five-a-Side Finals', venue: 'Arena 27, Ahmedabad', category: 'sports', offset: 21, time: '17:30', price: 349, availableSeats: 0 },
  { code: 'INDIE-01', name: 'Indie After Hours', venue: 'The Courtyard, Ahmedabad', category: 'concert', offset: 27, time: '20:00', price: 599, availableSeats: 26 },
  { code: 'IDEAS-01', name: 'Ideas in Motion', venue: 'Design Commons, Ahmedabad', category: 'conference', offset: 33, time: '11:00', price: 949, availableSeats: 18 },
];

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
    for (const { offset, time, ...event } of demoEvents) {
      if (eventExists.get(event.code)) continue;
      const calendarDay = new Date(now + 330 * 60_000);
      calendarDay.setUTCDate(calendarDay.getUTCDate() + offset);
      const dateTime = `${calendarDay.toISOString().slice(0, 10)}T${time}:00+05:30`;
      createEvent(db, { ...event, dateTime });
    }
  });
}
