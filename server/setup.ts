import { randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { loadConfig } from './config.ts';
import { openDatabase } from './db.ts';
import { ensureAccount, seedDemo } from './demo.ts';

try {
  writeFileSync('.env', 'JWT_SECRET=' + randomBytes(48).toString('hex') + '\n', { flag: 'wx', mode: 0o600 });
} catch (error) {
  if (!(error instanceof Error) || !('code' in error) || error.code !== 'EEXIST') throw error;
}

const { databasePath } = loadConfig();
const db = openDatabase(databasePath);
try {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password, ADMIN_NAME: name } = process.env;
  if (email || password) {
    if (!email || !password) throw new Error('Provide both ADMIN_EMAIL and ADMIN_PASSWORD.');
    await ensureAccount(db, { email, password, name: name ?? 'Event Organizer' }, 'admin');
  }
  if (process.argv.includes('--demo')) {
    await seedDemo(db);
    console.log('Loaded demo events and demo accounts. See the README for the local sign-in details.');
  }
  console.log('Seatline database is ready.');
} finally {
  db.close();
}
