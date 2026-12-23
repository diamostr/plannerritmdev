package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestConvertEventTaskAtomicAndIdempotent(t *testing.T) {
	store := &Store{data: map[string]map[string]json.RawMessage{
		"events": {
			"single":    json.RawMessage(`{"id":"single","title":"Статья","updatedAt":123}`),
			"series":    json.RawMessage(`{"id":"series","title":"Встреча","repeat":"weekly","updatedAt":123}`),
			"stale":     json.RawMessage(`{"id":"stale","title":"Правки","updatedAt":999}`),
			"collision": json.RawMessage(`{"id":"collision","updatedAt":123}`),
		},
		"tasks": {"collision": json.RawMessage(`{"id":"collision","title":"Исходная задача"}`)},
	}}
	h := store.handler()
	call := func(id string) *httptest.ResponseRecorder {
		body := `{"expectedUpdatedAt":123,"task":{"id":"` + id + `","convertedFromEventId":"` + id + `","title":"Статья","status":"planned","due":"2026-12-24","scheduled":{"date":"2026-12-24","start":"10:00","duration":60}}}`
		r := httptest.NewRequest(http.MethodPost, "http://127.0.0.1:17321/api/c/events/"+id, strings.NewReader(body))
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	for _, id := range []string{"series", "stale", "collision"} {
		if w := call(id); w.Code != 409 {
			t.Fatalf("%s accepted (%d): %s", id, w.Code, w.Body.String())
		}
		if store.data["events"][id] == nil {
			t.Fatalf("event lost: %s", id)
		}
	}
	if store.data["tasks"]["series"] != nil || store.data["tasks"]["stale"] != nil {
		t.Fatal("failed conversion wrote tasks")
	}
	if w := call("single"); w.Code != 200 {
		t.Fatalf("conversion failed: %d %s", w.Code, w.Body.String())
	}
	if store.data["events"]["single"] != nil || store.data["tasks"]["single"] == nil {
		t.Fatal("conversion did not replace event")
	}
	store.data["tasks"]["single"] = json.RawMessage(`{"id":"single","convertedFromEventId":"single","title":"Отредактирована","status":"done"}`)
	if w := call("single"); w.Code != 200 || !strings.Contains(w.Body.String(), "Отредактирована") {
		t.Fatalf("retry overwrote newer task: %d %s", w.Code, w.Body.String())
	}
	if len(store.data["tasks"]) != 2 {
		t.Fatal("duplicate task")
	}
}
