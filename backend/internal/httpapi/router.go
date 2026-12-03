package httpapi

import (
	"net/http"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/riz081/se-fullstack-tes/backend/internal/store"
)

func NewRouter(s *store.Store) http.Handler {
	r := chi.NewRouter()

	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)

	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		WriteJSON(w, http.StatusOK, map[string]string{
			"status": "ok",
		})
	})

	productHandler := NewProductHandler(s)
	r.Get("/api/products", productHandler.List)
	r.Post("/api/products", productHandler.Create)
	r.Put("/api/products/{id}", productHandler.Update)
	r.Delete("/api/products/{id}", productHandler.Delete)
	r.Post("/api/products/{id}/stock", productHandler.AdjustStock)
	r.Get("/api/products/{id}/movements", productHandler.ListMovements)

	orderHandler := NewOrderHandler(s)
	r.Post("/api/orders", orderHandler.Create)
	r.Get("/api/orders/{id}", orderHandler.Get)
	r.Post("/api/orders/{id}/cancel", orderHandler.Cancel)

	return r
}
