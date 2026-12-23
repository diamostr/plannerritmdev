package main

import (
	"context"
	"encoding/json"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestOpenVoiceRejectsUnsafeOrUnspecifiedLocalAddress(t *testing.T) {
	mux := http.NewServeMux()
	openHandlers(mux)
	cases := []struct {
		method string
		addr   net.Addr
		want   int
	}{
		{http.MethodGet, nil, 405},
		{http.MethodPost, nil, 400},
		{http.MethodPost, &net.TCPAddr{IP: net.ParseIP("192.0.2.1"), Port: 17321}, 400},
	}
	for _, c := range cases {
		req := httptest.NewRequest(c.method, "/api/open-voice", nil)
		if c.addr != nil {
			req = req.WithContext(context.WithValue(req.Context(), http.LocalAddrContextKey, c.addr))
		}
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, req)
		if w.Code != c.want {
			t.Fatalf("method %s: got %d want %d", c.method, w.Code, c.want)
		}
	}
}

func TestAnimationUsesDarkNativeWindow(t *testing.T) {
	if !isDarkTheme("animation") || !isDarkTheme("aurora") || isDarkTheme("light") {
		t.Fatal("native window theme mismatch")
	}
}

func TestVoiceNoteRoundTripInLocalTaskStore(t *testing.T) {
	dir := t.TempDir()
	s := &Store{dir: dir, path: filepath.Join(dir, "ritm-data.json"), data: map[string]map[string]json.RawMessage{}}
	body := `{"id":"voice-test","title":"Голосовая заметка","status":"idea","voiceNote":{"data":"data:audio/webm;base64,AQID","duration":1}}`
	req := httptest.NewRequest(http.MethodPut, "http://127.0.0.1:17321/api/c/tasks/voice-test", strings.NewReader(body))
	w := httptest.NewRecorder()
	s.handler().ServeHTTP(w, req)
	if w.Code != 200 {
		t.Fatalf("save: %d %s", w.Code, w.Body.String())
	}
	s.Flush()
	data, err := os.ReadFile(s.path)
	if err != nil {
		t.Fatal(err)
	}
	var db map[string]map[string]json.RawMessage
	if err = json.Unmarshal(data, &db); err != nil {
		t.Fatal(err)
	}
	var task struct {
		VoiceNote struct {
			Data     string
			Duration int
		}
	}
	if err = json.Unmarshal(db["tasks"]["voice-test"], &task); err != nil {
		t.Fatal(err)
	}
	if task.VoiceNote.Data != "data:audio/webm;base64,AQID" || task.VoiceNote.Duration != 1 {
		t.Fatal("audio data lost")
	}
}
