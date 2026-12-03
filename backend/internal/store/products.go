package store

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/riz081/se-fullstack-tes/backend/internal/domain"
)

func (s *Store) ListProducts(ctx context.Context, search string, page, limit int) ([]domain.Product, int, error) {
	if page < 1 {
		page = 1
	}
	if limit < 1 {
		limit = 10
	}
	if limit > 100 {
		limit = 100
	}
	offset := (page - 1) * limit

	searchPattern := "%" + strings.TrimSpace(search) + "%"

	var total int
	countQuery := `
		SELECT COUNT(*)
		FROM products
		WHERE sku ILIKE $1 OR name ILIKE $1
	`
	if err := s.Pool.QueryRow(ctx, countQuery, searchPattern).Scan(&total); err != nil {
		return nil, 0, fmt.Errorf("count products: %w", err)
	}

	listQuery := `
		SELECT 
			p.id, p.sku, p.name, p.price, p.stock, p.is_active, p.created_at,
			MAX(sm.created_at) AS last_movement_at
		FROM products p
		LEFT JOIN stock_movements sm ON sm.product_id = p.id
		WHERE p.sku ILIKE $1 OR p.name ILIKE $1
		GROUP BY p.id
		ORDER BY p.created_at DESC, p.id DESC
		LIMIT $2 OFFSET $3
	`
	rows, err := s.Pool.Query(ctx, listQuery, searchPattern, limit, offset)
	if err != nil {
		return nil, 0, fmt.Errorf("query products: %w", err)
	}
	defer rows.Close()

	products := make([]domain.Product, 0)
	for rows.Next() {
		var p domain.Product
		if err := rows.Scan(
			&p.ID, &p.SKU, &p.Name, &p.Price, &p.Stock, &p.IsActive, &p.CreatedAt, &p.LastMovementAt,
		); err != nil {
			return nil, 0, fmt.Errorf("scan product: %w", err)
		}
		products = append(products, p)
	}
	if err := rows.Err(); err != nil {
		return nil, 0, fmt.Errorf("rows error: %w", err)
	}

	return products, total, nil
}

func (s *Store) CreateProduct(ctx context.Context, input domain.CreateProductInput) (domain.Product, error) {
	isActive := true
	if input.IsActive != nil {
		isActive = *input.IsActive
	}

	query := `
		INSERT INTO products (sku, name, price, stock, is_active)
		VALUES ($1, $2, $3, 0, $4)
		RETURNING id, sku, name, price, stock, is_active, created_at
	`

	var p domain.Product
	err := s.Pool.QueryRow(ctx, query, input.SKU, input.Name, *input.Price, isActive).Scan(
		&p.ID, &p.SKU, &p.Name, &p.Price, &p.Stock, &p.IsActive, &p.CreatedAt,
	)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return domain.Product{}, domain.ErrSKUAlreadyExists
		}
		return domain.Product{}, fmt.Errorf("insert product: %w", err)
	}

	p.LastMovementAt = nil
	return p, nil
}

func (s *Store) UpdateProduct(ctx context.Context, id int64, input domain.UpdateProductInput) (domain.Product, error) {
	query := `
		UPDATE products
		SET sku = $1, name = $2, price = $3, is_active = $4
		WHERE id = $5
		RETURNING id, sku, name, price, stock, is_active, created_at,
			(SELECT MAX(created_at) FROM stock_movements WHERE product_id = products.id)
	`

	var p domain.Product
	err := s.Pool.QueryRow(ctx, query, input.SKU, input.Name, *input.Price, *input.IsActive, id).Scan(
		&p.ID, &p.SKU, &p.Name, &p.Price, &p.Stock, &p.IsActive, &p.CreatedAt, &p.LastMovementAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.Product{}, domain.ErrProductNotFound
		}
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return domain.Product{}, domain.ErrSKUAlreadyExists
		}
		return domain.Product{}, fmt.Errorf("update product: %w", err)
	}

	return p, nil
}

func (s *Store) DeleteProduct(ctx context.Context, id int64) error {
	tx, err := s.Pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin tx: %w", err)
	}
	defer tx.Rollback(ctx)

	var lockedID int64
	if err := tx.QueryRow(ctx, `SELECT id FROM products WHERE id = $1 FOR UPDATE`, id).Scan(&lockedID); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.ErrProductNotFound
		}
		return fmt.Errorf("lock product: %w", err)
	}

	var hasHistory bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM stock_movements WHERE product_id = $1)`, id).Scan(&hasHistory); err != nil {
		return fmt.Errorf("check history: %w", err)
	}
	if hasHistory {
		return domain.ErrProductHasHistory
	}

	if _, err := tx.Exec(ctx, `DELETE FROM products WHERE id = $1`, id); err != nil {
		return fmt.Errorf("delete product: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit tx: %w", err)
	}
	return nil
}
