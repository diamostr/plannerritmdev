package main

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"strings"
	"time"
)

// AI proxy: the browser can't call the DeepSeek API directly (CORS), so the local server forwards requests.
type aiReq struct {
	Provider string          `json:"provider"` // deepseek | openai (any OpenAI-compatible base) | openrouter | gigachat | ollama
	Base     string          `json:"base"`
	Key      string          `json:"key"`
	Scope    string          `json:"scope"` // GigaChat: GIGACHAT_API_PERS | GIGACHAT_API_B2B | GIGACHAT_API_CORP
	Body     json.RawMessage `json:"body"`
}

// aiTarget resolves the provider into a base URL, auth header and HTTP client.
func aiTarget(r *http.Request, in aiReq) (base, auth string, client *http.Client, code int, msg string) {
	client = aiClient
	switch in.Provider {
	case "ollama":
		base = strings.TrimRight(strings.TrimSpace(in.Base), "/")
		if base == "" {
			base = "http://127.0.0.1:11434"
		}
		if !strings.HasSuffix(base, "/v1") {
			base += "/v1"
		}
		if !strings.HasPrefix(base, "http://127.0.0.1") && !strings.HasPrefix(base, "http://localhost") && !strings.HasPrefix(base, "https://") {
			return "", "", nil, 400, "Адрес Ollama должен быть http://127.0.0.1:… или https://…"
		}
		if k := strings.TrimSpace(in.Key); k != "" {
			auth = "Bearer " + k
		}
		return
	case "gigachat":
		if strings.TrimSpace(in.Key) == "" {
			return "", "", nil, 400, "Не указан ключ авторизации GigaChat"
		}
		tok, err := gigaToken(r, strings.TrimSpace(in.Key), in.Scope)
		if err != nil {
			return "", "", nil, 401, err.Error()
		}
		return gigaAPI, "Bearer " + tok, gigaClient(), 0, ""
	case "openrouter":
		base = "https://openrouter.ai/api/v1"
	default: // deepseek and any other OpenAI-compatible service (the app sends its base URL)
		base = aiBase(in.Base)
	}
	local := strings.HasPrefix(base, "http://127.0.0.1") || strings.HasPrefix(base, "http://localhost")
	key := strings.TrimSpace(in.Key)
	if key == "" && !local {
		return "", "", nil, 400, "Не указан API-ключ"
	}
	if !strings.HasPrefix(base, "https://") && !local {
		return "", "", nil, 400, "Адрес API должен начинаться с https:// (или http://127.0.0.1 для моделей на этом компьютере)"
	}
	if key != "" {
		auth = "Bearer " + key
	}
	return base, auth, client, 0, ""
}

func aiHeaders(req *http.Request, in aiReq, auth string) {
	if auth != "" {
		req.Header.Set("Authorization", auth)
	}
	req.Header.Set("Accept", "application/json, text/event-stream")
	if in.Provider == "openrouter" {
		req.Header.Set("HTTP-Referer", "https://github.com/diamostr/plannerritmdev")
		req.Header.Set("X-Title", "Ritm planner")
	}
}

func aiConnErr(in aiReq, err error) string {
	if in.Provider == "ollama" {
		return "Ollama не отвечает. Установите её с ollama.com и запустите, затем скачайте модель (например, ollama pull qwen3:8b)"
	}
	if in.Provider == "gigachat" && strings.Contains(err.Error(), "certificate") {
		return "Не удалось проверить сертификат GigaChat. Установите сертификат НУЦ Минцифры (gosuslugi.ru/crt) или проверьте интернет: " + err.Error()
	}
	if b := aiBase(in.Base); strings.HasPrefix(b, "http://127.0.0.1") || strings.HasPrefix(b, "http://localhost") {
		return "Модель на этом компьютере не отвечает по адресу " + b + ". Запустите LM Studio (Developer → Start server) или проверьте адрес"
	}
	return "Нет соединения с сервисом ИИ: " + err.Error()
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
		if err := json.NewDecoder(io.LimitReader(r.Body, 8<<20)).Decode(&in); err != nil {
			writeAIError(w, 400, "Неверный запрос")
			return
		}
		base, auth, client, code, msg := aiTarget(r, in)
		if code != 0 {
			writeAIError(w, code, msg)
			return
		}
		req, _ := http.NewRequestWithContext(r.Context(), http.MethodPost, base+"/chat/completions", bytes.NewReader(in.Body))
		req.Header.Set("Content-Type", "application/json")
		aiHeaders(req, in, auth)
		resp, err := client.Do(req)
		if err != nil {
			writeAIError(w, 502, aiConnErr(in, err))
			return
		}
		if in.Provider == "gigachat" && resp.StatusCode == 401 {
			gigaForget(strings.TrimSpace(in.Key))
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
		if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&in); err != nil {
			writeAIError(w, 400, "Неверный запрос")
			return
		}
		if in.Provider == "openrouter" && strings.TrimSpace(in.Key) == "" {
			in.Key = "-" // the model list is public
		}
		base, auth, client, code, msg := aiTarget(r, in)
		if code != 0 {
			writeAIError(w, code, msg)
			return
		}
		if in.Provider == "openrouter" && in.Key == "-" {
			auth = ""
		}
		ctx, cancel := context.WithTimeout(r.Context(), 20*time.Second)
		defer cancel()
		req, _ := http.NewRequestWithContext(ctx, http.MethodGet, base+"/models", nil)
		aiHeaders(req, in, auth)
		resp, err := client.Do(req)
		if err != nil {
			writeAIError(w, 502, aiConnErr(in, err))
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
