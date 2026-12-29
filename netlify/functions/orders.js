import { getSql, ok, bad, methodNotAllowed, parseBody } from './_db.js';
import { requireAdmin } from './_auth.js';

function cleanStr(v, max = 300) { return String(v || '').trim().slice(0, max); }
function moneyToCents(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

export async function handler(event) {
  try {
    const sql = getSql();

    if (event.httpMethod === 'GET') {
      await requireAdmin(event);
      const limit = Math.min(200, Math.max(1, parseInt(event.queryStringParameters?.limit || '50', 10) || 50));
      const orders = await sql`
        SELECT o.id, o.customer_name, o.city, o.whatsapp, o.status, o.subtotal_cents, o.discount_cents, o.total_cents, o.notes, o.source, o.created_at,
               COALESCE(json_agg(json_build_object(
                 'product_name', i.product_name,
                 'size', i.size_label,
                 'color', i.color_name,
                 'qty', i.qty,
                 'unit_price_cents', i.unit_price_cents,
                 'line_total_cents', i.line_total_cents
               )) FILTER (WHERE i.id IS NOT NULL), '[]') AS items
        FROM orders o
        LEFT JOIN order_items i ON i.order_id = o.id
        GROUP BY o.id
        ORDER BY o.created_at DESC
        LIMIT ${limit}
      `;
      return ok({ ok: true, orders });
    }

    if (event.httpMethod === 'POST') {
      const body = parseBody(event);
      const customerName = cleanStr(body.customer?.name || body.customer_name || body.name, 120);
      const city = cleanStr(body.customer?.city || body.city, 120);
      const whatsapp = cleanStr(body.customer?.whatsapp || body.whatsapp || body.phone, 40).replace(/\D/g, '');
      const notes = cleanStr(body.customer?.note || body.notes || body.note, 1000);
      const items = Array.isArray(body.items) ? body.items : [];
      if (!items.length) return bad('Pedido sem itens.');

      // upsert simples de cliente (por nome+whatsapp quando houver)
      let customerId = null;
      if (customerName || whatsapp) {
        if (whatsapp) {
          const found = await sql`SELECT id FROM customers WHERE phone = ${whatsapp} ORDER BY id DESC LIMIT 1`;
          if (found.length) {
            customerId = found[0].id;
            await sql`UPDATE customers SET name=${customerName || 'Cliente'}, city=${city}, notes=${notes}, updated_at=now() WHERE id=${customerId}`;
          }
        }
        if (!customerId) {
          const ins = await sql`INSERT INTO customers (name, phone, city, notes) VALUES (${customerName || 'Cliente'}, ${whatsapp || null}, ${city || null}, ${notes || null}) RETURNING id`;
          customerId = ins[0]?.id || null;
        }
      }

      const normItems = items.map((it) => {
        const qty = Math.max(1, Math.min(99, parseInt(it.qty, 10) || 1));
        const unit = moneyToCents(it.unitPrice ?? it.price ?? 0);
        return {
          product_id: cleanStr(it.productId || it.id || '', 60) || null,
          product_name: cleanStr(it.name || it.product_name || 'Produto', 160),
          size_label: cleanStr(it.size || it.size_label, 20),
          color_name: cleanStr(it.color || it.color_name, 40),
          color_hex: cleanStr(it.hex || it.color_hex, 20),
          unit_price_cents: unit,
          qty,
          line_total_cents: unit * qty,
        };
      });

      const subtotal = normItems.reduce((s, it) => s + it.line_total_cents, 0);
      const discount = Math.max(0, moneyToCents(body.discount || 0));
      const total = Math.max(0, subtotal - discount);

      const orderRows = await sql`
        INSERT INTO orders (customer_id, customer_name, city, whatsapp, status, subtotal_cents, discount_cents, total_cents, notes, source)
        VALUES (${customerId}, ${customerName}, ${city}, ${whatsapp}, ${cleanStr(body.status || 'novo', 30)}, ${subtotal}, ${discount}, ${total}, ${notes}, ${cleanStr(body.source || 'site_whatsapp', 40)})
        RETURNING id, created_at
      `;
      const orderId = orderRows[0].id;

      for (const it of normItems) {
        await sql`
          INSERT INTO order_items (order_id, product_id, product_name, size_label, color_name, color_hex, unit_price_cents, qty, line_total_cents)
          VALUES (${orderId}, ${it.product_id}, ${it.product_name}, ${it.size_label}, ${it.color_name}, ${it.color_hex}, ${it.unit_price_cents}, ${it.qty}, ${it.line_total_cents})
        `;
      }

      return ok({ ok: true, order: { id: orderId, created_at: orderRows[0].created_at, total_cents: total } }, 201);
    }

    return methodNotAllowed('GET, POST');
  } catch (err) {
    console.error('orders error', err);
    const status = err.statusCode || 500;
    return bad(err.message || 'Erro ao registrar pedido.', status);
  }
}
