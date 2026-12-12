import express from 'express';
import { authRoutes } from './auth.ts';
import { bookingRoutes } from './bookings.ts';
import { openDatabase } from './db.ts';
import { eventRoutes } from './events.ts';
import { handleError, HttpError } from './http.ts';

interface AppOptions {
  databasePath: string;
  jwtSecret: string;
  now?: () => number;
  staticDir?: string;
}

export function createApp({ databasePath, jwtSecret, now = Date.now, staticDir }: AppOptions) {
  if (Buffer.byteLength(jwtSecret) < 32) throw new Error('JWT_SECRET must contain at least 32 bytes.');
  const db = openDatabase(databasePath);
  const app = express();
  const { router: auth, authenticate } = authRoutes(db, jwtSecret, now);
  const { eventBooking, history } = bookingRoutes(db, now);
  app.disable('x-powered-by');
  app.use((_request, response, next) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'same-origin');
    next();
  });
  app.use('/api', (_request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use('/api', express.json({ limit: '16kb' }));
  app.get('/api/health', (_request, response) => response.json({ status: 'ok' }));
  app.use('/api/auth', auth);
  app.use('/api/events', authenticate, eventRoutes(db, now), eventBooking);
  app.use('/api/bookings', authenticate, history);
  app.use('/api', () => {
    throw new HttpError(404, 'NOT_FOUND', 'This endpoint does not exist.');
  });
  if (staticDir) app.use(express.static(staticDir));
  app.use(handleError);
  return {
    app,
    close: () => db.close(),
  };
}
