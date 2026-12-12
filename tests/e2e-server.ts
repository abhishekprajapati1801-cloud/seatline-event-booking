import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createApp } from '../server/app.ts';
import { openDatabase } from '../server/db.ts';
import { seedDemo } from '../server/demo.ts';

export async function startBrowserServer() {
  const staticDir = resolve('dist');
  if (!existsSync(join(staticDir, 'index.html'))) throw new Error('Run npm run build before the browser suite.');
  const folder = mkdtempSync(join(tmpdir(), 'seatline-browser-'));
  const databasePath = join(folder, 'browser.sqlite');
  const db = openDatabase(databasePath);
  try {
    await seedDemo(db);
  } finally {
    db.close();
  }

  const instance = createApp({ databasePath, jwtSecret: randomBytes(48).toString('hex'), staticDir });
  const server = instance.app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected a TCP address');
  return {
    url: 'http://127.0.0.1:' + address.port,
    async close() {
      await new Promise<void>((done, reject) => server.close(error => error ? reject(error) : done()));
      instance.close();
      rmSync(folder, { recursive: true, force: true });
    },
  };
}
