import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestContext } from 'node:test';
import { createApp } from '../../server/app.ts';

const jwtSecret = 'test-only-secret-of-at-least-32-characters';
export const startingTime = Date.parse('2027-02-01T10:00:00Z');
export const attendee = {
  name: 'Ananya Patel',
  email: 'ananya@example.test',
  password: 'seven-river-stones',
};

export async function fixture(t: TestContext) {
  const folder = mkdtempSync(join(tmpdir(), 'seatline-api-'));
  const databasePath = join(folder, 'test.sqlite');
  let time = startingTime;

  async function openServer() {
    const instance = createApp({ databasePath, jwtSecret, now: () => time });
    const server = instance.app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP address');
    const base = 'http://127.0.0.1:' + address.port;
    let closed = false;

    async function stop() {
      if (closed) return;
      closed = true;
      await new Promise<void>((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
      });
      instance.close();
    }

    return {
      stop,
      async request(path: string, options: { method?: string; body?: unknown; token?: string } = {}) {
        const headers: Record<string, string> = {};
        if (options.body !== undefined) headers['Content-Type'] = 'application/json';
        if (options.token) headers.Authorization = 'Bearer ' + options.token;
        const response = await fetch(base + path, {
          method: options.method,
          headers,
          body: options.body === undefined ? undefined : JSON.stringify(options.body),
        });
        const raw = await response.text();
        const body = raw && response.headers.get('content-type')?.includes('application/json')
          ? JSON.parse(raw)
          : raw;
        return { status: response.status, body };
      },
    };
  }

  const servers: Awaited<ReturnType<typeof openServer>>[] = [];
  async function open() {
    const server = await openServer();
    servers.push(server);
    return server;
  }
  t.after(async () => {
    await Promise.all(servers.map(server => server.stop()));
    rmSync(folder, { recursive: true, force: true });
  });
  const server = await open();
  return { ...server, open, databasePath, setTime: (value: number) => { time = value; } };
}
