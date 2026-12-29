/**
 * HTTP client for the hgraph OMS API.
 *
 * In development the Vite proxy forwards /api to the FastAPI backend.
 * In production, set VITE_API_BASE_URL to the backend origin.
 */

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "";

// Auth headers injected by AuthContext on sign-in/out
let _userId = "";
let _token = "";
let _renewAt = 0;
let _renew: (() => Promise<void>) | null = null;
let _onUnauthorized: (() => void) | null = null;

/** Called by AuthContext when auth state changes. */
export function setAuthHeaders(userId: string, token: string) {
  _userId = userId;
  _token = token;
}

/**
 * Called by AuthContext: get a new token with `renew` before using the current one after `renewAt`
 * (epoch milliseconds). `null` if it cannot be renewed.
 */
export function setTokenRenewal(renew: (() => Promise<void>) | null, renewAt = 0) {
  _renew = renew;
  _renewAt = renewAt;
}

/** Renew the token if it is about to expire, so that nothing is sent with one the API will refuse. */
export async function ensureFreshToken(): Promise<void> {
  if (_renew && Date.now() >= _renewAt) await _renew();
}

/** The bearer token in use, if any (the WebSocket client sends it too). */
export function getAuthToken(): string {
  return _token;
}

/** Called by AuthContext: what to do when the API no longer accepts the token. */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  _onUnauthorized = handler;
}

/** The reason in an API error body: FastAPI sends `{"detail": "..."}`. */
function errorDetail(status: number, body: string): string {
  try {
    const { detail } = JSON.parse(body) as { detail?: unknown };
    if (typeof detail === "string" && detail) return detail;
  } catch { /* not JSON: fall through */ }
  return `The server answered with an error (${status})`;
}

/** An API error, with the HTTP status so callers can tell "not found" from "not allowed". */
export class ApiError extends Error {
  status: number;

  constructor(status: number, body: string) {
    super(errorDetail(status, body));
    this.status = status;
  }
}

/**
 * Whether the server definitely refused a request. If not (no answer, or a server error), the
 * request may still have taken effect, so repeating it blindly could apply it twice.
 */
export function wasRefused(error: unknown): boolean {
  return error instanceof ApiError && error.status < 500;
}

/** A message for the user about a failed change. */
export function describeError(error: unknown): string {
  if (wasRefused(error)) return (error as ApiError).message;
  const reason = error instanceof ApiError ? error.message : "No answer from the server";
  return `${reason}. Check whether the change was made before trying again.`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init?.headers as Record<string, string>),
  };

  // With a token, the API takes the user from it; X-User-Id is only for development mode.
  // A caller may pass its own Authorization header (sign-in does, before a session exists).
  if (!headers["Authorization"]) {
    await ensureFreshToken();
    if (_token) headers["Authorization"] = `Bearer ${_token}`;
    else if (_userId) headers["X-User-Id"] = _userId;
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers,
  });

  if (!res.ok) {
    const body = await res.text();
    // An expired or revoked token: end the session so the user is asked to sign in again
    if (res.status === 401 && _token && headers["Authorization"] === `Bearer ${_token}`) {
      _onUnauthorized?.();
    }
    throw new ApiError(res.status, body);
  }

  return res.json() as Promise<T>;
}

export function get<T>(path: string, headers?: Record<string, string>): Promise<T> {
  return request<T>(path, headers ? { headers } : undefined);
}

export function post<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    body: body ? JSON.stringify(body) : undefined,
  });
}

export function patch<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}
