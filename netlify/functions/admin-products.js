import { getSql, ok, bad, methodNotAllowed, parseBody } from './_db.js';
import { requireAdmin } from './_auth.js';

function asInt(n, def = 0) { const v = Number(n); return Number.isFinite(v) ? Math.round(v) : def; }
function asMoney(v) { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) : 0; }
function cleanStr(v, max = 500) { return String(v || '').trim().slice(0, max); }
function slugId(v) {
  return String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

function normalizeProduct(p) {
  const name = cleanStr(p.name, 120);
  if (!name) throw new Error('Nome do produto é obrigatório.');
  const id = cleanStr(p.id, 60) || ('p-' + Date.now().toString(36));
  const category = cleanStr(p.category, 60) || 'vestidos';
  const price = Math.max(0, Number(p.price) || 0);
  let promoPrice = p.promoPrice === null || p.promoPrice === '' || p.promoPrice === undefined ? null : Number(p.promoPrice);
  if (promoPrice !== null && (!Number.isFinite(promoPrice) || promoPrice <= 0 || promoPrice >= price)) promoPrice = null;
  const images = Array.isArray(p.images) ? p.images.map((s) => String(s || '')).filter(Boolean).slice(0, 12) : [];
  const sizes = Array.isArray(p.sizes) ? [...new Set(p.sizes.map((s) => cleanStr(s, 10).toUpperCase()).filter(Boolean))].slice(0, 20) : [];
  const colors = Array.isArray(p.colors) ? p.colors.map((c) => ({ name: cleanStr(c?.name, 40) || 'Cor', hex: cleanStr(c?.hex, 20) || '#DCC5B4' })).filter((c) => c.name).slice(0, 20) : [];
  const details = Array.isArray(p.details) ? p.details.map((d) => cleanStr(d, 160)).filter(Boolean).slice(0, 20) : [];
  return {
    id, name, category,
    short: cleanStr(p.short, 160),
    description: cleanStr(p.description, 6000),
    details,
    price_cents: Math.round(price * 100),
    promo_price_cents: promoPrice === null ? null : Math.round(promoPrice * 100),
    stock: Math.max(0, asInt(p.stock, 0)),
    is_new: !!p.isNew,
    featured: !!p.featured,
    sold: !!p.sold,
    images,
    sizes,
    colors,
  };
}

export async function handler(event) {
  try {
    await requireAdmin(event);
    const sql = getSql();

    if (event.httpMethod === 'GET') {
      // Admin can use /api/store for full list; this returns lightweight list if needed
      return ok({ ok: true, message: 'Use /api/store para listar.' });
    }

    if (event.httpMethod === 'POST' || event.httpMethod === 'PUT') {
      const body = parseBody(event);
      const p = normalizeProduct(body);
      // upsert product
      await sql`
        INSERT INTO products (id, category_id, name, short_description, description, details, price_cents, promo_price_cents, stock, is_new, featured, sold, updated_at)
        VALUES (${p.id}, ${p.category}, ${p.name}, ${p.short}, ${p.description}, ${JSON.stringify(p.details)}::jsonb, ${p.price_cents}, ${p.promo_price_cents}, ${p.stock}, ${p.is_new}, ${p.featured}, ${p.sold}, now())
        ON CONFLICT (id) DO UPDATE SET
          category_id = EXCLUDED.category_id,
          name = EXCLUDED.name,
          short_description = EXCLUDED.short_description,
          description = EXCLUDED.description,
          details = EXCLUDED.details,
          price_cents = EXCLUDED.price_cents,
          promo_price_cents = EXCLUDED.promo_price_cents,
          stock = EXCLUDED.stock,
          is_new = EXCLUDED.is_new,
          featured = EXCLUDED.featured,
          sold = EXCLUDED.sold,
          updated_at = now()
      `;

      await sql`DELETE FROM product_images WHERE product_id = ${p.id}`;
      for (let i = 0; i < p.images.length; i++) {
        await sql`INSERT INTO product_images (product_id, url, sort_order) VALUES (${p.id}, ${p.images[i]}, ${i})`;
      }
      await sql`DELETE FROM product_sizes WHERE product_id = ${p.id}`;
      for (let i = 0; i < p.sizes.length; i++) {
        await sql`INSERT INTO product_sizes (product_id, size_label, sort_order) VALUES (${p.id}, ${p.sizes[i]}, ${i}) ON CONFLICT (product_id, size_label) DO NOTHING`;
      }
      await sql`DELETE FROM product_colors WHERE product_id = ${p.id}`;
      for (let i = 0; i < p.colors.length; i++) {
        await sql`INSERT INTO product_colors (product_id, name, hex, sort_order) VALUES (${p.id}, ${p.colors[i].name}, ${p.colors[i].hex}, ${i})`;
      }
      // keep product_stock total in sync (simple model)
      await sql`INSERT INTO product_stock (product_id, size_label, color_name, qty)
                VALUES (${p.id}, '', '', ${p.stock})
                ON CONFLICT (product_id, size_label, color_name) DO UPDATE SET qty = EXCLUDED.qty`;

      return ok({ ok: true, product: { ...body, id: p.id } });
    }

    if (event.httpMethod === 'DELETE') {
      const body = parseBody(event);
      const id = cleanStr(body.id || event.queryStringParameters?.id, 60);
      if (!id) return bad('ID do produto é obrigatório.');
      await sql`DELETE FROM products WHERE id = ${id}`;
      return ok({ ok: true, id });
    }

    return methodNotAllowed('GET, POST, PUT, DELETE');
  } catch (err) {
    console.error('admin-products error', err);
    const status = err.statusCode || 500;
    return bad(err.message || 'Erro ao salvar produto.', status);
  }
}
