import { resolve } from 'node:path';
import { createApp } from './app.ts';
import { loadConfig } from './config.ts';

const { host, port, ...options } = loadConfig();
const instance = createApp({ ...options, staticDir: resolve('dist') });
const server = instance.app.listen(port, host, () => {
  console.log(`Seatline API listening at http://${host}:${port}`);
});
server.once('error', error => {
  console.error(error.message);
  instance.close();
  process.exitCode = 1;
});

function shutdown() {
  server.close(() => instance.close());
}

process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
