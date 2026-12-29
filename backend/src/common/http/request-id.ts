import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';

const SAFE_REQUEST_ID = /^[A-Za-z0-9_-]{8,64}$/;

/** Accepts a caller's correlation ID only if it is safe to write into logs and headers. */
export function resolveRequestId(header: string | string[] | undefined): string {
  return typeof header === 'string' && SAFE_REQUEST_ID.test(header)
    ? header
    : `req_${randomUUID()}`;
}

/** Runs before the body is parsed, so that rejected bodies can be traced too. The logger reuses the ID. */
export function assignRequestId(request: Request, response: Response, next: NextFunction): void {
  request.id = resolveRequestId(request.headers[REQUEST_ID_HEADER]);
  response.setHeader(REQUEST_ID_HEADER, request.id);
  next();
}

/** The declared type of the ID is wider than a string. */
export function requestIdOf(request: { id: unknown }): string {
  return typeof request.id === 'string' ? request.id : 'unknown';
}
