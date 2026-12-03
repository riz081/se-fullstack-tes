package httpapi

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"

	"github.com/riz081/se-fullstack-tes/backend/internal/domain"
	"github.com/riz081/se-fullstack-tes/backend/internal/store"
)

type OrderHandler struct {
	store *store.Store
}

func NewOrderHandler(s *store.Store) *OrderHandler {
	return &OrderHandler{store: s}
}

func (h *OrderHandler) Create(w http.ResponseWriter, r *http.Request) {
	var input domain.CreateOrderInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		WriteError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid JSON payload")
		return
	}

	var details []string

	input.Customer = strings.TrimSpace(input.Customer)
	if input.Customer == "" {
		details = append(details, "customer is required")
	}

	if len(input.Items) == 0 {
		details = append(details, "items must not be empty")
	}

	seenSKUs := make(map[string]bool)
	for i := range input.Items {
		sku := strings.TrimSpace(input.Items[i].SKU)
		input.Items[i].SKU = sku

		if sku == "" {
			details = append(details, fmt.Sprintf("items[%d].sku is required", i))
		} else {
			if seenSKUs[sku] {
				details = append(details, fmt.Sprintf("duplicate sku: %s", sku))
			}
			seenSKUs[sku] = true
		}

		if input.Items[i].Qty <= 0 {
			details = append(details, fmt.Sprintf("items[%d].qty must be greater than 0", i))
		}
	}

	if len(details) > 0 {
		WriteErrorDetail(w, http.StatusBadRequest, ErrorDetail{
			Code:    "VALIDATION_ERROR",
			Message: "Order validation failed",
			Details: details,
		})
		return
	}

	order, err := h.store.CreateOrder(r.Context(), input)
	if err != nil {
		var unknownErr *domain.UnknownSKUError
		var stockErr *domain.InsufficientStockError

		switch {
		case errors.As(err, &unknownErr):
			WriteErrorDetail(w, http.StatusBadRequest, ErrorDetail{
				Code:    "UNKNOWN_SKU",
				Message: fmt.Sprintf("Unknown SKU: %s", unknownErr.SKU),
				SKU:     unknownErr.SKU,
			})
		case errors.As(err, &stockErr):
			avail := stockErr.Available
			WriteErrorDetail(w, http.StatusConflict, ErrorDetail{
				Code:      "INSUFFICIENT_STOCK",
				Message:   "Insufficient stock",
				SKU:       stockErr.SKU,
				Available: &avail,
			})
		default:
			WriteError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Internal server error")
		}
		return
	}

	WriteJSON(w, http.StatusCreated, order)
}

func (h *OrderHandler) Get(w http.ResponseWriter, r *http.Request) {
	id, err := parseIDParam(r)
	if err != nil {
		WriteError(w, http.StatusBadRequest, "INVALID_ID", "Invalid order ID")
		return
	}

	order, err := h.store.GetOrder(r.Context(), id)
	if err != nil {
		if errors.Is(err, domain.ErrOrderNotFound) {
			WriteError(w, http.StatusNotFound, "NOT_FOUND", "Order not found")
			return
		}
		WriteError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Internal server error")
		return
	}

	WriteJSON(w, http.StatusOK, order)
}

func (h *OrderHandler) Cancel(w http.ResponseWriter, r *http.Request) {
	id, err := parseIDParam(r)
	if err != nil {
		WriteError(w, http.StatusBadRequest, "INVALID_ID", "Invalid order ID")
		return
	}

	order, err := h.store.CancelOrder(r.Context(), id)
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrOrderNotFound):
			WriteError(w, http.StatusNotFound, "NOT_FOUND", "Order not found")
		case errors.Is(err, domain.ErrOrderAlreadyCancelled):
			WriteError(w, http.StatusConflict, "ORDER_ALREADY_CANCELLED", "Order is already cancelled")
		default:
			WriteError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Internal server error")
		}
		return
	}

	WriteJSON(w, http.StatusOK, order)
}
