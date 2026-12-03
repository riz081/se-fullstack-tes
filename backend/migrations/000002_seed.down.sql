BEGIN;

DELETE FROM stock_movements;
DELETE FROM sales_order_items;
DELETE FROM sales_orders;
DELETE FROM products;

ALTER SEQUENCE stock_movements_id_seq RESTART WITH 1;
ALTER SEQUENCE sales_order_items_id_seq RESTART WITH 1;
ALTER SEQUENCE sales_orders_id_seq RESTART WITH 1;
ALTER SEQUENCE products_id_seq RESTART WITH 1;

COMMIT;
