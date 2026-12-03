package store

import (
	"context"
	"errors"
	"fmt"
	"sort"

	"github.com/riz081/se-fullstack-tes/backend/internal/domain"

	"github.com/jackc/pgx/v5"
)

type lockedProduct struct {
	ID    int64
	SKU   string
	Price int64
	Stock int
}

func (s *Store) CreateOrder(ctx context.Context, input domain.CreateOrderInput) (domain.SalesOrder, error) {
	items := make([]domain.CreateOrderItemInput, len(input.Items))
	copy(items, input.Items)
	sort.Slice(items, func(i, j int) bool {
		return items[i].SKU < items[j].SKU
	})

	skus := make([]string, len(items))
	for i, item := range items {
		skus[i] = item.SKU
	}

	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return domain.SalesOrder{}, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	rows, err := tx.Query(ctx, `
		SELECT id, sku, price, stock
		FROM products
		WHERE sku = ANY($1)
		ORDER BY sku ASC
		FOR UPDATE
	`, skus)
	if err != nil {
		return domain.SalesOrder{}, fmt.Errorf("lock products: %w", err)
	}

	productMap := make(map[string]lockedProduct, len(items))
	for rows.Next() {
		var p lockedProduct
		if err := rows.Scan(&p.ID, &p.SKU, &p.Price, &p.Stock); err != nil {
			rows.Close()
			return domain.SalesOrder{}, fmt.Errorf("scan locked product: %w", err)
		}
		productMap[p.SKU] = p
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return domain.SalesOrder{}, fmt.Errorf("rows error: %w", err)
	}
	rows.Close()

	var total int64
	for _, item := range items {
		prod, exists := productMap[item.SKU]
		if !exists {
			return domain.SalesOrder{}, &domain.UnknownSKUError{SKU: item.SKU}
		}
		if prod.Stock < item.Qty {
			return domain.SalesOrder{}, &domain.InsufficientStockError{
				SKU:       item.SKU,
				Available: prod.Stock,
			}
		}
		total += prod.Price * int64(item.Qty)
	}

	var order domain.SalesOrder
	err = tx.QueryRow(ctx, `
		INSERT INTO sales_orders (customer, status, total)
		VALUES ($1, 'CREATED', $2)
		RETURNING id, customer, status, total, created_at, cancelled_at
	`, input.Customer, total).Scan(
		&order.ID, &order.Customer, &order.Status, &order.Total, &order.CreatedAt, &order.CancelledAt,
	)
	if err != nil {
		return domain.SalesOrder{}, fmt.Errorf("insert sales_order: %w", err)
	}

	order.Items = make([]domain.SalesOrderItem, 0, len(items))
	note := fmt.Sprintf("Sales Order #%d", order.ID)

	for _, item := range items {
		prod := productMap[item.SKU]

		var orderItem domain.SalesOrderItem
		err = tx.QueryRow(ctx, `
			INSERT INTO sales_order_items (order_id, sku, qty, unit_price)
			VALUES ($1, $2, $3, $4)
			RETURNING id, order_id, sku, qty, unit_price
		`, order.ID, item.SKU, item.Qty, prod.Price).Scan(
			&orderItem.ID, &orderItem.OrderID, &orderItem.SKU, &orderItem.Qty, &orderItem.UnitPrice,
		)
		if err != nil {
			return domain.SalesOrder{}, fmt.Errorf("insert order item: %w", err)
		}
		order.Items = append(order.Items, orderItem)

		if _, err := tx.Exec(ctx, `
			UPDATE products SET stock = stock - $1 WHERE id = $2
		`, item.Qty, prod.ID); err != nil {
			return domain.SalesOrder{}, fmt.Errorf("decrement product stock: %w", err)
		}

		if _, err := tx.Exec(ctx, `
			INSERT INTO stock_movements (product_id, type, qty, note)
			VALUES ($1, 'out', $2, $3)
		`, prod.ID, item.Qty, note); err != nil {
			return domain.SalesOrder{}, fmt.Errorf("insert out movement: %w", err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return domain.SalesOrder{}, fmt.Errorf("commit tx: %w", err)
	}

	return order, nil
}

func (s *Store) GetOrder(ctx context.Context, id int64) (domain.SalesOrder, error) {
	var order domain.SalesOrder
	err := s.Pool.QueryRow(ctx, `
		SELECT id, customer, status, total, created_at, cancelled_at
		FROM sales_orders
		WHERE id = $1
	`, id).Scan(
		&order.ID, &order.Customer, &order.Status, &order.Total, &order.CreatedAt, &order.CancelledAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.SalesOrder{}, domain.ErrOrderNotFound
		}
		return domain.SalesOrder{}, fmt.Errorf("query order: %w", err)
	}

	rows, err := s.Pool.Query(ctx, `
		SELECT id, order_id, sku, qty, unit_price
		FROM sales_order_items
		WHERE order_id = $1
		ORDER BY id ASC
	`, id)
	if err != nil {
		return domain.SalesOrder{}, fmt.Errorf("query order items: %w", err)
	}
	defer rows.Close()

	order.Items = make([]domain.SalesOrderItem, 0)
	for rows.Next() {
		var item domain.SalesOrderItem
		if err := rows.Scan(&item.ID, &item.OrderID, &item.SKU, &item.Qty, &item.UnitPrice); err != nil {
			return domain.SalesOrder{}, fmt.Errorf("scan order item: %w", err)
		}
		order.Items = append(order.Items, item)
	}
	if err := rows.Err(); err != nil {
		return domain.SalesOrder{}, fmt.Errorf("rows error: %w", err)
	}

	return order, nil
}

func (s *Store) CancelOrder(ctx context.Context, id int64) (domain.SalesOrder, error) {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return domain.SalesOrder{}, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var order domain.SalesOrder
	err = tx.QueryRow(ctx, `
		SELECT id, customer, status, total, created_at, cancelled_at
		FROM sales_orders
		WHERE id = $1
		FOR UPDATE
	`, id).Scan(
		&order.ID, &order.Customer, &order.Status, &order.Total, &order.CreatedAt, &order.CancelledAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.SalesOrder{}, domain.ErrOrderNotFound
		}
		return domain.SalesOrder{}, fmt.Errorf("lock order: %w", err)
	}

	if order.Status == "CANCELLED" {
		return domain.SalesOrder{}, domain.ErrOrderAlreadyCancelled
	}

	type cancelItem struct {
		item      domain.SalesOrderItem
		productID int64
	}

	rows, err := tx.Query(ctx, `
		SELECT soi.id, soi.order_id, soi.sku, soi.qty, soi.unit_price, p.id
		FROM sales_order_items soi
		JOIN products p ON p.sku = soi.sku
		WHERE soi.order_id = $1
		ORDER BY soi.sku ASC
		FOR UPDATE OF p
	`, id)
	if err != nil {
		return domain.SalesOrder{}, fmt.Errorf("lock order items & products: %w", err)
	}

	var cancelItems []cancelItem
	for rows.Next() {
		var ci cancelItem
		if err := rows.Scan(
			&ci.item.ID, &ci.item.OrderID, &ci.item.SKU, &ci.item.Qty, &ci.item.UnitPrice, &ci.productID,
		); err != nil {
			rows.Close()
			return domain.SalesOrder{}, fmt.Errorf("scan cancel item: %w", err)
		}
		cancelItems = append(cancelItems, ci)
	}
	if err := rows.Err(); err != nil {
		rows.Close()
		return domain.SalesOrder{}, fmt.Errorf("rows error: %w", err)
	}
	rows.Close()

	note := fmt.Sprintf("Cancel Sales Order #%d", order.ID)
	order.Items = make([]domain.SalesOrderItem, 0, len(cancelItems))

	for _, ci := range cancelItems {
		if _, err := tx.Exec(ctx, `
			UPDATE products SET stock = stock + $1 WHERE id = $2
		`, ci.item.Qty, ci.productID); err != nil {
			return domain.SalesOrder{}, fmt.Errorf("restore product stock: %w", err)
		}

		if _, err := tx.Exec(ctx, `
			INSERT INTO stock_movements (product_id, type, qty, note)
			VALUES ($1, 'in', $2, $3)
		`, ci.productID, ci.item.Qty, note); err != nil {
			return domain.SalesOrder{}, fmt.Errorf("insert in movement: %w", err)
		}

		order.Items = append(order.Items, ci.item)
	}

	err = tx.QueryRow(ctx, `
		UPDATE sales_orders
		SET status = 'CANCELLED', cancelled_at = now()
		WHERE id = $1
		RETURNING status, cancelled_at
	`, id).Scan(&order.Status, &order.CancelledAt)
	if err != nil {
		return domain.SalesOrder{}, fmt.Errorf("update order status: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return domain.SalesOrder{}, fmt.Errorf("commit tx: %w", err)
	}

	sort.Slice(order.Items, func(i, j int) bool {
		return order.Items[i].ID < order.Items[j].ID
	})

	return order, nil
}
