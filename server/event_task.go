package main

import (
	"encoding/json"
	"net/http"
	"strings"
)

// convertEventTask changes both collections under one lock. No event can be
// deleted in a failed task-creation request, and retrying a committed request
// (for example after a lost HTTP response) returns the already-created task.
func (s *Store) convertEventTask(w http.ResponseWriter, r *http.Request, id string) {
	var in struct {
		ExpectedUpdatedAt int64           `json:"expectedUpdatedAt"`
		Task              json.RawMessage `json:"task"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 2<<20)).Decode(&in); err != nil {
		http.Error(w, "bad json", 400)
		return
	}
	var task struct {
		ID                   string `json:"id"`
		Title                string `json:"title"`
		Status               string `json:"status"`
		Due                  string `json:"due"`
		ConvertedFromEventID string `json:"convertedFromEventId"`
	}
	if err := json.Unmarshal(in.Task, &task); err != nil || task.ID != id || task.ConvertedFromEventID != id ||
		strings.TrimSpace(task.Title) == "" || task.Status != "planned" || task.Due == "" {
		http.Error(w, "invalid task", 400)
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	event, exists := s.data["events"][id]
	previous, taskExists := s.data["tasks"][id]
	if taskExists {
		// An unrelated task can never be overwritten. Only a successful prior
		// conversion of this exact event is accepted idempotently.
		var prior struct {
			ConvertedFromEventID string `json:"convertedFromEventId"`
		}
		if !exists && json.Unmarshal(previous, &prior) == nil && prior.ConvertedFromEventID == id {
			writeJSON(w, map[string]any{"ok": true, "task": previous})
			return
		}
		http.Error(w, "task conflict", 409)
		return
	}
	if !exists {
		http.Error(w, "event not found", 404)
		return
	}
	var source struct {
		Repeat    string `json:"repeat"`
		UpdatedAt int64  `json:"updatedAt"`
	}
	if json.Unmarshal(event, &source) != nil || source.Repeat != "" || source.UpdatedAt != in.ExpectedUpdatedAt {
		http.Error(w, "event changed or recurring", 409)
		return
	}
	if s.data["tasks"] == nil {
		s.data["tasks"] = map[string]json.RawMessage{}
	}
	s.data["tasks"][id] = in.Task
	delete(s.data["events"], id)
	s.dirty = true
	writeJSON(w, map[string]any{"ok": true, "task": in.Task})
}
