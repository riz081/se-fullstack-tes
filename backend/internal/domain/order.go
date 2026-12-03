package domain

import "time"

type CreateOrderItemInput struct {
	SKU string `json:"sku"`
	Qty int    `json:"qty"`
}

type CreateOrderInput struct {
	Customer string                 `json:"customer"`
	Items    []CreateOrderItemInput `json:"items"`
}

type SalesOrderItem struct {
	ID        int64  `json:"id"`
	OrderID   int64  `json:"order_id"`
	SKU       string `json:"sku"`
	Qty       int    `json:"qty"`
	UnitPrice int64  `json:"unit_price"`
}

type SalesOrder struct {
	ID          int64            `json:"id"`
	Customer    string           `json:"customer"`
	Status      string           `json:"status"`
	Total       int64            `json:"total"`
	CreatedAt   time.Time        `json:"created_at"`
	CancelledAt *time.Time       `json:"cancelled_at"`
	Items       []SalesOrderItem `json:"items"`
}
