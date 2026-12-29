import { getSql, ok, bad, methodNotAllowed } from './_db.js';

function toNum(n) { const v = Number(n); return Number.isFinite(v) ? v : 0; }

export async function handler(event) {
  if (event.httpMethod !== 'GET') return methodNotAllowed('GET');
  try {
    const sql = getSql();

    const [categories, products, images, sizes, colors, settingsRows] = await Promise.all([
      sql`SELECT id, name, slug, sort_order AS order, image_url AS image, description FROM categories ORDER BY sort_order ASC, name ASC`,
      sql`SELECT id, name, category_id AS category, short_description AS short, description, details,
                 price_cents, promo_price_cents, stock, is_new, featured, sold,
                 EXTRACT(EPOCH FROM created_at)*1000 AS "createdAt",
                 EXTRACT(EPOCH FROM updated_at)*1000 AS "updatedAt"
          FROM products ORDER BY created_at DESC`,
      sql`SELECT product_id, url, sort_order FROM product_images ORDER BY sort_order ASC, id ASC`,
      sql`SELECT product_id, size_label, sort_order FROM product_sizes ORDER BY sort_order ASC, id ASC`,
      sql`SELECT product_id, name, hex, sort_order FROM product_colors ORDER BY sort_order ASC, id ASC`,
      sql`SELECT key, value FROM settings`,
    ]);

    const imgMap = new Map();
    for (const r of images) {
      const arr = imgMap.get(r.product_id) || [];
      arr.push(r.url);
      imgMap.set(r.product_id, arr);
    }
    const sizeMap = new Map();
    for (const r of sizes) {
      const arr = sizeMap.get(r.product_id) || [];
      arr.push(r.size_label);
      sizeMap.set(r.product_id, arr);
    }
    const colorMap = new Map();
    for (const r of colors) {
      const arr = colorMap.get(r.product_id) || [];
      arr.push({ name: r.name, hex: r.hex });
      colorMap.set(r.product_id, arr);
    }

    const mappedProducts = products.map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      price: toNum(p.price_cents) / 100,
      promoPrice: p.promo_price_cents == null ? null : toNum(p.promo_price_cents) / 100,
      stock: toNum(p.stock),
      isNew: !!p.is_new,
      featured: !!p.featured,
      sold: !!p.sold,
      short: p.short || '',
      description: p.description || '',
      details: Array.isArray(p.details) ? p.details : (p.details || []),
      images: imgMap.get(p.id) || [],
      sizes: sizeMap.get(p.id) || [],
      colors: colorMap.get(p.id) || [],
      createdAt: toNum(p.createdAt),
      updatedAt: toNum(p.updatedAt),
    }));

    const settings = {};
    for (const row of settingsRows) {
      if (row.key === 'store' && row.value && typeof row.value === 'object') {
        Object.assign(settings, row.value);
      } else {
        settings[row.key] = row.value;
      }
    }

    return ok({
      ok: true,
      categories: categories.map((c) => ({ ...c, order: toNum(c.order) })),
      products: mappedProducts,
      settings,
      source: 'neon',
    });
  } catch (err) {
    console.error('store error', err);
    return bad('Erro ao carregar dados da loja.', 500);
  }
}
