import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import { Router } from 'express';
import type { RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { Role, Session, User } from '../shared/contracts.ts';
import { sqliteCode } from './db.ts';
import { HttpError, invalid, record } from './http.ts';

const deriveKey = promisify(scrypt);
const tokenScope = { issuer: 'seatline', audience: 'seatline-web' };
const dummyHash = '0'.repeat(32) + ':' + '0'.repeat(128);
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Account extends User {
  password_hash: string;
}

interface Credentials {
  name: string;
  email: string;
  password: string;
}

function normalizeEmail(value: unknown) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function registration(value: unknown): Credentials {
  const data = record(value);
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const email = normalizeEmail(data.email);
  const password = typeof data.password === 'string' ? data.password : '';
  const errors: Record<string, string> = {};
  if (name.length < 2 || name.length > 80) errors.name = 'Enter a name with 2 to 80 characters.';
  if (email.length > 254 || !emailPattern.test(email)) errors.email = 'Enter a valid email address.';
  if (password.length < 10 || password.length > 128) errors.password = 'Use 10 to 128 characters.';
  if (Object.keys(errors).length) invalid(errors);
  return { name, email, password };
}

export async function createAccount(db: DatabaseSync, value: unknown, role: Role = 'attendee'): Promise<User> {
  const { name, email, password } = registration(value);
  const id = randomUUID();
  const salt = randomBytes(16).toString('hex');
  const key = await deriveKey(password, salt, 64) as Buffer;
  try {
    db.prepare('INSERT INTO users (id, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)')
      .run(id, name, email, salt + ':' + key.toString('hex'), role);
  } catch (error) {
    if (sqliteCode(error) === 2067) {
      throw new HttpError(409, 'EMAIL_IN_USE', 'An account already uses this email.', {
        email: 'Use another email or sign in.',
      });
    }
    throw error;
  }
  return { id, name, email, role };
}

async function credentialsUser(db: DatabaseSync, value: unknown): Promise<User> {
  const input = record(value);
  const email = normalizeEmail(input.email);
  const password = typeof input.password === 'string' ? input.password : '';
  const rejected = new HttpError(401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.');
  if (password.length > 128 || email.length > 254) throw rejected;

  const account = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as Account | undefined;
  const [salt, expected] = (account?.password_hash ?? dummyHash).split(':');
  const key = await deriveKey(password, salt, 64) as Buffer;
  const matches = timingSafeEqual(key, Buffer.from(expected, 'hex'));
  if (!account || !matches) throw rejected;
  const { id, name, role } = account;
  return { id, name, email, role };
}

export function currentUser(response: Response): User {
  return response.locals.user;
}

export const requireAdmin: RequestHandler = (_request, response, next) => {
  if (currentUser(response).role !== 'admin') {
    throw new HttpError(403, 'ADMIN_REQUIRED', 'This action requires an administrator.');
  }
  next();
};

export function authRoutes(db: DatabaseSync, secret: string, now: () => number) {
  const router = Router();
  const clock = () => Math.floor(now() / 1000);
  function session(user: User): Session {
    return {
      user,
      token: jwt.sign({ iat: clock() }, secret, {
        ...tokenScope,
        algorithm: 'HS256',
        subject: user.id,
        expiresIn: '2h',
      }),
    };
  }

  const authenticate: RequestHandler = (request, response, next) => {
    const token = request.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
    const unauthorized = new HttpError(401, 'AUTH_REQUIRED', 'Sign in to continue.');
    if (!token) throw unauthorized;

    let subject: string | undefined;
    try {
      const claims = jwt.verify(token, secret, { ...tokenScope, algorithms: ['HS256'], clockTimestamp: clock() });
      if (typeof claims !== 'string') subject = claims.sub;
    } catch {
      throw unauthorized;
    }
    const user = subject && db.prepare('SELECT id, name, email, role FROM users WHERE id = ?').get(subject);
    if (!user) throw unauthorized;
    response.locals.user = user;
    next();
  };

  router.post('/register', async (request, response) => {
    const user = await createAccount(db, request.body);
    response.status(201).json(session(user));
  });
  router.post('/login', async (request, response) => {
    response.json(session(await credentialsUser(db, request.body)));
  });
  router.get('/me', authenticate, (_request, response) => {
    response.json({ user: currentUser(response) });
  });
  return { router, authenticate };
}
