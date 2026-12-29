import { neon } from '@neondatabase/serverless';

let _sql;

export function getSql() {
  if (_sql) return _sql;
  const url = process.env.DATABASE_URL || process.env.NETLIFY_DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL não configurada. Defina a variável de ambiente no Netlify.');
  }
  _sql = neon(url);
  return _sql;
}

export function ok(data, status = 200, extraHeaders = {}) {
  return {
    statusCode: status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
    body: JSON.stringify(data),
  };
}

export function bad(message, status = 400, extra = {}) {
  return ok({ ok: false, error: message, ...extra }, status);
}

export function methodNotAllowed(allowed = 'GET') {
  return bad('Method not allowed', 405, { allowed });
}

export function parseBody(event) {
  try {
    return event.body ? JSON.parse(event.body) : {};
  } catch {
    return {};
  }
}

export function getHeader(event, name) {
  const h = event.headers || {};
  return h[name] || h[name.toLowerCase()] || h[name.toUpperCase()] || '';
}
