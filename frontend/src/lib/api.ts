import { supabase } from './supabase';

const apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '';

export class ApiRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const result = await supabase?.auth.getSession();
  const accessToken = result?.data.session?.access_token;
  if (!accessToken) throw new Error('Sign in before using creator features.');
  return request<T>(path, init, accessToken);
}

export async function publicApi<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  return request<T>(path, init);
}

async function request<T>(path: string, init: RequestInit, token?: string): Promise<T> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  const response = await fetch(`${apiBase}/api/v1${path}`, { ...init, headers });
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.error) {
    throw new ApiRequestError(
      result?.error?.message || `Request failed (${response.status}).`,
      response.status,
      result?.error?.code,
    );
  }
  return result as T;
}