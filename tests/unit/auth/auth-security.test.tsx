import { Readable } from 'node:stream';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '@/app/providers/AuthProvider';
import { LocaleProvider } from '@/app/providers/LocaleProvider';
import { LoginPage } from '@/features/auth';
import '@/lib/i18n';

vi.hoisted(() => {
  process.env.ADMIN_USERNAME = 'Rushikesh Desai';
  process.env.ADMIN_PASSWORD = 'synthetic-qa-password';
  process.env.AUTH_SECRET = 'synthetic-qa-signing-secret-for-mocked-tests';
});

// @ts-expect-error server.mjs is an untyped Node ESM entry point
import { handleRequest } from '../../../server.mjs';

interface MockResponseResult {
  status: number;
  headers: Record<string, string | number | readonly string[]>;
  body: string;
}

async function invokeServer(
  method: string,
  url: string,
  options?: {
    body?: unknown;
    headers?: Record<string, string>;
    remoteAddress?: string;
  },
): Promise<MockResponseResult> {
  const payload = options?.body !== undefined ? JSON.stringify(options.body) : '';
  const req = Readable.from(payload ? [payload] : []) as Readable & {
    method: string;
    url: string;
    headers: Record<string, string>;
    socket: { remoteAddress: string };
  };
  req.method = method;
  req.url = url;
  req.headers = {
    'content-type': 'application/json',
    ...(options?.headers ?? {}),
  };
  req.socket = { remoteAddress: options?.remoteAddress ?? '127.0.0.99' };

  let status = 200;
  let headers: Record<string, string | number | readonly string[]> = {};
  let body = '';

  const res = {
    writeHead(code: number, hdrs?: Record<string, string | number | readonly string[]>) {
      status = code;
      headers = { ...headers, ...(hdrs ?? {}) };
      return res;
    },
    setHeader(name: string, value: string | number | readonly string[]) {
      headers[name.toLowerCase()] = value;
    },
    end(chunk?: string | Buffer) {
      if (chunk) {
        body += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
      }
    },
  };

  await (handleRequest as (reqObj: unknown, resObj: unknown) => Promise<void>)(req, res);
  return { status, headers, body };
}

describe('Authentication & API Security Hardening', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('rejects unauthenticated requests to protected REST endpoints with 401', async () => {
    const customersRes = await invokeServer('GET', '/rest/v1/customers?select=*');
    expect(customersRes.status).toBe(401);

    const billsRes = await invokeServer('GET', '/rest/v1/bills?select=*');
    expect(billsRes.status).toBe(401);

    const userRes = await invokeServer('GET', '/auth/v1/user');
    expect(userRes.status).toBe(401);
  });

  it('rejects forged or tampered Bearer tokens with 401', async () => {
    const fakeHeader = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString(
      'base64url',
    );
    const fakePayload = Buffer.from(
      JSON.stringify({
        sub: '00000000-0000-0000-0000-000000000001',
        exp: Math.floor(Date.now() / 1000) + 3600,
      }),
    ).toString('base64url');
    const forgedToken = `${fakeHeader}.${fakePayload}.forged_signature`;

    const res = await invokeServer('GET', '/rest/v1/customers', {
      headers: { authorization: `Bearer ${forgedToken}` },
    });
    expect(res.status).toBe(401);

    const userRes = await invokeServer('GET', '/auth/v1/user', {
      headers: { authorization: `Bearer ${forgedToken}` },
    });
    expect(userRes.status).toBe(401);
  });

  it('rejects old demo credentials and wrong passwords with 400', async () => {
    const oldDemoRes = await invokeServer('POST', '/auth/v1/token?grant_type=password', {
      body: { email: 'owner@rushicrm.com', password: 'admin123' },
      remoteAddress: '10.0.0.10',
    });
    expect(oldDemoRes.status).toBe(400);

    const wrongPassRes = await invokeServer(
      'POST',
      '/auth/v1/token?grant_type=password',
      {
        body: { username: 'Rushikesh Desai', password: 'wrongpassword' },
        remoteAddress: '10.0.0.11',
      },
    );
    expect(wrongPassRes.status).toBe(400);
  });

  it('authenticates Rushikesh Desai with valid password and accepts signed JWT on /auth/v1/user', async () => {
    const loginRes = await invokeServer('POST', '/auth/v1/token?grant_type=password', {
      body: { username: 'Rushikesh Desai', password: 'synthetic-qa-password' },
      remoteAddress: '10.0.0.12',
    });
    expect(loginRes.status).toBe(200);

    const parsed = JSON.parse(loginRes.body) as {
      access_token: string;
      user: { user_metadata: { full_name: string } };
    };
    expect(parsed.access_token).toBeTruthy();
    expect(parsed.user.user_metadata.full_name).toBe('Rushikesh Desai');

    const userRes = await invokeServer('GET', '/auth/v1/user', {
      headers: { authorization: `Bearer ${parsed.access_token}` },
    });
    expect(userRes.status).toBe(200);
    const userPayload = JSON.parse(userRes.body) as {
      id: string;
      user_metadata: { full_name: string };
    };
    expect(userPayload.id).toBe('00000000-0000-0000-0000-000000000001');
    expect(userPayload.user_metadata.full_name).toBe('Rushikesh Desai');
  });

  it('rate-limits brute-force login attempts with 429', async () => {
    const attackerIp = '192.168.55.77';
    for (let i = 0; i < 10; i++) {
      const attempt = await invokeServer('POST', '/auth/v1/token?grant_type=password', {
        body: { username: 'Rushikesh Desai', password: `guess-${i}` },
        remoteAddress: attackerIp,
      });
      expect(attempt.status).toBe(400);
    }

    const blocked = await invokeServer('POST', '/auth/v1/token?grant_type=password', {
      body: { username: 'Rushikesh Desai', password: 'synthetic-qa-password' },
      remoteAddress: attackerIp,
    });
    expect(blocked.status).toBe(429);
  });

  it('renders private LoginPage with empty fields and zero demo/credential hints', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <LocaleProvider>
          <AuthProvider>
            <LoginPage />
          </AuthProvider>
        </LocaleProvider>
      </MemoryRouter>,
    );

    const usernameInput = screen.getByLabelText<HTMLInputElement>(/Username/i);
    const passwordInput = screen.getByLabelText<HTMLInputElement>(/Password/i);
    expect(usernameInput.value).toBe('');
    expect(passwordInput.value).toBe('');
    expect(screen.queryByText(/Demo Credentials/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/One-Click Demo/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/owner@rushicrm\.com/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/synthetic-qa-password/i)).not.toBeInTheDocument();
  });
});
