import { parentPort, workerData } from 'node:worker_threads';
import { createApp } from '../../server/app.ts';

const { databasePath, jwtSecret, time } = workerData;
const { app } = createApp({ databasePath, jwtSecret, now: () => time });
const server = app.listen(0, '127.0.0.1', () => {
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected a TCP address');
  parentPort?.postMessage(address.port);
});
