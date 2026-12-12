import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

export function loadConfig() {
  if (existsSync('.env')) process.loadEnvFile();
  const port = Number(process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error('PORT must be between 1 and 65535.');

  const jwtSecret = process.env.JWT_SECRET ?? '';
  if (Buffer.byteLength(jwtSecret) < 32) {
    throw new Error('Set JWT_SECRET to at least 32 random bytes, or run npm run setup to create a local .env.');
  }
  return {
    port,
    host: process.env.HOST ?? '127.0.0.1',
    databasePath: resolve(process.env.DATABASE_PATH ?? './data/seatline.sqlite'),
    jwtSecret,
  };
}
