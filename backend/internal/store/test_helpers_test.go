package store

import (
	"context"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/riz081/se-fullstack-tes/backend/internal/domain"
)

func setupTestStore(t *testing.T) *Store {
	t.Helper()

	dbURL := os.Getenv("TEST_DATABASE_URL")
	if dbURL == "" {
		t.Skip("TEST_DATABASE_URL is not set; skipping integration test")
	}

	ctx := context.Background()
	s, err := NewPostgresStore(ctx, dbURL)
	if err != nil {
		t.Fatalf("failed to connect test database: %v", err)
	}

	t.Cleanup(func() {
		s.Pool.Close()
	})

	return s
}

func createTestProduct(t *testing.T, s *Store, price int64, stock int) domain.Product {
	t.Helper()

	ctx := context.Background()
	sku := fmt.Sprintf("TEST-%d", time.Now().UnixNano())
	name := "Test Product " + sku

	var p domain.Product
	err := s.Pool.QueryRow(ctx, `
		INSERT INTO products (sku, name, price, stock, is_active)
		VALUES ($1, $2, $3, $4, TRUE)
		RETURNING id, sku, name, price, stock, is_active, created_at
	`, sku, name, price, stock).Scan(
		&p.ID, &p.SKU, &p.Name, &p.Price, &p.Stock, &p.IsActive, &p.CreatedAt,
	)
	if err != nil {
		t.Fatalf("failed to create test product fixture: %v", err)
	}

	t.Cleanup(func() {
		cleanupCtx := context.Background()
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM stock_movements WHERE product_id = $1`, p.ID)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM sales_order_items WHERE sku = $1`, p.SKU)
		_, _ = s.Pool.Exec(cleanupCtx, `DELETE FROM products WHERE id = $1`, p.ID)
	})

	return p
}

func cleanupTestOrdersByCustomer(t *testing.T, s *Store, customer string) {
	t.Helper()

	t.Cleanup(func() {
		ctx := context.Background()
		_, _ = s.Pool.Exec(ctx, `
			DELETE FROM sales_order_items
			WHERE order_id IN (SELECT id FROM sales_orders WHERE customer = $1)
		`, customer)
		_, _ = s.Pool.Exec(ctx, `DELETE FROM sales_orders WHERE customer = $1`, customer)
	})
}
