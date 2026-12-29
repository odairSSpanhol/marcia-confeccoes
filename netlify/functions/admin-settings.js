import { getSql, ok, bad, methodNotAllowed, parseBody } from './_db.js';
import { requireAdmin } from './_auth.js';

export async function handler(event) {
  try {
    await requireAdmin(event);
    const sql = getSql();

    if (event.httpMethod === 'POST' || event.httpMethod === 'PUT') {
      const body = parseBody(event);
      const settings = body && typeof body === 'object' ? body : {};
      // sanitize minimal
      const clean = {};
      for (const [k, v] of Object.entries(settings)) {
        if (typeof v === 'string') clean[k] = v.trim().slice(0, 2000);
        else if (typeof v === 'number' || typeof v === 'boolean' || v === null) clean[k] = v;
      }
      clean.updatedAt = Date.now();
      await sql`
        INSERT INTO settings (key, value, updated_at)
        VALUES ('store', ${JSON.stringify(clean)}::jsonb, now())
        ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
      `;
      return ok({ ok: true, settings: clean });
    }

    return methodNotAllowed('POST, PUT');
  } catch (err) {
    console.error('admin-settings error', err);
    const status = err.statusCode || 500;
    return bad(err.message || 'Erro ao salvar configurações.', status);
  }
}
