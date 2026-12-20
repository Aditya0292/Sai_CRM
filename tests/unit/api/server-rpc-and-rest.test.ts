import { Readable } from 'node:stream';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import pg from 'pg';

vi.hoisted(() => {
  process.env.ADMIN_USERNAME = 'QA Test Owner';
  process.env.ADMIN_PASSWORD = 'synthetic-qa-password';
  process.env.AUTH_SECRET = 'synthetic-qa-signing-secret-for-mocked-tests';
});

// @ts-expect-error server.mjs is an untyped Node ESM entry point
import { handleRequest } from '../../../server.mjs';

interface MockRes {
  status: number;
  headers: Record<string, string | number | readonly string[]>;
  body: string;
}

async function invoke(
  method: string,
  url: string,
  options?: { body?: unknown; headers?: Record<string, string>; remoteAddress?: string },
): Promise<MockRes> {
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
  req.socket = { remoteAddress: options?.remoteAddress ?? '127.0.0.88' };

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

  await (handleRequest as (r: unknown, s: unknown) => Promise<void>)(req, res);
  return { status, headers, body };
}

describe('Server RPC & PostgREST Protocol Compatibility', () => {
  it.each([
    ['GET', '/auth/v1/user'],
    ['GET', '/rest/v1/bills'],
    ['POST', '/rest/v1/rpc/allocate_purchase_order_number'],
  ])('rejects anonymous %s %s', async (method, url) => {
    expect((await invoke(method, url)).status).toBe(401);
  });

  it('rate limits repeated unsuccessful sign-ins in a single server process', async () => {
    const options = {
      remoteAddress: '127.0.0.89',
      body: {
        username: 'synthetic-invalid-user',
        password: 'synthetic-invalid-password',
      },
    };
    for (let i = 0; i < 10; i++) {
      expect((await invoke('POST', '/auth/v1/token', options)).status).toBe(400);
    }
    expect((await invoke('POST', '/auth/v1/token', options)).status).toBe(429);
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls PostgreSQL RPCs with named parameters and returns scalar values cleanly', async () => {
    const queries: Array<{ sql: string; params?: unknown[] }> = [];
    const mockClient = {
      query: vi.fn((sql: string, params?: unknown[]) => {
        queries.push({ sql, params });
        if (sql.includes('pg_catalog.pg_proc')) {
          return Promise.resolve({
            rows: [
              {
                proargnames: ['p_business_id', 'p_financial_year'],
                argtype_names: ['uuid', 'text'],
              },
            ],
            fields: [],
          });
        }
        if (sql.includes('allocate_purchase_order_number')) {
          return Promise.resolve({
            rows: [{ allocate_purchase_order_number: 'PO/2026-27/0001' }],
            fields: [{ name: 'allocate_purchase_order_number' }],
          });
        }
        return Promise.resolve({ rows: [], fields: [] });
      }),
      release: vi.fn(),
    };

    vi.spyOn(pg.Pool.prototype, 'connect').mockResolvedValue(mockClient as never);

    const loginRes = await invoke('POST', '/auth/v1/token?grant_type=password', {
      body: { username: 'QA Test Owner', password: 'synthetic-qa-password' },
    });
    const { access_token } = JSON.parse(loginRes.body) as { access_token: string };

    const rpcRes = await invoke('POST', '/rest/v1/rpc/allocate_purchase_order_number', {
      body: {
        p_business_id: '10000000-0000-0000-0000-000000000001',
        p_financial_year: '2026-27',
      },
      headers: { authorization: `Bearer ${access_token}` },
    });

    expect(rpcRes.status).toBe(200);
    expect(JSON.parse(rpcRes.body)).toBe('PO/2026-27/0001');

    const rpcCall = queries.find((q) =>
      q.sql.includes('SELECT public."allocate_purchase_order_number"'),
    );
    expect(rpcCall?.sql).toBe(
      'SELECT public."allocate_purchase_order_number"("p_business_id" := $1::uuid, "p_financial_year" := $2::text)',
    );
    expect(queries.some((q) => q.sql === 'COMMIT')).toBe(true);
    expect(queries.some((q) => q.sql === 'ROLLBACK')).toBe(false);
  });

  it('returns 406 PGRST116 when maybeSingle/single GET returns 0 rows', async () => {
    const mockClient = {
      query: vi.fn(() => Promise.resolve({ rows: [], fields: [] })),
      release: vi.fn(),
    };

    vi.spyOn(pg.Pool.prototype, 'connect').mockResolvedValue(mockClient as never);

    const loginRes = await invoke('POST', '/auth/v1/token?grant_type=password', {
      body: { username: 'QA Test Owner', password: 'synthetic-qa-password' },
    });
    const { access_token } = JSON.parse(loginRes.body) as { access_token: string };

    const getRes = await invoke(
      'GET',
      '/rest/v1/customers?select=*&normalized_phone=eq.9999999999',
      {
        headers: {
          authorization: `Bearer ${access_token}`,
          accept: 'application/vnd.pgrst.object+json',
        },
      },
    );

    expect(getRes.status).toBe(406);
    const parsed = JSON.parse(getRes.body) as { code: string };
    expect(parsed.code).toBe('PGRST116');
  });
});
