package store

import (
	"context"
	"errors"
	"fmt"
	"testing"
	"time"

	"github.com/riz081/se-fullstack-tes/backend/internal/domain"
)

func TestCreateOrder_InsufficientOrderAtomic(t *testing.T) {
	s := setupTestStore(t)
	ctx := context.Background()

	prodA := createTestProduct(t, s, 5000, 10)
	prodB := createTestProduct(t, s, 5000, 1)

	customer := fmt.Sprintf("Test Atomic %d", time.Now().UnixNano())
	cleanupTestOrdersByCustomer(t, s, customer)

	_, err := s.CreateOrder(ctx, domain.CreateOrderInput{
		Customer: customer,
		Items: []domain.CreateOrderItemInput{
			{SKU: prodA.SKU, Qty: 3},
			{SKU: prodB.SKU, Qty: 2},
		},
	})

	var stockErr *domain.InsufficientStockError
	if !errors.As(err, &stockErr) {
		t.Fatalf("expected InsufficientStockError, got: %v", err)
	}
	if stockErr.SKU != prodB.SKU {
		t.Errorf("expected failed SKU %s, got %s", prodB.SKU, stockErr.SKU)
	}
	if stockErr.Available != 1 {
		t.Errorf("expected available = 1, got %d", stockErr.Available)
	}

	var stockA, stockB int
	_ = s.Pool.QueryRow(ctx, `SELECT stock FROM products WHERE id = $1`, prodA.ID).Scan(&stockA)
	_ = s.Pool.QueryRow(ctx, `SELECT stock FROM products WHERE id = $1`, prodB.ID).Scan(&stockB)
	if stockA != 10 {
		t.Errorf("expected Product A stock = 10, got %d", stockA)
	}
	if stockB != 1 {
		t.Errorf("expected Product B stock = 1, got %d", stockB)
	}

	var orderCount int
	if err := s.Pool.QueryRow(ctx,
		`SELECT COUNT(*) FROM sales_orders WHERE customer = $1`,
		customer,
	).Scan(&orderCount); err != nil {
		t.Fatalf("count sales_orders: %v", err)
	}

	if orderCount != 0 {
		t.Errorf("expected 0 sales_orders, got %d", orderCount)
	}

	var itemCount int
	if err := s.Pool.QueryRow(ctx, `SELECT COUNT(*) FROM sales_order_items WHERE sku IN ($1, $2)`, prodA.SKU, prodB.SKU).Scan(&itemCount); err != nil {
		t.Fatalf("count sales_order_items: %v", err)
	}
	if itemCount != 0 {
		t.Errorf("expected 0 sales_order_items, got %d", itemCount)
	}

	var moveCount int
	_ = s.Pool.QueryRow(ctx, `SELECT COUNT(*) FROM stock_movements WHERE product_id IN ($1, $2)`, prodA.ID, prodB.ID).Scan(&moveCount)
	if moveCount != 0 {
		t.Errorf("expected 0 stock_movements, got %d", moveCount)
	}
}

func TestCreateOrder_HappyOrder(t *testing.T) {
	s := setupTestStore(t)
	ctx := context.Background()

	prod := createTestProduct(t, s, 5000, 10)

	customer := fmt.Sprintf("Test Happy %d", time.Now().UnixNano())
	cleanupTestOrdersByCustomer(t, s, customer)

	order, err := s.CreateOrder(ctx, domain.CreateOrderInput{
		Customer: customer,
		Items: []domain.CreateOrderItemInput{
			{SKU: prod.SKU, Qty: 2},
		},
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	if order.Total != 10000 {
		t.Errorf("expected order total = 10000, got %d", order.Total)
	}
	if len(order.Items) != 1 {
		t.Fatalf("expected 1 order item, got %d", len(order.Items))
	}
	if order.Items[0].UnitPrice != 5000 {
		t.Errorf("expected unit_price = 5000, got %d", order.Items[0].UnitPrice)
	}

	var dbStock int
	_ = s.Pool.QueryRow(ctx, `SELECT stock FROM products WHERE id = $1`, prod.ID).Scan(&dbStock)
	if dbStock != 8 {
		t.Errorf("expected final stock = 8, got %d", dbStock)
	}

	movements, err := s.ListMovements(ctx, prod.ID)
	if err != nil {
		t.Fatalf("list movements: %v", err)
	}
	if len(movements) != 1 {
		t.Fatalf("expected 1 movement, got %d", len(movements))
	}
	if movements[0].Type != "out" || movements[0].Qty != 2 {
		t.Errorf("expected movement out qty 2, got type=%s qty=%d", movements[0].Type, movements[0].Qty)
	}
}
