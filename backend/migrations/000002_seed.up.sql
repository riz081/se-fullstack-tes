BEGIN;

INSERT INTO products (sku, name, price, stock, is_active) VALUES
('SKU-001', 'Kopi Arabika Gayo 250g', 85000, 18, TRUE),
('SKU-002', 'Kopi Robusta Lampung 250g', 65000, 25, TRUE),
('SKU-003', 'Matcha Powder Ceremonial 50g', 150000, 7, TRUE),
('SKU-004', 'Gula Aren Cair 1L', 45000, 30, TRUE),
('SKU-005', 'Susu Oat Barista 1L', 52000, 9, TRUE),
('SKU-006', 'Sirup Vanilla 750ml', 110000, 15, TRUE),
('SKU-007', 'Sirup Caramel 750ml', 110000, 5, TRUE),
('SKU-008', 'Paper Cup 8oz (50 pcs)', 35000, 40, TRUE),
('SKU-009', 'French Press 600ml', 180000, 8, TRUE),
('SKU-010', 'V60 Dripper Ceramic', 120000, 12, TRUE),
('SKU-011', 'Tumbler Stainless 500ml', 95000, 0, FALSE),
('SKU-012', 'Tote Bag Canvas', 40000, 14, FALSE);           

INSERT INTO stock_movements (product_id, type, qty, note) VALUES
((SELECT id FROM products WHERE sku = 'SKU-001'), 'in', 20, 'Opening stock'),
((SELECT id FROM products WHERE sku = 'SKU-002'), 'in', 25, 'Opening stock'),
((SELECT id FROM products WHERE sku = 'SKU-003'), 'in', 10, 'Opening stock'),
((SELECT id FROM products WHERE sku = 'SKU-004'), 'in', 30, 'Opening stock'),
((SELECT id FROM products WHERE sku = 'SKU-005'), 'in', 10, 'Opening stock'),
((SELECT id FROM products WHERE sku = 'SKU-006'), 'in', 15, 'Opening stock'),
((SELECT id FROM products WHERE sku = 'SKU-007'), 'in', 5, 'Opening stock'),
((SELECT id FROM products WHERE sku = 'SKU-008'), 'in', 40, 'Opening stock'),
((SELECT id FROM products WHERE sku = 'SKU-009'), 'in', 8, 'Opening stock'),
((SELECT id FROM products WHERE sku = 'SKU-010'), 'in', 12, 'Opening stock'),
((SELECT id FROM products WHERE sku = 'SKU-012'), 'in', 14, 'Opening stock');

INSERT INTO sales_orders (customer, status, total) VALUES
('Budi Santoso', 'CREATED', 222000),
('Siti Aminah', 'CREATED', 450000);

INSERT INTO sales_order_items (order_id, sku, qty, unit_price) VALUES
(1, 'SKU-001', 2, 85000),
(1, 'SKU-005', 1, 52000),
(2, 'SKU-003', 3, 150000);

INSERT INTO stock_movements (product_id, type, qty, note) VALUES
((SELECT id FROM products WHERE sku = 'SKU-001'), 'out', 2, 'Sales Order #1'),
((SELECT id FROM products WHERE sku = 'SKU-005'), 'out', 1, 'Sales Order #1'),
((SELECT id FROM products WHERE sku = 'SKU-003'), 'out', 3, 'Sales Order #2');

COMMIT;
