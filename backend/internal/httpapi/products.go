package httpapi

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/riz081/se-fullstack-tes/backend/internal/domain"
	"github.com/riz081/se-fullstack-tes/backend/internal/store"

	"github.com/go-chi/chi/v5"
)

type ProductHandler struct {
	store *store.Store
}

func NewProductHandler(s *store.Store) *ProductHandler {
	return &ProductHandler{store: s}
}

type ProductListResponse struct {
	Data  []domain.Product `json:"data"`
	Page  int              `json:"page"`
	Limit int              `json:"limit"`
	Total int              `json:"total"`
}

func (h *ProductHandler) List(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	search := q.Get("search")

	page := 1
	if pStr := q.Get("page"); pStr != "" {
		p, err := strconv.Atoi(pStr)
		if err != nil || p < 1 {
			WriteError(w, http.StatusBadRequest, "INVALID_INPUT", "Invalid page parameter")
			return
		}
		page = p
	}

	limit := 10
	if lStr := q.Get("limit"); lStr != "" {
		l, err := strconv.Atoi(lStr)
		if err != nil || l < 1 {
			WriteError(w, http.StatusBadRequest, "INVALID_INPUT", "Invalid limit parameter")
			return
		}
		if l > 100 {
			l = 100
		}
		limit = l
	}

	products, total, err := h.store.ListProducts(r.Context(), search, page, limit)
	if err != nil {
		WriteError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Internal server error")
		return
	}

	WriteJSON(w, http.StatusOK, ProductListResponse{
		Data:  products,
		Page:  page,
		Limit: limit,
		Total: total,
	})
}

func (h *ProductHandler) Create(w http.ResponseWriter, r *http.Request) {
	var input domain.CreateProductInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		WriteError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid JSON payload")
		return
	}

	input.SKU = strings.TrimSpace(input.SKU)
	input.Name = strings.TrimSpace(input.Name)

	if input.SKU == "" || input.Name == "" || input.Price == nil || *input.Price < 0 {
		WriteError(w, http.StatusBadRequest, "INVALID_INPUT", "SKU, name, and non-negative price are required")
		return
	}

	product, err := h.store.CreateProduct(r.Context(), input)
	if err != nil {
		if errors.Is(err, domain.ErrSKUAlreadyExists) {
			WriteError(w, http.StatusConflict, "SKU_EXISTS", "SKU already exists")
			return
		}
		WriteError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Internal server error")
		return
	}

	WriteJSON(w, http.StatusCreated, product)
}

func (h *ProductHandler) Update(w http.ResponseWriter, r *http.Request) {
	id, err := parseIDParam(r)
	if err != nil {
		WriteError(w, http.StatusBadRequest, "INVALID_ID", "Invalid product ID")
		return
	}

	var input domain.UpdateProductInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		WriteError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid JSON payload")
		return
	}

	input.SKU = strings.TrimSpace(input.SKU)
	input.Name = strings.TrimSpace(input.Name)

	if input.SKU == "" || input.Name == "" || input.Price == nil || *input.Price < 0 || input.IsActive == nil {
		WriteError(w, http.StatusBadRequest, "INVALID_INPUT", "SKU, name, non-negative price, and is_active are required")
		return
	}

	product, err := h.store.UpdateProduct(r.Context(), id, input)
	if err != nil {
		switch {
		case errors.Is(err, domain.ErrProductNotFound):
			WriteError(w, http.StatusNotFound, "NOT_FOUND", "Product not found")
		case errors.Is(err, domain.ErrSKUAlreadyExists):
			WriteError(w, http.StatusConflict, "SKU_EXISTS", "SKU already exists")
		default:
			WriteError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Internal server error")
		}
		return
	}

	WriteJSON(w, http.StatusOK, product)
}

func (h *ProductHandler) Delete(w http.ResponseWriter, r *http.Request) {
	id, err := parseIDParam(r)
	if err != nil {
		WriteError(w, http.StatusBadRequest, "INVALID_ID", "Invalid product ID")
		return
	}

	if err := h.store.DeleteProduct(r.Context(), id); err != nil {
		switch {
		case errors.Is(err, domain.ErrProductNotFound):
			WriteError(w, http.StatusNotFound, "NOT_FOUND", "Product not found")
		case errors.Is(err, domain.ErrProductHasHistory):
			WriteError(w, http.StatusConflict, "PRODUCT_HAS_HISTORY", "Product with movement history cannot be deleted")
		default:
			WriteError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Internal server error")
		}
		return
	}

	w.WriteHeader(http.StatusNoContent)
}

func parseIDParam(r *http.Request) (int64, error) {
	idStr := chi.URLParam(r, "id")
	id, err := strconv.ParseInt(idStr, 10, 64)
	if err != nil || id <= 0 {
		return 0, errors.New("invalid id")
	}
	return id, nil
}

type StockAdjustmentResponse struct {
	Movement domain.StockMovement `json:"movement"`
	Stock    int                  `json:"stock"`
}

type MovementListResponse struct {
	Data []domain.StockMovement `json:"data"`
}

func (h *ProductHandler) AdjustStock(w http.ResponseWriter, r *http.Request) {
	id, err := parseIDParam(r)
	if err != nil {
		WriteError(w, http.StatusBadRequest, "INVALID_ID", "Invalid product ID")
		return
	}

	var input domain.StockAdjustmentInput
	if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
		WriteError(w, http.StatusBadRequest, "INVALID_JSON", "Invalid JSON payload")
		return
	}

	input.Type = strings.TrimSpace(input.Type)
	input.Note = strings.TrimSpace(input.Note)

	if (input.Type != "in" && input.Type != "out") || input.Qty <= 0 {
		WriteError(w, http.StatusBadRequest, "INVALID_INPUT", "Type must be 'in' or 'out' and qty must be greater than 0")
		return
	}

	movement, newStock, err := h.store.AdjustStock(r.Context(), id, input)
	if err != nil {
		var stockErr *domain.InsufficientStockError
		switch {
		case errors.Is(err, domain.ErrProductNotFound):
			WriteError(w, http.StatusNotFound, "NOT_FOUND", "Product not found")
		case errors.As(err, &stockErr):
			avail := stockErr.Available
			WriteErrorDetail(w, http.StatusConflict, ErrorDetail{
				Code:      "INSUFFICIENT_STOCK",
				Message:   "Insufficient stock",
				Available: &avail,
			})
		default:
			WriteError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Internal server error")
		}
		return
	}

	WriteJSON(w, http.StatusOK, StockAdjustmentResponse{
		Movement: movement,
		Stock:    newStock,
	})
}

func (h *ProductHandler) ListMovements(w http.ResponseWriter, r *http.Request) {
	id, err := parseIDParam(r)
	if err != nil {
		WriteError(w, http.StatusBadRequest, "INVALID_ID", "Invalid product ID")
		return
	}

	movements, err := h.store.ListMovements(r.Context(), id)
	if err != nil {
		if errors.Is(err, domain.ErrProductNotFound) {
			WriteError(w, http.StatusNotFound, "NOT_FOUND", "Product not found")
			return
		}
		WriteError(w, http.StatusInternalServerError, "INTERNAL_ERROR", "Internal server error")
		return
	}

	WriteJSON(w, http.StatusOK, MovementListResponse{
		Data: movements,
	})
}
