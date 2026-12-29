import { getSql, ok, bad, methodNotAllowed, parseBody } from './_db.js';
import { verifyPassword, hashPassword, createSession, sessionCookie, ensureBootstrapAdmin } from './_auth.js';

export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed('POST');
  try {
    const body = parseBody(event);
    const username = String(body.user || body.username || '').trim().toLowerCase();
    const password = String(body.pass || body.password || '');

    if (!username || !password) return bad('Informe usuário e senha.', 400);

    await ensureBootstrapAdmin();
    const sql = getSql();
    const rows = await sql`SELECT username, password_hash FROM admin_users WHERE username = ${username} LIMIT 1`;
    if (!rows.length) return bad('Usuário ou senha inválidos.', 401);

    const okPass = verifyPassword(password, rows[0].password_hash);
    if (!okPass) return bad('Usuário ou senha inválidos.', 401);

    // Atualiza hash se necessário (no-op aqui, mas deixa espaço)
    const session = await createSession(rows[0].username);

    return {
      statusCode: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Set-Cookie': sessionCookie(session.token, session.expiresAt),
      },
      body: JSON.stringify({ ok: true, user: rows[0].username, expiresAt: session.expiresAt }),
    };
  } catch (err) {
    console.error('admin-login error', err);
    return bad('Erro ao autenticar.', 500);
  }
}
