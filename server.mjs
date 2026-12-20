/**
 * Rushi CRM — Live Neon DB Backend Server
 * Connects directly to Neon DB (PostgreSQL) and handles all API / REST requests.
 */

import http from 'http';
import { isIP } from 'node:net';
import crypto from 'crypto';
import { URL, fileURLToPath } from 'url';
import pg from 'pg';
import { postgresConnectionOptions } from './scripts/postgres-connection.mjs';

pg.types.setTypeParser(20, (val) => (val === null ? null : parseInt(val, 10)));
pg.types.setTypeParser(1700, (val) => (val === null ? null : parseFloat(val)));

const PORT = parseInt(process.env.PORT || '54321', 10);
const DATABASE_URL = process.env.DATABASE_URL;
const ADMIN_USERNAME = process.env.ADMIN_USERNAME?.trim() || 'Rushikesh Desai';
const ADMIN_USER_ID = '00000000-0000-0000-0000-000000000001';
const ADMIN_EMAIL = 'rushikesh@rushicrm.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const AUTH_SECRET = process.env.AUTH_SECRET;
const ADMIN_PASSWORD_DIGEST = ADMIN_PASSWORD
  ? crypto.createHash('sha256').update(ADMIN_PASSWORD).digest()
  : null;

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 10;
const failedLoginAttempts = new Map();
// These tables are written by financial commands. Bill edits still replace
// bill_items and sale_cost_snapshots through REST until their own RPC lands.
const financialDeleteTables = new Set([
  'bills',
  'bill_revisions',
  'customer_ledger_entries',
  'customer_payment_allocations',
  'payment_allocations',
  'purchase_orders',
  'purchase_order_items',
  'purchase_order_status_history',
  'purchase_load_costs',
  'supplier_ledger_entries',
  'supplier_payment_allocations',
]);

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const padded =
    str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function signJwt(payload, expiresInSeconds = 86400) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(
    JSON.stringify({ ...payload, iat: now, exp: now + expiresInSeconds }),
  );
  const signingInput = `${header}.${body}`;
  const sig = crypto
    .createHmac('sha256', AUTH_SECRET)
    .update(signingInput)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${signingInput}.${sig}`;
}

function verifyJwt(token) {
  if (!AUTH_SECRET || !token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', AUTH_SECRET)
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(body));
    const now = Math.floor(Date.now() / 1000);
    if (!payload.sub || !payload.exp || payload.exp <= now) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

function authenticateRequest(req) {
  const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  return verifyJwt(token);
}

function verifyAdminPassword(password) {
  if (!ADMIN_PASSWORD_DIGEST || !AUTH_SECRET || typeof password !== 'string' || !password) return false;
  const digest = crypto.createHash('sha256').update(password).digest();
  return crypto.timingSafeEqual(digest, ADMIN_PASSWORD_DIGEST);
}

function getClientIp(req) {
  if (process.env.RENDER === 'true') {
    const visitor = req.headers?.['cf-connecting-ip'];
    if (typeof visitor === 'string' && isIP(visitor)) return visitor;
  }
  return req.socket?.remoteAddress || 'unknown';
}

function isRateLimited(ip) {
  const entry = failedLoginAttempts.get(ip);
  if (!entry) return false;
  if (Date.now() - entry.firstAt > LOGIN_WINDOW_MS) {
    failedLoginAttempts.delete(ip);
    return false;
  }
  return entry.count >= MAX_LOGIN_ATTEMPTS;
}

function recordFailedLogin(ip) {
  const now = Date.now();
  const entry = failedLoginAttempts.get(ip);
  if (!entry || now - entry.firstAt > LOGIN_WINDOW_MS) {
    failedLoginAttempts.set(ip, { count: 1, firstAt: now });
  } else {
    entry.count += 1;
  }
}

const pool = new pg.Pool({
  ...(DATABASE_URL ? postgresConnectionOptions(DATABASE_URL) : {}),
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => {
  console.error('[Neon DB Pool Error]', err);
});

function readBody(req) {
  return new Promise((resolve) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function setCors(res, req) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader(
    'Access-Control-Allow-Methods',
    'GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD',
  );
  const requestedHeaders = req?.headers?.['access-control-request-headers'];
  res.setHeader(
    'Access-Control-Allow-Headers',
    requestedHeaders ||
      'Authorization, apikey, Content-Type, Prefer, x-client-info, Range, accept, Accept-Profile, Content-Profile, X-Supabase-Api-Version, Cache-Control, Pragma',
  );
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Range');
}

function splitTopLevelSelect(selectParam) {
  const tokens = [];
  let current = '';
  let depth = 0;
  for (const ch of selectParam) {
    if (ch === '(') depth++;
    else if (ch === ')' && depth > 0) depth--;
    if (ch === ',' && depth === 0) {
      if (current.trim()) tokens.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) tokens.push(current.trim());
  return tokens;
}

function buildSelectAndJoins(tableName, selectParam) {
  const joins = [];
  const extraSelects = [];
  const topTokens = splitTopLevelSelect(selectParam);

  const hasTopLevel = (prefix) => topTokens.some((tok) => tok.startsWith(prefix));

  if (hasTopLevel('customer:customers')) {
    joins.push('LEFT JOIN public.customers _cust ON t.customer_id = _cust.id');
    extraSelects.push('row_to_json(_cust.*) as customer');
  }

  if (hasTopLevel('supplier:suppliers')) {
    joins.push('LEFT JOIN public.suppliers _supp ON t.supplier_id = _supp.id');
    extraSelects.push('row_to_json(_supp.*) as supplier');
  }

  if (hasTopLevel('preferences:customer_preferences')) {
    joins.push('LEFT JOIN public.customer_preferences _pref ON t.id = _pref.customer_id');
    extraSelects.push('row_to_json(_pref.*) as preferences');
  }

  if (hasTopLevel('customer_groups(') || hasTopLevel('customer_groups:')) {
    joins.push('LEFT JOIN public.customer_groups _cg ON t.group_id = _cg.id');
    extraSelects.push('row_to_json(_cg.*) as customer_groups');
  }

  if (hasTopLevel('tags(') || hasTopLevel('tags:')) {
    joins.push('LEFT JOIN public.tags _tag ON t.tag_id = _tag.id');
    extraSelects.push('row_to_json(_tag.*) as tags');
  }

  if (hasTopLevel('category:expense_categories')) {
    joins.push('LEFT JOIN public.expense_categories _cat ON t.category_id = _cat.id');
    extraSelects.push('row_to_json(_cat.*) as category');
  }

  if (hasTopLevel('category:pvc_categories')) {
    joins.push('LEFT JOIN public.pvc_categories _pvccat ON t.category_id = _pvccat.id');
    extraSelects.push('row_to_json(_pvccat.*) as category');
  }

  if (hasTopLevel('brand:brand_records')) {
    joins.push('LEFT JOIN public.brand_records _brand ON t.brand_id = _brand.id');
    extraSelects.push('row_to_json(_brand.*) as brand');
  }

  if (hasTopLevel('stops:delivery_trip_stops')) {
    extraSelects.push(
      "COALESCE((SELECT json_agg(to_jsonb(s.*) || jsonb_build_object('customer', row_to_json(_scust.*))) FROM public.delivery_trip_stops s LEFT JOIN public.customers _scust ON s.customer_id = _scust.id WHERE s.trip_id = t.id), '[]'::json) as stops",
    );
  }

  let baseCols = 't.*';
  if (!topTokens.includes('*')) {
    const simpleCols = [];
    for (const tok of topTokens) {
      if (tok.includes('(') || tok.includes(')') || tok.includes(':')) continue;
      const clean = tok.replace(/[^a-zA-Z0-9_]/g, '');
      if (clean) {
        simpleCols.push(`t."${clean}"`);
      }
    }
    if (simpleCols.length > 0) {
      baseCols = simpleCols.join(', ');
    }
  }

  const allSelects = [baseCols, ...extraSelects].join(', ');
  const allJoins = joins.join(' ');
  return { allSelects, allJoins };
}

export async function handleRequest(req, res) {
  setCors(res, req);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;

  // 1. Healthcheck / root (also pings Neon DB to keep compute warm)
  if (pathname === '/' || pathname === '/health') {
    try {
      await pool.query('SELECT 1');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'online',
          service: 'Rushi CRM Neon DB Backend',
          database: 'Neon PostgreSQL (Connected)',
          timestamp: new Date().toISOString(),
        }),
      );
    } catch (err) {
      res.writeHead(503, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'degraded',
          service: 'Rushi CRM Neon DB Backend',
          database: 'Neon PostgreSQL (Unavailable)',
          error: err instanceof Error ? err.message : 'Database ping failed',
          timestamp: new Date().toISOString(),
        }),
      );
    }
    return;
  }

  // 2. Auth endpoints (/auth/v1/*)
  if (pathname.startsWith('/auth/v1/')) {
    const authEndpoint = pathname.replace('/auth/v1/', '').split('?')[0];

    if (authEndpoint === 'token' && req.method === 'POST') {
      const ip = getClientIp(req);
      if (isRateLimited(ip)) {
        res.writeHead(429, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            error: 'rate_limit',
            error_description:
              'Too many failed login attempts. Please wait 15 minutes and try again.',
          }),
        );
        return;
      }

      const body = await readBody(req);
      const rawIdentifier = String(body.username || body.email || '').trim();
      const rawPassword = String(body.password || '');

      const isAdminMatch =
        rawIdentifier.toLowerCase() === ADMIN_USERNAME.toLowerCase() &&
        verifyAdminPassword(rawPassword);

      if (!isAdminMatch) {
        recordFailedLogin(ip);
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            error: 'invalid_grant',
            error_description: 'Invalid username or password',
          }),
        );
        return;
      }

      failedLoginAttempts.delete(ip);
      const userObj = {
        id: ADMIN_USER_ID,
        aud: 'authenticated',
        role: 'authenticated',
        email: ADMIN_EMAIL,
        email_confirmed_at: new Date().toISOString(),
        user_metadata: { full_name: ADMIN_USERNAME, username: ADMIN_USERNAME },
        app_metadata: { provider: 'username', role: 'owner' },
      };

      const accessToken = signJwt(
        {
          sub: ADMIN_USER_ID,
          role: 'authenticated',
          email: ADMIN_EMAIL,
          username: ADMIN_USERNAME,
        },
        86400,
      );
      const refreshToken = signJwt(
        { sub: ADMIN_USER_ID, type: 'refresh' },
        60 * 60 * 24 * 7,
      );

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          access_token: accessToken,
          token_type: 'bearer',
          expires_in: 86400,
          refresh_token: refreshToken,
          user: userObj,
        }),
      );
      return;
    }

    if (authEndpoint === 'user') {
      const authUser = authenticateRequest(req);
      if (!authUser) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Authentication required' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          id: authUser.sub,
          aud: 'authenticated',
          role: 'authenticated',
          email: authUser.email || ADMIN_EMAIL,
          user_metadata: {
            full_name: authUser.username || ADMIN_USERNAME,
            username: authUser.username || ADMIN_USERNAME,
          },
          app_metadata: { provider: 'username', role: 'owner' },
        }),
      );
      return;
    }

    if (authEndpoint === 'logout') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({}));
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Auth endpoint not found' }));
    return;
  }

  // 3. Stored procedure RPC endpoints (/rest/v1/rpc/<func>)
  if (pathname.startsWith('/rest/v1/rpc/')) {
    const funcName = pathname.replace('/rest/v1/rpc/', '').split('/')[0];
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(funcName)) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid function identifier' }));
      return;
    }

    const isPublicRpc = funcName === 'get_public_visiting_card';
    const authUser = authenticateRequest(req);
    if (!isPublicRpc && !authUser) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Authentication required' }));
      return;
    }

    const body = await readBody(req);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [
        authUser?.sub || '',
      ]);

      const metaRes = await client.query(
        `SELECT p.proargnames,
                COALESCE(
                  ARRAY(
                    SELECT format_type(t, NULL)
                    FROM unnest(p.proargtypes) WITH ORDINALITY AS u(t, ord)
                    ORDER BY ord
                  ),
                  ARRAY[]::text[]
                ) AS argtype_names
         FROM pg_catalog.pg_proc p
         JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
         WHERE n.nspname = 'public' AND p.proname = $1
         LIMIT 1`,
        [funcName],
      );

      if (metaRes.rows.length === 0) {
        await client.query('ROLLBACK');
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            code: 'PGRST202',
            message: `Could not find the function public.${funcName} in the schema cache`,
          }),
        );
        return;
      }

      const argNames = metaRes.rows[0].proargnames || [];
      const argTypeNames = metaRes.rows[0].argtype_names || [];
      const argTypeMap = new Map();
      for (let i = 0; i < argNames.length && i < argTypeNames.length; i++) {
        if (argNames[i]) {
          argTypeMap.set(argNames[i], argTypeNames[i]);
        }
      }

      const paramsObj =
        body && typeof body === 'object' && !Array.isArray(body) ? body : {};
      const rpcKeys = Object.keys(paramsObj).filter(
        (k) => paramsObj[k] !== undefined && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(k),
      );

      const assignments = [];
      const rpcValues = [];
      rpcKeys.forEach((key, idx) => {
        const pgType = argTypeMap.get(key);
        let val = paramsObj[key];
        if ((pgType === 'jsonb' || pgType === 'json') && val !== null) {
          val = typeof val === 'string' ? val : JSON.stringify(val);
        }
        rpcValues.push(val);
        assignments.push(`"${key}" := $${idx + 1}${pgType ? `::${pgType}` : ''}`);
      });

      const rpcSql = `SELECT public."${funcName}"(${assignments.join(', ')})`;
      const result = await client.query(rpcSql, rpcValues);

      await client.query('COMMIT');

      const isSingle = req.headers['accept']?.includes('vnd.pgrst.object+json');
      let responsePayload = result.rows;
      if (
        result.fields.length === 1 &&
        result.fields[0].name === funcName &&
        result.rows.length <= 1
      ) {
        const scalarVal = result.rows[0]?.[funcName];
        responsePayload = scalarVal === undefined ? null : scalarVal;
      } else if (isSingle) {
        if (result.rows.length === 0) {
          res.writeHead(406, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              code: 'PGRST116',
              message: 'JSON object requested, multiple (or no) rows returned',
              details: 'The result contains 0 rows',
            }),
          );
          return;
        }
        responsePayload = result.rows[0];
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(responsePayload));
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error(`[Error RPC ${funcName}]`, err.message);
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: err.message, code: err.code }));
    } finally {
      client.release();
    }
    return;
  }

  // 4. REST Table endpoints (/rest/v1/<table_name>)
  if (pathname.startsWith('/rest/v1/')) {
    const rawTableName = pathname.replace('/rest/v1/', '').split('/')[0];
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(rawTableName)) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid table name' }));
      return;
    }

    const isPublicQrSubmit = rawTableName === 'qr_registrations' && req.method === 'POST';
    const authUser = authenticateRequest(req);
    if (!isPublicQrSubmit && !authUser) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Authentication required' }));
      return;
    }

    if (req.method === 'DELETE' && financialDeleteTables.has(rawTableName)) {
      res.writeHead(405, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: 'Use the audited financial deletion command' }));
      return;
    }

    const searchParams = parsedUrl.searchParams;
    const selectParam = searchParams.get('select') || '*';

    // Parse WHERE filters from PostgREST syntax
    const whereClauses = [];
    const values = [];
    let pIdx = 1;

    for (const [key, rawVal] of searchParams.entries()) {
      if (['select', 'order', 'limit', 'offset', 'on_conflict'].includes(key)) continue;

      if (key === 'or') {
        const inner = rawVal.replace(/^\(|\)$/g, '');
        const conditions = inner.split(',').map((cond) => {
          const parts = cond.split('.');
          const col = parts[0];
          const op = parts[1];
          const val = parts.slice(2).join('.');
          if (op === 'eq') {
            values.push(val);
            return `t."${col}" = $${pIdx++}`;
          } else if (op === 'is' && val === 'null') {
            return `t."${col}" IS NULL`;
          } else if (op === 'ilike') {
            values.push(val.replace(/\*/g, '%'));
            return `t."${col}" ILIKE $${pIdx++}`;
          }
          return 'TRUE';
        });
        whereClauses.push(`(${conditions.join(' OR ')})`);
      } else if (rawVal.startsWith('eq.')) {
        whereClauses.push(`t."${key}" = $${pIdx++}`);
        const v = rawVal.slice(3);
        values.push(v === 'true' ? true : v === 'false' ? false : v);
      } else if (rawVal.startsWith('neq.')) {
        whereClauses.push(`t."${key}" != $${pIdx++}`);
        const v = rawVal.slice(4);
        values.push(v === 'true' ? true : v === 'false' ? false : v);
      } else if (rawVal.startsWith('gte.')) {
        whereClauses.push(`t."${key}" >= $${pIdx++}`);
        values.push(rawVal.slice(4));
      } else if (rawVal.startsWith('lte.')) {
        whereClauses.push(`t."${key}" <= $${pIdx++}`);
        values.push(rawVal.slice(4));
      } else if (rawVal.startsWith('gt.')) {
        whereClauses.push(`t."${key}" > $${pIdx++}`);
        values.push(rawVal.slice(3));
      } else if (rawVal.startsWith('lt.')) {
        whereClauses.push(`t."${key}" < $${pIdx++}`);
        values.push(rawVal.slice(3));
      } else if (rawVal.startsWith('ilike.')) {
        whereClauses.push(`t."${key}" ILIKE $${pIdx++}`);
        values.push(rawVal.slice(6).replace(/\*/g, '%'));
      } else if (rawVal.startsWith('like.')) {
        whereClauses.push(`t."${key}" LIKE $${pIdx++}`);
        values.push(rawVal.slice(5).replace(/\*/g, '%'));
      } else if (rawVal.startsWith('is.')) {
        const v = rawVal.slice(3);
        if (v === 'null') whereClauses.push(`t."${key}" IS NULL`);
        else if (v === 'not.null') whereClauses.push(`t."${key}" IS NOT NULL`);
      } else if (rawVal.startsWith('in.(') && rawVal.endsWith(')')) {
        const items = rawVal
          .slice(4, -1)
          .split(',')
          .map((s) => s.replace(/^["']|["']$/g, ''));
        whereClauses.push(`t."${key}" = ANY($${pIdx++})`);
        values.push(items);
      }
    }

    // ORDER BY
    let orderClause = '';
    const orderParam = searchParams.get('order');
    if (orderParam) {
      const parts = orderParam.split('.');
      const col = parts[0];
      const dir = (parts[1] || 'asc').toLowerCase() === 'desc' ? 'DESC' : 'ASC';
      orderClause = `ORDER BY t."${col}" ${dir}`;
    }

    // LIMIT & OFFSET
    let limitClause = '';
    const limit = searchParams.get('limit');
    if (limit && !isNaN(parseInt(limit, 10))) {
      limitClause = `LIMIT ${parseInt(limit, 10)}`;
    }
    const offset = searchParams.get('offset');
    if (offset && !isNaN(parseInt(offset, 10))) {
      limitClause += ` OFFSET ${parseInt(offset, 10)}`;
    }

    let client;
    try {
      client = await pool.connect();

      // --- GET ---
      if (req.method === 'GET') {
        const { allSelects, allJoins } = buildSelectAndJoins(rawTableName, selectParam);
        const whereSql =
          whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

        const sql =
          `SELECT ${allSelects} FROM public."${rawTableName}" t ${allJoins} ${whereSql} ${orderClause} ${limitClause}`.trim();

        await client.query('BEGIN');
        await client.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [
          authUser?.sub || '',
        ]);
        const result = await client.query(sql, values);
        await client.query('COMMIT');

        const isSingle = req.headers['accept']?.includes('vnd.pgrst.object+json');

        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Range', `0-${result.rows.length}/${result.rows.length}`);

        if (isSingle) {
          if (result.rows.length === 0) {
            res.writeHead(406);
            res.end(
              JSON.stringify({
                code: 'PGRST116',
                message: 'JSON object requested, multiple (or no) rows returned',
                details: 'The result contains 0 rows',
              }),
            );
          } else {
            res.writeHead(200);
            res.end(JSON.stringify(result.rows[0]));
          }
        } else {
          res.writeHead(200);
          res.end(JSON.stringify(result.rows));
        }
        return;
      }

      // --- POST (Insert) ---
      if (req.method === 'POST') {
        const body = await readBody(req);
        const records = Array.isArray(body) ? body : [body];

        if (records.length === 0) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify([]));
          return;
        }

        const preferHeader = String(req.headers['prefer'] || '').toLowerCase();
        const isUpsertMerge = preferHeader.includes('resolution=merge-duplicates');
        const isUpsertIgnore = preferHeader.includes('resolution=ignore-duplicates');
        const onConflictParam = searchParams.get('on_conflict') || '';
        const conflictCols = onConflictParam
          .split(',')
          .map((c) => c.trim())
          .filter((c) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(c));

        await client.query('BEGIN');
        await client.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [
          authUser?.sub || '',
        ]);
        const insertedRows = [];
        for (const rec of records) {
          const cols = Object.keys(rec).filter(
            (c) => rec[c] !== undefined && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(c),
          );
          const colNames = cols.map((c) => `"${c}"`).join(', ');
          const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ');
          const rowVals = cols.map((c) => rec[c]);

          let conflictClause = '';
          if (conflictCols.length > 0 && (isUpsertMerge || isUpsertIgnore)) {
            const targetCols = conflictCols.map((c) => `"${c}"`).join(', ');
            if (isUpsertIgnore) {
              conflictClause = ` ON CONFLICT (${targetCols}) DO NOTHING`;
            } else {
              const updateCols = cols.filter((c) => !conflictCols.includes(c));
              if (updateCols.length > 0) {
                const updates = updateCols
                  .map((c) => `"${c}" = EXCLUDED."${c}"`)
                  .join(', ');
                conflictClause = ` ON CONFLICT (${targetCols}) DO UPDATE SET ${updates}`;
              } else {
                conflictClause = ` ON CONFLICT (${targetCols}) DO NOTHING`;
              }
            }
          }

          const insSql = `INSERT INTO public."${rawTableName}" (${colNames}) VALUES (${placeholders})${conflictClause} RETURNING *`;
          const insRes = await client.query(insSql, rowVals);
          insertedRows.push(...insRes.rows);
        }
        await client.query('COMMIT');

        const isSingle = req.headers['accept']?.includes('vnd.pgrst.object+json');

        res.writeHead(201, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(isSingle ? (insertedRows[0] ?? null) : insertedRows));
        return;
      }

      // --- PATCH (Update) ---
      if (req.method === 'PATCH') {
        const body = await readBody(req);
        const updateCols = Object.keys(body).filter((c) => body[c] !== undefined);

        if (updateCols.length === 0) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify([]));
          return;
        }

        const setClauses = [];
        const updateValues = [];
        let uIdx = 1;

        for (const col of updateCols) {
          setClauses.push(`"${col}" = $${uIdx++}`);
          updateValues.push(body[col]);
        }

        const shiftedWhere = whereClauses.map((clause) =>
          clause
            .replace(/\bt\."/g, '"')
            .replace(
              /\$(\d+)/g,
              (_, num) => `$${parseInt(num, 10) + updateValues.length}`,
            ),
        );
        const allPatchValues = [...updateValues, ...values];

        const whereSql =
          shiftedWhere.length > 0 ? `WHERE ${shiftedWhere.join(' AND ')}` : '';
        const sql = `UPDATE public."${rawTableName}" SET ${setClauses.join(', ')} ${whereSql} RETURNING *`;

        await client.query('BEGIN');
        await client.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [
          authUser?.sub || '',
        ]);
        const resUpdate = await client.query(sql, allPatchValues);
        await client.query('COMMIT');

        const isSingle = req.headers['accept']?.includes('vnd.pgrst.object+json');
        if (isSingle) {
          if (resUpdate.rows.length === 0) {
            res.writeHead(406, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                code: 'PGRST116',
                message: 'JSON object requested, multiple (or no) rows returned',
                details: 'The result contains 0 rows',
              }),
            );
            return;
          }
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(resUpdate.rows[0]));
          return;
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(resUpdate.rows));
        return;
      }

      // --- DELETE ---
      if (req.method === 'DELETE') {
        const cleanWhere = whereClauses.map((c) => c.replace(/\bt\."/g, '"'));
        const whereSql = cleanWhere.length > 0 ? `WHERE ${cleanWhere.join(' AND ')}` : '';
        const sql = `DELETE FROM public."${rawTableName}" ${whereSql} RETURNING *`;

        await client.query('BEGIN');
        await client.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [
          authUser?.sub || '',
        ]);
        const resDel = await client.query(sql, values);
        await client.query('COMMIT');

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(resDel.rows));
        return;
      }

      res.writeHead(405, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: `Method ${req.method} not allowed` }));
    } catch (err) {
      if (client) await client.query('ROLLBACK').catch(() => {});
      console.error(`[Error ${req.method} ${pathname}]`, err.message);
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ message: err.message, code: err.code }));
    } finally {
      if (client) client.release();
    }
    return;
  }

  // 404 Not Found
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Endpoint not found' }));
}

// Start standalone server when executed directly
const currentFilePath = fileURLToPath(import.meta.url).toLowerCase();
const executedScript = process.argv[1] ? process.argv[1].toLowerCase() : '';

if (executedScript === currentFilePath || executedScript.endsWith('server.mjs')) {
  for (const name of ['DATABASE_URL', 'ADMIN_PASSWORD', 'AUTH_SECRET']) {
    if (!process.env[name]?.trim()) throw new Error(`Missing required environment variable: ${name}`);
  }

  const server = http.createServer((req, res) => {
    handleRequest(req, res).catch((err) => {
      console.error('[Unhandled Request Error]', err);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Internal server error' }));
      }
    });
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\n⚠️ Port ${PORT} is already in use by another process.`);
      console.error(
        `If the server was already started, you do not need to run it again — it is already active!`,
      );
      console.error(
        `To restart it, close the existing terminal running on port ${PORT} and re-run npm run server.\n`,
      );
    } else {
      console.error('[Server Error]', err);
    }
    process.exit(1);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`\n======================================================`);
    console.log(`🚀 Rushi CRM Neon DB Backend running on:`);
    console.log(`   http://127.0.0.1:${PORT}`);
    console.log(`   Database: Neon PostgreSQL (Singapore pooler)`);
    console.log(`======================================================\n`);
  });
}
