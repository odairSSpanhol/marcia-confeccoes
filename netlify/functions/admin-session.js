import { ok, methodNotAllowed } from './_db.js';
import { getSession } from './_auth.js';

export async function handler(event) {
  if (event.httpMethod !== 'GET') return methodNotAllowed('GET');
  try {
    const session = await getSession(event);
    if (!session) return ok({ ok: true, authenticated: false });
    return ok({ ok: true, authenticated: true, user: session.username, expiresAt: session.expiresAt });
  } catch (err) {
    console.error('admin-session error', err);
    return ok({ ok: false, authenticated: false });
  }
}
