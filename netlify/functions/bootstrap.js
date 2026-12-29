import { getSql, ok, bad, methodNotAllowed, parseBody } from './_db.js';
import { requireAdmin } from './_auth.js';

function cleanStr(v, max = 500) { return String(v || '').trim().slice(0, max); }

export async function handler(event) {
  if (event.httpMethod !== 'POST') return methodNotAllowed('POST');
  try {
    await requireAdmin(event);
    const sql = getSql();
    const body = parseBody(event);
    const categories = Array.isArray(body.categories) ? body.categories : [];
    const products = Array.isArray(body.products) ? body.products : [];
    const settings = body.settings && typeof body.settings === 'object' ? body.settings : null;

    let catCount = 0;
    for (const c of categories) {
      const id = cleanStr(c.id, 60);
      const name = cleanStr(c.name, 60);
      if (!id || !name) continue;
      await sql`
        INSERT INTO categories (id, name, slug, sort_order, image_url, description, updated_at)
        VALUES (${id}, ${name}, ${cleanStr(c.slug || id, 60)}, ${Number(c.order) || 0}, ${cleanStr(c.image, 500000) || null}, ${cleanStr(c.description, 300)}, now())
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name, slug = EXCLUDED.slug, sort_order = EXCLUDED.sort_order,
          image_url = EXCLUDED.image_url, description = EXCLUDED.description, updated_at = now()
      `;
      catCount++;
    }

    let prodCount = 0;
    for (const p of products) {
      const id = cleanStr(p.id, 60);
      const name = cleanStr(p.name, 120);
      if (!id || !name) continue;
      const price = Math.max(0, Number(p.price) || 0);
      let promo = p.promoPrice === null || p.promoPrice === undefined || p.promoPrice === '' ? null : Number(p.promoPrice);
      if (promo !== null && (!Number.isFinite(promo) || promo <= 0 || promo >= price)) promo = null;
      await sql`
        INSERT INTO products (id, category_id, name, short_description, description, details, price_cents, promo_price_cents, stock, is_new, featured, sold, updated_at)
        VALUES (${id}, ${cleanStr(p.category, 60) || 'vestidos'}, ${name}, ${cleanStr(p.short, 160)}, ${cleanStr(p.description, 6000)}, ${JSON.stringify(Array.isArray(p.details)?p.details:[])}::jsonb,
                ${Math.round(price * 100)}, ${promo === null ? null : Math.round(promo * 100)}, ${Math.max(0, parseInt(p.stock,10) || 0)}, ${!!p.isNew}, ${!!p.featured}, ${!!p.sold}, now())
        ON CONFLICT (id) DO UPDATE SET
          category_id=EXCLUDED.category_id, name=EXCLUDED.name, short_description=EXCLUDED.short_description, description=EXCLUDED.description,
          details=EXCLUDED.details, price_cents=EXCLUDED.price_cents, promo_price_cents=EXCLUDED.promo_price_cents, stock=EXCLUDED.stock,
          is_new=EXCLUDED.is_new, featured=EXCLUDED.featured, sold=EXCLUDED.sold, updated_at=now()
      `;
      await sql`DELETE FROM product_images WHERE product_id = ${id}`;
      const images = Array.isArray(p.images) ? p.images.map(String).filter(Boolean).slice(0, 12) : [];
      for (let i=0;i<images.length;i++) await sql`INSERT INTO product_images (product_id, url, sort_order) VALUES (${id}, ${images[i]}, ${i})`;
      await sql`DELETE FROM product_sizes WHERE product_id = ${id}`;
      const sizes = Array.isArray(p.sizes) ? [...new Set(p.sizes.map((s)=>cleanStr(s,10).toUpperCase()).filter(Boolean))] : [];
      for (let i=0;i<sizes.length;i++) await sql`INSERT INTO product_sizes (product_id, size_label, sort_order) VALUES (${id}, ${sizes[i]}, ${i}) ON CONFLICT DO NOTHING`;
      await sql`DELETE FROM product_colors WHERE product_id = ${id}`;
      const colors = Array.isArray(p.colors) ? p.colors : [];
      for (let i=0;i<colors.length;i++) {
        const nm = cleanStr(colors[i]?.name,40) || 'Cor';
        const hx = cleanStr(colors[i]?.hex,20) || '#DCC5B4';
        await sql`INSERT INTO product_colors (product_id, name, hex, sort_order) VALUES (${id}, ${nm}, ${hx}, ${i})`;
      }
      await sql`INSERT INTO product_stock (product_id, size_label, color_name, qty) VALUES (${id}, '', '', ${Math.max(0, parseInt(p.stock,10)||0)})
                ON CONFLICT (product_id, size_label, color_name) DO UPDATE SET qty=EXCLUDED.qty`;
      prodCount++;
    }

    if (settings) {
      const clean = {};
      for (const [k,v] of Object.entries(settings)) { if (typeof v === 'string') clean[k]=v.trim().slice(0,2000); else if (typeof v==='number'||typeof v==='boolean'||v===null) clean[k]=v; }
      clean.updatedAt = Date.now();
      await sql`INSERT INTO settings (key,value,updated_at) VALUES ('store', ${JSON.stringify(clean)}::jsonb, now())
                ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`;
    }

    return ok({ ok: true, imported: { categories: catCount, products: prodCount, settings: !!settings } });
  } catch (err) {
    console.error('bootstrap error', err);
    const status = err.statusCode || 500;
    return bad(err.message || 'Erro ao importar dados.', status);
  }
}
