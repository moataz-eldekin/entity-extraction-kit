/** Browser-side helper for this app's own routes. Throws a ClientError with a message that is safe to show. */
import type { AppError } from "./types";

export class ClientError extends Error {
  constructor(
    public appError: AppError,
    /** The HTTP status, when the server answered. */
    public status?: number,
  ) {
    super(appError.message);
  }
}

const SAVE_TIMEOUT_MS = 20_000;

/** One request. It gives up after `timeout`, so a slow server never leaves the page waiting for ever. Never sent again on its own. */
export async function api<T>(url: string, init: RequestInit = {}, timeout = SAVE_TIMEOUT_MS): Promise<T> {
  let res: Response;
  let body: Record<string, unknown>;
  try {
    res = await fetch(url, { ...init, signal: AbortSignal.timeout(timeout) });
    body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  } catch (err) {
    const slow = err instanceof DOMException && err.name === "TimeoutError";
    throw new ClientError({ title: slow ? "This takes too long" : "No connection", message: slow ? "The server did not answer in time. Your text is still here. Try again." : "The app server did not answer. Your text is still here. Check the connection and try again." });
  }
  if (!res.ok || body.error) throw new ClientError((body.error as AppError) ?? { title: `Request failed (${res.status})`, message: "The server gave an unexpected answer. Your text is still here. Try again." }, res.status);
  return body as T;
}

export function sendJson<T>(url: string, method: "POST" | "PATCH" | "PUT", body: unknown): Promise<T> {
  return api<T>(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}
export const postJson = <T>(url: string, body: unknown) => sendJson<T>(url, "POST", body);

export function asAppError(err: unknown): AppError {
  if (err instanceof ClientError) return err.appError;
  return { title: "Something went wrong", message: err instanceof Error ? err.message : String(err) };
}
