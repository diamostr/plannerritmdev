package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

const testVoiceID = "0123456789abcdef0123456789abcdef"

type fakeNativeRecorder struct {
	auth          func(context.Context) error
	starts, stops atomic.Int32
	path          string
}

func (r *fakeNativeRecorder) authorize(ctx context.Context) error {
	if r.auth != nil {
		return r.auth(ctx)
	}
	return nil
}
func (r *fakeNativeRecorder) start(path string) error {
	r.path = path
	r.starts.Add(1)
	return os.WriteFile(path, []byte{1, 2, 3}, 0600)
}
func (r *fakeNativeRecorder) stop() { r.stops.Add(1) }

func nativeReq(method, path, origin string) *http.Request {
	req := httptest.NewRequest(method, "http://127.0.0.1:17321"+path, strings.NewReader(`{"id":"`+testVoiceID+`"}`))
	req.Header.Set("Origin", origin)
	req.Header.Set("Content-Type", "application/json")
	return req
}
func TestNativeVoiceOriginAndRoundTrip(t *testing.T) {
	rec := &fakeNativeRecorder{}
	mux := http.NewServeMux()
	nativeVoiceHandlers(mux, rec)
	call := func(method, path, origin string) *httptest.ResponseRecorder {
		w := httptest.NewRecorder()
		localOnly(mux).ServeHTTP(w, nativeReq(method, path, origin))
		return w
	}
	origin := "http://127.0.0.1:17321"
	for _, bad := range []string{"", "https://evil.example"} {
		if w := call("POST", "/api/native-voice/start", bad); w.Code != 403 {
			t.Fatalf("unsafe origin accepted: %d", w.Code)
		}
	}
	if rec.starts.Load() != 0 {
		t.Fatal("microphone started without explicit local request")
	}
	if w := call("GET", "/api/native-voice", ""); w.Code != 200 || !strings.Contains(w.Body.String(), `"available":true`) {
		t.Fatal(w.Body.String())
	}
	if w := call("POST", "/api/native-voice/start", origin); w.Code != 200 || !strings.Contains(w.Body.String(), `"ok":true`) {
		t.Fatal(w.Body.String())
	}
	if rec.starts.Load() != 1 {
		t.Fatal("expected one recording")
	}
	if w := call("POST", "/api/native-voice/start", origin); !strings.Contains(w.Body.String(), `"error":"busy"`) {
		t.Fatal(w.Body.String())
	}
	w := call("POST", "/api/native-voice/stop", origin)
	var result struct {
		OK   bool
		Data string
	}
	if err := json.Unmarshal(w.Body.Bytes(), &result); err != nil || !result.OK || result.Data != "data:audio/mp4;base64,AQID" {
		t.Fatalf("bad audio: %s", w.Body.String())
	}
	if rec.stops.Load() != 1 {
		t.Fatal("recorder not stopped")
	}
	if _, err := os.Stat(rec.path); !os.IsNotExist(err) {
		t.Fatal("temporary recording left behind")
	}
}
func TestNativeVoiceCancelDuringPermissionAndLateStart(t *testing.T) {
	started := make(chan struct{})
	release := make(chan struct{})
	rec := &fakeNativeRecorder{auth: func(ctx context.Context) error { close(started); <-release; return nil }}
	s := newVoiceSession(rec)
	out := make(chan error, 1)
	go func() { out <- s.start(context.Background(), testVoiceID) }()
	<-started
	s.cancel(testVoiceID)
	close(release)
	if err := <-out; err != voiceCancelled || rec.starts.Load() != 0 {
		t.Fatalf("cancelled recording started: %v", err)
	}
	if err := s.start(context.Background(), testVoiceID); err != voiceCancelled {
		t.Fatalf("late start accepted: %v", err)
	}
}
func TestNativeVoiceDurationLimitAndPermissionDenied(t *testing.T) {
	rec := &fakeNativeRecorder{auth: func(context.Context) error { return voicePermission }}
	s := newVoiceSession(rec)
	if err := s.start(context.Background(), testVoiceID); err != voicePermission || rec.starts.Load() != 0 {
		t.Fatal("denial activated recorder")
	}
	rec.auth = nil
	s.limit = 10 * time.Millisecond
	if err := s.start(context.Background(), testVoiceID); err != nil {
		t.Fatal(err)
	}
	deadline := time.Now().Add(time.Second)
	for rec.stops.Load() == 0 && time.Now().Before(deadline) {
		time.Sleep(time.Millisecond)
	}
	data, _, err := s.stop(testVoiceID)
	if err != nil || data != "data:audio/mp4;base64,AQID" || rec.stops.Load() != 1 {
		t.Fatalf("auto-stop: %q %v", data, err)
	}
}
