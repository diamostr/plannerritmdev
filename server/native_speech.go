package main

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

var speechUnavailable = errors.New("local Russian speech recognition unavailable")
var speechPermission = errors.New("speech recognition permission denied")
var speechNoResult = errors.New("no speech recognized")

type localSpeechRecognizer interface {
	recognize(context.Context, string) (string, error)
}

// Only the existing app's local voice audio format is accepted. The recognizer
// receives a private temporary file and is never given a remote URL.
func nativeSpeechHandlers(mux *http.ServeMux, recognizer localSpeechRecognizer) {
	one := make(chan struct{}, 1)
	mux.HandleFunc("/api/native-speech", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method", 405)
			return
		}
		if r.Header.Get("Origin") != "http://"+r.Host || !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
			http.Error(w, "forbidden", 403)
			return
		}
		if recognizer == nil {
			writeJSON(w, map[string]any{"ok": false, "error": "unavailable"})
			return
		}
		const prefix = "data:audio/mp4;base64,"
		var in struct {
			Data string `json:"data"`
		}
		limit := int64((nativeVoiceLimit+2)/3*4 + 1024)
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, limit)).Decode(&in); err != nil || !strings.HasPrefix(in.Data, prefix) {
			http.Error(w, "invalid audio", 400)
			return
		}
		audio, err := base64.StdEncoding.DecodeString(strings.TrimPrefix(in.Data, prefix))
		if err != nil || len(audio) == 0 || len(audio) > nativeVoiceLimit {
			http.Error(w, "invalid audio size", 400)
			return
		}
		select {
		case one <- struct{}{}:
			defer func() { <-one }()
		default:
			writeJSON(w, map[string]any{"ok": false, "error": "busy"})
			return
		}
		dir, err := os.MkdirTemp("", "ritm-speech-")
		if err != nil {
			writeJSON(w, map[string]any{"ok": false, "error": "recognition"})
			return
		}
		defer os.RemoveAll(dir)
		path := filepath.Join(dir, "note.m4a")
		if err := os.WriteFile(path, audio, 0600); err != nil {
			writeJSON(w, map[string]any{"ok": false, "error": "recognition"})
			return
		}
		ctx, cancel := context.WithTimeout(r.Context(), 90*time.Second)
		defer cancel()
		transcript, err := recognizer.recognize(ctx, path)
		transcript = strings.TrimSpace(transcript)
		if err == nil && transcript == "" {
			err = speechNoResult
		}
		if err == nil {
			// Bound the response and preserve recognized sentence punctuation.
			runes := []rune(transcript)
			if len(runes) > 10000 {
				transcript = string(runes[:10000])
			}
			writeJSON(w, map[string]any{"ok": true, "text": transcript})
			return
		}
		code := "recognition"
		switch {
		case errors.Is(err, speechUnavailable):
			code = "unavailable"
		case errors.Is(err, speechPermission):
			code = "permission"
		case errors.Is(err, speechNoResult):
			code = "empty"
		case errors.Is(err, context.Canceled), errors.Is(err, context.DeadlineExceeded):
			code = "cancelled"
		}
		writeJSON(w, map[string]any{"ok": false, "error": code})
	})
}
