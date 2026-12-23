package main

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
)

type testLocalSpeech struct {
	calls int
	path  string
	err   error
}

func (s *testLocalSpeech) recognize(ctx context.Context, path string) (string, error) {
	s.calls++
	s.path = path
	data, err := os.ReadFile(path)
	if err != nil || string(data) != "abc" {
		return "", speechNoResult
	}
	if s.err != nil {
		return "", s.err
	}
	return "  Купить молоко завтра.  ", nil
}

func TestLocalSpeechRequestAndFallback(t *testing.T) {
	speech := &testLocalSpeech{}
	mux := http.NewServeMux()
	nativeSpeechHandlers(mux, speech)
	call := func(origin, data string) *httptest.ResponseRecorder {
		body, _ := json.Marshal(map[string]string{"data": data})
		req := httptest.NewRequest("POST", "http://127.0.0.1:17321/api/native-speech", strings.NewReader(string(body)))
		req.Header.Set("Origin", origin)
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		localOnly(mux).ServeHTTP(w, req)
		return w
	}
	origin := "http://127.0.0.1:17321"
	audio := "data:audio/mp4;base64,YWJj"
	if w := call("https://external.example", audio); w.Code != 403 {
		t.Fatal(w.Code)
	}
	if w := call("", audio); w.Code != 403 {
		t.Fatal(w.Code)
	}
	if w := call(origin, "https://external.example/voice.m4a"); w.Code != 400 {
		t.Fatal(w.Code)
	}
	if w := call(origin, "data:audio/mp4;base64,%%%"); w.Code != 400 {
		t.Fatal(w.Code)
	}
	if w := call(origin, "data:audio/webm;base64,YWJj"); w.Code != 400 {
		t.Fatal(w.Code)
	}
	if speech.calls != 0 {
		t.Fatal("invalid request started recognition")
	}
	if w := call(origin, audio); w.Code != 200 || !strings.Contains(w.Body.String(), `"text":"Купить молоко завтра."`) {
		t.Fatal(w.Body.String())
	}
	if _, err := os.Stat(speech.path); !os.IsNotExist(err) {
		t.Fatal("recognition temporary data not removed")
	}
	speech.err = speechUnavailable
	if w := call(origin, audio); !strings.Contains(w.Body.String(), `"error":"unavailable"`) {
		t.Fatal(w.Body.String())
	}
	speech.err = speechPermission
	if w := call(origin, audio); !strings.Contains(w.Body.String(), `"error":"permission"`) {
		t.Fatal(w.Body.String())
	}
}
