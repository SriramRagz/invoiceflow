import { AxiosError } from 'axios';

/** True when a request failed with HTTP 404. */
export function isNotFoundError(err: unknown): boolean {
  return err instanceof AxiosError && err.response?.status === 404;
}

/** Parse a `:id` route param into a positive integer, or undefined. */
export function parseClientId(raw: string | undefined): number | undefined {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}
