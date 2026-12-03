package domain

import "errors"

var (
	ErrProductNotFound   = errors.New("Product not found")
	ErrSKUAlreadyExists  = errors.New("SKU already exists")
	ErrProductHasHistory = errors.New("Product has history")
)
