import type { ErrorRequestHandler } from 'express';
import { sqliteCode } from './db.ts';

export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string>;

  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export function invalid(fields: Record<string, string>): never {
  throw new HttpError(422, 'VALIDATION_ERROR', 'Check the highlighted fields.', fields);
}

export function record(value: unknown): Record<string, unknown> {
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export const handleError: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  let result = error;
  if (!(result instanceof HttpError)) {
    const code = sqliteCode(error);
    if (code !== undefined && [5, 6].includes(code & 0xff)) {
      result = new HttpError(503, 'DATABASE_BUSY', 'Seat availability is being updated. Try again.');
    } else if (error?.type === 'entity.parse.failed') {
      result = new HttpError(400, 'INVALID_JSON', 'Send a valid JSON request.');
    } else if (error?.type === 'entity.too.large') {
      result = new HttpError(413, 'REQUEST_TOO_LARGE', 'The request is too large.');
    } else {
      console.error('Unexpected request error:', error);
      result = new HttpError(500, 'INTERNAL_ERROR', 'Something went wrong. Try again.');
    }
  }

  const { code, message, fields, status } = result as HttpError;
  response.status(status).json({ error: { code, message, fields } });
};
