import { getSql, ok, bad, methodNotAllowed, parseBody } from './_db.js';
import { requireAdmin } from './_auth.js';

function cleanStr(v, max = 200) { return String(v || '').trim().slice(0, max); }
function slugify(v) {
  return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

export async function handler(event) {
  try {
    await requireAdmin(event);
    const sql = getSql();

    if (event.httpMethod === 'POST' || event.httpMethod === 'PUT') {
      const body = parseBody(event);
      const name = cleanStr(body.name, 60);
      if (!name) return bad('Nome da categoria é obrigatório.');
      const id = cleanStr(body.id, 60) || slugify(name) || `cat-${Date.now().toString(36)}`;
      const slug = cleanStr(body.slug, 60) || id;
      const order = Number.isFinite(Number(body.order)) ? Math.round(Number(body.order)) : 0;
      const image = cleanStr(body.image, 500000) || null; // pode ser base64 embutido
      const description = cleanStr(body.description, 300);

      await sql`
        INSERT INTO categories (id, name, slug, sort_order, image_url, description, updated_at)
        VALUES (${id}, ${name}, ${slug}, ${order}, ${image}, ${description}, now())
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          slug = EXCLUDED.slug,
          sort_order = EXCLUDED.sort_order,
          image_url = EXCLUDED.image_url,
          description = EXCLUDED.description,
          updated_at = now()
      `;
      return ok({ ok: true, category: { id, name, slug, order, image, description } });
    }

    if (event.httpMethod === 'DELETE') {
      const body = parseBody(event);
      const id = cleanStr(body.id || event.queryStringParameters?.id, 60);
      if (!id) return bad('ID da categoria é obrigatório.');
      // evita apagar categoria com produtos
      const used = await sql`SELECT COUNT(*)::int AS c FROM products WHERE category_id = ${id}`;
      if ((used[0]?.c || 0) > 0) return bad('Não é possível excluir categoria com produtos vinculados.', 409);
      await sql`DELETE FROM categories WHERE id = ${id}`;
      return ok({ ok: true, id });
    }

    return methodNotAllowed('POST, PUT, DELETE');
  } catch (err) {
    console.error('admin-categories error', err);
    const status = err.statusCode || 500;
    return bad(err.message || 'Erro ao salvar categoria.', status);
  }
}
