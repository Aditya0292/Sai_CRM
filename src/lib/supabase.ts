import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'placeholder-anon-key';

if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) {
  console.warn(
    'Supabase environment variables not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
  );
}

const DEFAULT_FETCH_TIMEOUT_MS = 30000;

function jsonErrorResponse(status: number, message: string, code: string): Response {
  return new Response(JSON.stringify({ message, code, details: null, hint: null }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function resilientFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    // Use 502 (not 503/520) so postgrest-js fails fast instead of retrying 3x when offline
    return jsonErrorResponse(
      502,
      'You are offline. Network requests are unavailable.',
      'NETWORK_OFFLINE',
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), DEFAULT_FETCH_TIMEOUT_MS);

  const externalSignal = init?.signal;
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeoutId);
      return jsonErrorResponse(499, 'Request aborted', 'REQUEST_ABORTED');
    }
    externalSignal.addEventListener('abort', () => controller.abort(), { once: true });
  }

  try {
    const response = await globalThis.fetch(input, {
      ...init,
      signal: controller.signal,
    });

    if (response.status === 429) {
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return jsonErrorResponse(
          429,
          'Too many requests. Please wait a moment and try again.',
          'RATE_LIMITED',
        );
      }
    }

    if (response.status >= 500) {
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return jsonErrorResponse(
          response.status,
          `Backend server error (HTTP ${response.status})`,
          'SERVER_ERROR',
        );
      }
    }

    return response;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return jsonErrorResponse(
        504,
        'Network request timed out. Please check your connection and try again.',
        'REQUEST_TIMEOUT',
      );
    }
    return jsonErrorResponse(
      502,
      err instanceof Error ? err.message : 'Network request failed',
      'NETWORK_ERROR',
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey, {
  global: {
    fetch: resilientFetch,
  },
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
  },
});
