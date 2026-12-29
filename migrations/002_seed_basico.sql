-- Seed básico (categorias + configurações) para Marcia Confecções
-- Cole no SQL Editor do Neon se precisar inserir manualmente.

INSERT INTO categories (id, name, slug, sort_order, image_url, description) VALUES
('vestidos','Vestidos','vestidos',1,NULL,'Do midi delicado ao longo de festa.'),
('blusas','Blusas','blusas',2,NULL,'Sedas, alfaiataria e detalhes que elevam.'),
('calcas','Calças','calcas',3,NULL,'Caimento impecável do escritório ao jantar.'),
('conjuntos','Conjuntos','conjuntos',4,NULL,'Combinações prontas, elegância sem esforço.'),
('saias','Saias','saias',5,NULL,'Movimento, leveza e silhuetas femininas.'),
('acessorios','Acessórios','acessorios',6,NULL,'O acabamento dourado de cada look.')
ON CONFLICT (id) DO UPDATE SET
  name=EXCLUDED.name, slug=EXCLUDED.slug, sort_order=EXCLUDED.sort_order, description=EXCLUDED.description, updated_at=now();

INSERT INTO settings (key, value, updated_at)
VALUES ('store', '{
  "storeName":"Marcia Confecções",
  "tagline":"Vista sua melhor versão!",
  "announcement":"Atendimento pessoal pelo WhatsApp · Enviamos para todo o Brasil",
  "whatsapp":"5566984191706",
  "whatsappDisplay":"(66) 98419-1706",
  "instagram":"https://instagram.com",
  "email":"contato@marciaconfeccoes.com.br",
  "city":"Cuiabá · Mato Grosso",
  "address":"Atendimento presencial com hora marcada",
  "hours":"Seg a Sex, 9h às 18h · Sáb, 9h às 13h",
  "shippingNote":"Enviamos para todo o Brasil com embalagem cuidadosa.",
  "about":"A Marcia Confecções nasceu do desejo de vestir mulheres reais com delicadeza e personalidade. Cada peça é escolhida a dedo, pensando em caimento, tecido e naquele detalhe que faz a diferença no seu dia.",
  "heroTitle":"Vista sua melhor versão!",
  "heroText":"Peças femininas com curadoria delicada, do casual ao especial. Atendimento próximo, do primeiro olhar ao último ajuste."
}'::jsonb, now())
ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now();

-- Exemplo de produto (troque os valores)
INSERT INTO products (id, category_id, name, short_description, description, details, price_cents, promo_price_cents, stock, is_new, featured, sold)
VALUES (
  'p-exemplo-001',
  'vestidos',
  'Vestido Exemplo',
  'Descrição curta do produto.',
  'Descrição completa do produto.',
  '["Tecido leve","Modelagem confortável"]'::jsonb,
  15990,
  12990,
  10,
  true,
  false,
  false
)
ON CONFLICT (id) DO UPDATE SET
  category_id=EXCLUDED.category_id, name=EXCLUDED.name, short_description=EXCLUDED.short_description,
  description=EXCLUDED.description, details=EXCLUDED.details, price_cents=EXCLUDED.price_cents,
  promo_price_cents=EXCLUDED.promo_price_cents, stock=EXCLUDED.stock, is_new=EXCLUDED.is_new,
  featured=EXCLUDED.featured, sold=EXCLUDED.sold, updated_at=now();

INSERT INTO product_images (product_id, url, sort_order)
VALUES ('p-exemplo-001', 'https://SEU-LINK-DA-IMAGEM.jpg', 0);

INSERT INTO product_sizes (product_id, size_label, sort_order) VALUES
('p-exemplo-001','P',0),('p-exemplo-001','M',1),('p-exemplo-001','G',2)
ON CONFLICT DO NOTHING;

INSERT INTO product_colors (product_id, name, hex, sort_order) VALUES
('p-exemplo-001','Nude','#DCC5B4',0),('p-exemplo-001','Preto','#2B2421',1);

INSERT INTO product_stock (product_id, size_label, color_name, qty)
VALUES ('p-exemplo-001','','',10)
ON CONFLICT (product_id, size_label, color_name) DO UPDATE SET qty=EXCLUDED.qty;
