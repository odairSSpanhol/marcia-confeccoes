import crypto from 'node:crypto';
import { getSql, getHeader } from './_db.js';

const SESSION_COOKIE = 'mc_admin_session';
const SESSION_TTL_HOURS = 12;

function b64url(buf) {
  return Buffer.from(buf).toString('base64url');
}

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expected] = parts;
  const actual = crypto.scryptSync(String(password), salt, 64).toString('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
  } catch {
    return false;
  }
}

export function makeToken() {
  return b64url(crypto.randomBytes(32));
}

export function cookieSerialize(name, value, opts = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  if (opts.maxAge !== undefined) parts.push(`Max-Age=${opts.maxAge}`);
  parts.push(`Path=${opts.path || '/'}`);
  if (opts.httpOnly !== false) parts.push('HttpOnly');
  if (opts.secure !== false) parts.push('Secure');
  parts.push(`SameSite=${opts.sameSite || 'Lax'}`);
  if (opts.expires) parts.push(`Expires=${opts.expires.toUTCString()}`);
  return parts.join('; ');
}

export function parseCookies(event) {
  const raw = getHeader(event, 'cookie') || '';
  const out = {};
  raw.split(/;\s*/).forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx > 0) out[pair.slice(0, idx).trim()] = decodeURIComponent(pair.slice(idx + 1));
  });
  return out;
}

export async function createSession(username) {
  const sql = getSql();
  const token = makeToken();
  const tokenHash = sha256(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 60 * 60 * 1000);
  await sql`INSERT INTO admin_sessions (token_hash, username, expires_at) VALUES (${tokenHash}, ${username}, ${expiresAt.toISOString()})`;
  // limpeza oportunista
  await sql`DELETE FROM admin_sessions WHERE expires_at < now()`;
  return { token, expiresAt };
}

export async function getSession(event) {
  const cookies = parseCookies(event);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;
  const sql = getSql();
  const tokenHash = sha256(token);
  const rows = await sql`SELECT username, expires_at FROM admin_sessions WHERE token_hash = ${tokenHash} AND expires_at > now() LIMIT 1`;
  if (!rows.length) return null;
  return { username: rows[0].username, expiresAt: rows[0].expires_at, tokenHash };
}

export async function destroySession(event) {
  const cookies = parseCookies(event);
  const token = cookies[SESSION_COOKIE];
  if (!token) return;
  const sql = getSql();
  const tokenHash = sha256(token);
  await sql`DELETE FROM admin_sessions WHERE token_hash = ${tokenHash}`;
}

export function sessionCookie(token, expiresAt) {
  return cookieSerialize(SESSION_COOKIE, token, { expiresAt, httpOnly: true, secure: true, sameSite: 'Lax', path: '/' });
}

export function clearSessionCookie() {
  return cookieSerialize(SESSION_COOKIE, '', { expires: new Date(0), maxAge: 0, httpOnly: true, secure: true, sameSite: 'Lax', path: '/' });
}

export async function requireAdmin(event) {
  const session = await getSession(event);
  if (!session) {
    const err = new Error('Não autenticado');
    err.statusCode = 401;
    throw err;
  }
  return session;
}

export async function ensureBootstrapAdmin() {
  const sql = getSql();
  const rows = await sql`SELECT COUNT(*)::int AS count FROM admin_users`;
  if ((rows[0]?.count || 0) > 0) return { created: false };

  const username = (process.env.ADMIN_BOOTSTRAP_USER || 'admin').toLowerCase().trim();
  const password = process.env.ADMIN_BOOTSTRAP_PASSWORD || '';
  if (!password || password.length < 8) {
    return { created: false, missing: true };
  }
  const passwordHash = hashPassword(password);
  await sql`INSERT INTO admin_users (username, password_hash, role) VALUES (${username}, ${passwordHash}, 'admin') ON CONFLICT (username) DO NOTHING`;
  return { created: true, username };
}
