import { createServer } from 'node:http';

interface AppOptions {
  databasePath: string;
  jwtSecret: string;
  now?: () => number;
}

export function createApp(_options: AppOptions) {
  const app = createServer((_request, response) => {
    response.writeHead(404, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ error: { code: 'NOT_FOUND' } }));
  });
  return {
    app,
    close() {},
  };
}
