package main

import (
	"encoding/json"
	"net"
	"net/http"
	"net/url"
	"os/exec"
	"runtime"
	"strings"
)

// Opens a link in the default browser. Only https links to the services Ritm connects to.
var openHosts = []string{"platform.deepseek.com", "openrouter.ai", "developers.sber.ru", "ollama.com", "www.gosuslugi.ru", "gosuslugi.ru", "github.com"}

func openURL(u string) error {
	switch runtime.GOOS {
	case "windows":
		return exec.Command("rundll32", "url.dll,FileProtocolHandler", u).Start()
	case "darwin":
		return exec.Command("open", u).Start()
	default:
		if isAndroid() {
			return exec.Command("/system/bin/am", "start", "-a", "android.intent.action.VIEW", "-d", u).Start()
		}
		return exec.Command("xdg-open", u).Start()
	}
}

func openHandlers(mux *http.ServeMux) {
	nativeVoiceHandlers(mux, platformVoiceRecorder())
	nativeSpeechHandlers(mux, platformSpeechRecognizer())
	// The native window may not support microphone capture. Only a fixed local
	// address is opened, never a URL supplied by the page or external service.
	mux.HandleFunc("/api/open-voice", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method", 405)
			return
		}
		addr, ok := r.Context().Value(http.LocalAddrContextKey).(net.Addr)
		if !ok {
			http.Error(w, "local address", 400)
			return
		}
		host, port, err := net.SplitHostPort(addr.String())
		if err != nil || net.ParseIP(host) == nil || !net.ParseIP(host).IsLoopback() {
			http.Error(w, "local address", 400)
			return
		}
		if err := openURL("http://" + net.JoinHostPort(host, port) + "/#today"); err != nil {
			http.Error(w, "open browser", 500)
			return
		}
		writeJSON(w, map[string]any{"ok": true})
	})

	mux.HandleFunc("/api/open", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method", 405)
			return
		}
		var in struct {
			URL string `json:"url"`
		}
		_ = json.NewDecoder(r.Body).Decode(&in)
		p, err := url.Parse(in.URL)
		ok := err == nil && p.Scheme == "https"
		if ok {
			ok = false
			for _, h := range openHosts {
				if strings.EqualFold(p.Hostname(), h) {
					ok = true
				}
			}
		}
		if !ok {
			writeJSON(w, map[string]any{"ok": false, "error": "ссылка не разрешена"})
			return
		}
		if err := openURL(p.String()); err != nil {
			writeJSON(w, map[string]any{"ok": false, "error": err.Error()})
			return
		}
		writeJSON(w, map[string]any{"ok": true})
	})
}
