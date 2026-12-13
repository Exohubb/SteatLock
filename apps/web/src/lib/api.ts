/**
 * A thin fetch wrapper: attaches the bearer token, parses JSON, and
 * throws a typed ApiError with the server's error code and message so
 * callers can show a precise message instead of a generic failure.
 */
import type { ApiErrorBody } from "../types";

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const TOKEN_KEY = "seatlock.token";

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch<T>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const token = getToken();
  const res = await fetch(`/api${path}`, {
    method: options.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (res.status === 204) {
    return undefined as T;
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const errBody = data as Partial<ApiErrorBody>;
    throw new ApiError(
      res.status,
      errBody.error?.code ?? "UNKNOWN_ERROR",
      errBody.error?.message ?? "Something went wrong. Please try again.",
    );
  }

  return data as T;
}
