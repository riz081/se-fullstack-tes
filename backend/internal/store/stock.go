package store

import (
	"context"
	"errors"
	"fmt"

	"github.com/riz081/se-fullstack-tes/backend/internal/domain"

	"github.com/jackc/pgx/v5"
)

func (s *Store) AdjustStock(ctx context.Context, productID int64, input domain.StockAdjustmentInput) (domain.StockMovement, int, error) {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return domain.StockMovement{}, 0, fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var currentStock int
	err = tx.QueryRow(ctx, `SELECT stock FROM products WHERE id = $1 FOR UPDATE`, productID).Scan(&currentStock)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.StockMovement{}, 0, domain.ErrProductNotFound
		}
		return domain.StockMovement{}, 0, fmt.Errorf("lock product: %w", err)
	}

	if input.Type == "out" && currentStock < input.Qty {
		return domain.StockMovement{}, 0, &domain.InsufficientStockError{
			Available: currentStock,
		}
	}

	newStock := currentStock + input.Qty
	if input.Type == "out" {
		newStock = currentStock - input.Qty
	}

	if _, err := tx.Exec(ctx, `UPDATE products SET stock = $1 WHERE id = $2`, newStock, productID); err != nil {
		return domain.StockMovement{}, 0, fmt.Errorf("update stock: %w", err)
	}

	var notePtr *string
	if input.Note != "" {
		notePtr = &input.Note
	}

	var movement domain.StockMovement
	insertQuery := `
		INSERT INTO stock_movements (product_id, type, qty, note)
		VALUES ($1, $2, $3, $4)
		RETURNING id, product_id, type, qty, note, created_at
	`
	err = tx.QueryRow(ctx, insertQuery, productID, input.Type, input.Qty, notePtr).Scan(
		&movement.ID, &movement.ProductID, &movement.Type, &movement.Qty, &movement.Note, &movement.CreatedAt,
	)
	if err != nil {
		return domain.StockMovement{}, 0, fmt.Errorf("insert movement: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return domain.StockMovement{}, 0, fmt.Errorf("commit tx: %w", err)
	}

	return movement, newStock, nil
}

func (s *Store) ListMovements(ctx context.Context, productID int64) ([]domain.StockMovement, error) {
	var exists bool
	if err := s.Pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM products WHERE id = $1)`, productID).Scan(&exists); err != nil {
		return nil, fmt.Errorf("check product exists: %w", err)
	}
	if !exists {
		return nil, domain.ErrProductNotFound
	}

	query := `
		SELECT id, product_id, type, qty, note, created_at
		FROM stock_movements
		WHERE product_id = $1
		ORDER BY created_at DESC, id DESC
	`
	rows, err := s.Pool.Query(ctx, query, productID)
	if err != nil {
		return nil, fmt.Errorf("query movements: %w", err)
	}
	defer rows.Close()

	movements := make([]domain.StockMovement, 0)
	for rows.Next() {
		var m domain.StockMovement
		if err := rows.Scan(&m.ID, &m.ProductID, &m.Type, &m.Qty, &m.Note, &m.CreatedAt); err != nil {
			return nil, fmt.Errorf("scan movement: %w", err)
		}
		movements = append(movements, m)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("rows error: %w", err)
	}

	return movements, nil
}
