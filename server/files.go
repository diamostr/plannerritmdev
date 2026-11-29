package main

import (
	"encoding/json"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

// Saving files and restoring backups through the server (the macOS window has no download/file-picker UI).
func (s *Store) fileHandlers(mux *http.ServeMux) {
	mux.HandleFunc("/api/save", func(w http.ResponseWriter, r *http.Request) {
		var in struct{ Name, Content string }
		if err := json.NewDecoder(io.LimitReader(r.Body, 50<<20)).Decode(&in); err != nil || in.Name == "" {
			jsonErr(w, 400, "bad request")
			return
		}
		name := filepath.Base(strings.NewReplacer("/", "_", "\\", "_", ":", "_").Replace(in.Name))
		home, _ := os.UserHomeDir()
		dir := filepath.Join(home, "Downloads")
		if _, err := os.Stat(dir); err != nil {
			dir = home
		}
		p := filepath.Join(dir, name)
		if _, err := os.Stat(p); err == nil {
			ext := filepath.Ext(name)
			p = filepath.Join(dir, strings.TrimSuffix(name, ext)+"-"+time.Now().Format("150405")+ext)
		}
		if err := os.WriteFile(p, []byte(in.Content), 0o644); err != nil {
			jsonErr(w, 500, err.Error())
			return
		}
		writeJSON(w, map[string]string{"path": p})
	})
	mux.HandleFunc("/api/backups", func(w http.ResponseWriter, r *http.Request) {
		m, _ := filepath.Glob(filepath.Join(s.dir, "backups", "*.json"))
		out := []map[string]any{}
		for _, f := range m {
			st, err := os.Stat(f)
			if err != nil {
				continue
			}
			out = append(out, map[string]any{"name": filepath.Base(f), "size": st.Size(), "time": st.ModTime().Unix()})
		}
		sort.SliceStable(out, func(i, j int) bool { return out[i]["time"].(int64) > out[j]["time"].(int64) }) // newest first
		writeJSON(w, out)
	})
	mux.HandleFunc("/api/backups/restore", func(w http.ResponseWriter, r *http.Request) {
		var in struct{ Name string }
		_ = json.NewDecoder(r.Body).Decode(&in)
		p := filepath.Join(s.dir, "backups", filepath.Base(in.Name))
		b, err := os.ReadFile(p)
		if err != nil {
			jsonErr(w, 404, "нет такой копии")
			return
		}
		var nd map[string]map[string]json.RawMessage
		if err := json.Unmarshal(b, &nd); err != nil {
			jsonErr(w, 400, "файл повреждён")
			return
		}
		s.Flush()
		s.mu.Lock()
		if cur, err := json.Marshal(s.data); err == nil {
			_ = os.WriteFile(filepath.Join(s.dir, "backups", "before-restore-"+time.Now().Format("20060102-150405")+".json"), cur, 0o644)
		}
		s.data = nd
		s.dirty = true
		s.mu.Unlock()
		writeJSON(w, map[string]any{"ok": true})
	})
}
