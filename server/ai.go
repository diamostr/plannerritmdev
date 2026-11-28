package main

import (
	"bytes"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"time"
)

// AI proxy: the browser can't call the DeepSeek API directly (CORS), so the local server forwards requests.
type aiReq struct {
	Base string          `json:"base"`
	Key  string          `json:"key"`
	Body json.RawMessage `json:"body"`
}

func aiBase(b string) string {
	b = strings.TrimRight(strings.TrimSpace(b), "/")
	if b == "" {
		b = "https://api.deepseek.com"
	}
	return b
}

var aiClient = &http.Client{Timeout: 10 * time.Minute}

func aiHandlers(mux *http.ServeMux) {
	mux.HandleFunc("/api/ai/chat", func(w http.ResponseWriter, r *http.Request) {
		beat()
		if r.Method != http.MethodPost {
			http.Error(w, "method", 405)
			return
		}
		var in aiReq
		if err := json.NewDecoder(io.LimitReader(r.Body, 8<<20)).Decode(&in); err != nil || in.Key == "" {
			writeAIError(w, 400, "Не указан API-ключ")
			return
		}
		if !strings.HasPrefix(aiBase(in.Base), "https://") {
			writeAIError(w, 400, "Адрес API должен начинаться с https://")
			return
		}
		req, _ := http.NewRequestWithContext(r.Context(), http.MethodPost, aiBase(in.Base)+"/chat/completions", bytes.NewReader(in.Body))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+strings.TrimSpace(in.Key))
		resp, err := aiClient.Do(req)
		if err != nil {
			writeAIError(w, 502, "Нет соединения с сервисом ИИ: "+err.Error())
			return
		}
		defer resp.Body.Close()
		if ct := resp.Header.Get("Content-Type"); ct != "" {
			w.Header().Set("Content-Type", ct)
		}
		w.Header().Set("Cache-Control", "no-cache")
		w.WriteHeader(resp.StatusCode)
		fl, _ := w.(http.Flusher)
		buf := make([]byte, 4096)
		for {
			n, err := resp.Body.Read(buf)
			if n > 0 {
				if _, werr := w.Write(buf[:n]); werr != nil {
					return
				}
				if fl != nil {
					fl.Flush()
				}
				beat()
			}
			if err != nil {
				return
			}
		}
	})
	mux.HandleFunc("/api/ai/models", func(w http.ResponseWriter, r *http.Request) {
		var in aiReq
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&in); err != nil || in.Key == "" {
			writeAIError(w, 400, "Не указан API-ключ")
			return
		}
		req, _ := http.NewRequestWithContext(r.Context(), http.MethodGet, aiBase(in.Base)+"/models", nil)
		req.Header.Set("Authorization", "Bearer "+strings.TrimSpace(in.Key))
		c := http.Client{Timeout: 20 * time.Second}
		resp, err := c.Do(req)
		if err != nil {
			writeAIError(w, 502, "Нет соединения с сервисом ИИ: "+err.Error())
			return
		}
		defer resp.Body.Close()
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(resp.StatusCode)
		_, _ = io.Copy(w, resp.Body)
	})
	mux.HandleFunc("/api/autostart", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPost {
			var in struct {
				Enabled bool `json:"enabled"`
			}
			_ = json.NewDecoder(r.Body).Decode(&in)
			err := setAutostart(in.Enabled)
			if err != nil {
				writeJSON(w, map[string]any{"ok": false, "error": err.Error(), "enabled": autostartEnabled(), "supported": autostartSupported})
				return
			}
		}
		writeJSON(w, map[string]any{"ok": true, "enabled": autostartEnabled(), "supported": autostartSupported})
	})
}

func writeAIError(w http.ResponseWriter, code int, msg string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(map[string]any{"error": map[string]any{"message": msg}})
}
