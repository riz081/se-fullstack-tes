package store

import (
	"context"
	"errors"
	"testing"

	"github.com/riz081/se-fullstack-tes/backend/internal/domain"
)

func TestAdjustStock_InsufficientWritesNothing(t *testing.T) {
	s := setupTestStore(t)
	ctx := context.Background()

	prod := createTestProduct(t, s, 1000, 2)

	_, _, err := s.AdjustStock(ctx, prod.ID, domain.StockAdjustmentInput{
		Type: "out",
		Qty:  3,
		Note: "Should fail",
	})

	var stockErr *domain.InsufficientStockError
	if !errors.As(err, &stockErr) {
		t.Fatalf("expected InsufficientStockError, got: %v", err)
	}
	if stockErr.Available != 2 {
		t.Errorf("expected available = 2, got %d", stockErr.Available)
	}

	var dbStock int
	if err := s.Pool.QueryRow(ctx, `SELECT stock FROM products WHERE id = $1`, prod.ID).Scan(&dbStock); err != nil {
		t.Fatalf("query product stock: %v", err)
	}
	if dbStock != 2 {
		t.Errorf("expected db stock = 2, got %d", dbStock)
	}

	var movementCount int
	if err := s.Pool.QueryRow(ctx, `SELECT COUNT(*) FROM stock_movements WHERE product_id = $1`, prod.ID).Scan(&movementCount); err != nil {
		t.Fatalf("count stock movements: %v", err)
	}
	if movementCount != 0 {
		t.Errorf("expected 0 movements, got %d", movementCount)
	}
}

func TestAdjustStock_HappyPath(t *testing.T) {
	s := setupTestStore(t)
	ctx := context.Background()

	prod := createTestProduct(t, s, 1000, 10)

	movement, returnedStock, err := s.AdjustStock(ctx, prod.ID, domain.StockAdjustmentInput{
		Type: "out",
		Qty:  3,
		Note: "Valid deduction",
	})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if returnedStock != 7 {
		t.Errorf("expected returned stock = 7, got %d", returnedStock)
	}

	var dbStock int
	if err := s.Pool.QueryRow(ctx, `SELECT stock FROM products WHERE id = $1`, prod.ID).Scan(&dbStock); err != nil {
		t.Fatalf("query product stock: %v", err)
	}
	if dbStock != 7 {
		t.Errorf("expected db stock = 7, got %d", dbStock)
	}

	movements, err := s.ListMovements(ctx, prod.ID)
	if err != nil {
		t.Fatalf("list movements: %v", err)
	}
	if len(movements) != 1 {
		t.Fatalf("expected 1 movement, got %d", len(movements))
	}
	if movements[0].ID != movement.ID || movements[0].Type != "out" || movements[0].Qty != 3 {
		t.Errorf("unexpected movement data: %+v", movements[0])
	}
}
