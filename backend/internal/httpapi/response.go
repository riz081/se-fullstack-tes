package httpapi

import (
	"encoding/json"
	"net/http"
)

type ErrorDetail struct {
	Code      string   `json:"code"`
	Message   string   `json:"message"`
	Available *int     `json:"available,omitempty"`
	SKU       string   `json:"sku,omitempty"`
	Details   []string `json:"details,omitempty"`
}
type ErrorEnvelope struct {
	Error ErrorDetail `json:"error"`
}

func WriteJSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}

func WriteError(w http.ResponseWriter, status int, code, message string) {
	WriteJSON(w, status, ErrorEnvelope{
		Error: ErrorDetail{
			Code:    code,
			Message: message,
		},
	})
}

func WriteErrorDetail(w http.ResponseWriter, status int, detail ErrorDetail) {
	WriteJSON(w, status, ErrorEnvelope{
		Error: detail,
	})
}
