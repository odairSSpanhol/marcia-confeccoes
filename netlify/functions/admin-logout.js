import { ok, methodNotAllowed } from './_db.js';
import { destroySession, clearSessionCookie } from './_auth.js';

export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed('POST');
  try {
    await destroySession(event);
    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Set-Cookie': clearSessionCookie(),
      },
      body: JSON.stringify({ ok: true }),
    };
  } catch (err) {
    console.error('admin-logout error', err);
    return {
      statusCode: 200,
      headers: { 'Set-Cookie': clearSessionCookie(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ok: true }),
    };
  }
}
