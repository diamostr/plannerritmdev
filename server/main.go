package main

import (
	"embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

//go:embed all:dist
var distFS embed.FS

const port = 17321
const appVersion = "1.10.1"

var quitCh = make(chan struct{}, 1)

var mimeTypes = map[string]string{
	".js":    "text/javascript; charset=utf-8",
	".css":   "text/css; charset=utf-8",
	".html":  "text/html; charset=utf-8",
	".svg":   "image/svg+xml",
	".woff2": "font/woff2",
	".json":  "application/json",
	".png":   "image/png",
	".ico":   "image/x-icon",
}

// ---------- storage ----------

type Store struct {
	mu    sync.Mutex
	path  string
	dir   string
	data  map[string]map[string]json.RawMessage // collection -> id -> doc
	dirty bool
	snap  bool // written since the last automatic snapshot
}

func NewStore(dir string) (*Store, error) {
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}
	s := &Store{dir: dir, path: filepath.Join(dir, "ritm-data.json"), data: map[string]map[string]json.RawMessage{}}
	b, err := os.ReadFile(s.path)
	if err == nil && len(b) > 0 {
		if err := json.Unmarshal(b, &s.data); err != nil {
			// keep corrupt file aside, try latest backup
			_ = os.Rename(s.path, s.path+".broken-"+time.Now().Format("20060102-150405"))
			s.data = map[string]map[string]json.RawMessage{}
			if bk := s.latestBackup(); bk != "" {
				if b2, err := os.ReadFile(bk); err == nil {
					_ = json.Unmarshal(b2, &s.data)
				}
			}
		}
	}
	s.backup()
	go s.loop()
	return s, nil
}

func (s *Store) latestBackup() string {
	m, _ := filepath.Glob(filepath.Join(s.dir, "backups", "ritm-*.json"))
	a, _ := filepath.Glob(filepath.Join(s.dir, "backups", "auto-*.json"))
	best, bestT := "", time.Time{}
	for _, f := range append(m, a...) {
		if st, err := os.Stat(f); err == nil && st.ModTime().After(bestT) {
			best, bestT = f, st.ModTime()
		}
	}
	return best
}

// one backup per day, keep 30
func (s *Store) backup() {
	if _, err := os.Stat(s.path); err != nil {
		return
	}
	bdir := filepath.Join(s.dir, "backups")
	_ = os.MkdirAll(bdir, 0o755)
	target := filepath.Join(bdir, "ritm-"+time.Now().Format("2006-01-02")+".json")
	if _, err := os.Stat(target); err == nil {
		return
	}
	if b, err := os.ReadFile(s.path); err == nil {
		_ = os.WriteFile(target, b, 0o644)
	}
	m, _ := filepath.Glob(filepath.Join(bdir, "ritm-*.json"))
	sort.Strings(m)
	for len(m) > 30 {
		_ = os.Remove(m[0])
		m = m[1:]
	}
}

func (s *Store) loop() {
	t := time.NewTicker(700 * time.Millisecond)
	snapT := time.NewTicker(10 * time.Minute)
	for {
		select {
		case <-t.C:
			s.Flush()
		case <-snapT.C:
			s.snapshot()
		}
	}
}

// every 10 minutes, if anything changed: backups/auto-YYYY-MM-DD-HHMM.json, the newest 48 are kept
func (s *Store) snapshot() {
	s.mu.Lock()
	need := s.snap
	s.snap = false
	s.mu.Unlock()
	if !need {
		return
	}
	b, err := os.ReadFile(s.path)
	if err != nil || len(b) == 0 {
		return
	}
	bdir := filepath.Join(s.dir, "backups")
	_ = os.MkdirAll(bdir, 0o755)
	_ = os.WriteFile(filepath.Join(bdir, "auto-"+time.Now().Format("2006-01-02-1504")+".json"), b, 0o644)
	m, _ := filepath.Glob(filepath.Join(bdir, "auto-*.json"))
	sort.Strings(m)
	for len(m) > 48 {
		_ = os.Remove(m[0])
		m = m[1:]
	}
}

func (s *Store) Flush() {
	s.mu.Lock()
	if !s.dirty {
		s.mu.Unlock()
		return
	}
	b, err := json.MarshalIndent(s.data, "", " ")
	s.dirty = false
	s.mu.Unlock()
	if err != nil {
		log.Println("marshal:", err)
		return
	}
	tmp := s.path + ".tmp"
	if err := os.WriteFile(tmp, b, 0o644); err != nil {
		log.Println("write:", err)
		s.mu.Lock()
		s.dirty = true // try again on the next tick
		s.mu.Unlock()
		return
	}
	s.mu.Lock()
	s.snap = true
	s.mu.Unlock()
	if err := os.Rename(tmp, s.path); err != nil {
		// windows: rename over existing may fail if locked; fallback
		_ = os.WriteFile(s.path, b, 0o644)
		_ = os.Remove(tmp)
	}
}

func validName(n string) bool {
	if n == "" || len(n) > 64 {
		return false
	}
	for _, r := range n {
		if !(r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || r == '-' || r == '_') {
			return false
		}
	}
	return true
}

// ---------- server ----------

// native windows started by this server: while one is open the server never shuts down by itself
// (a hidden or sleeping window may stop sending heartbeats — that used to stop the server and lose unsaved changes)
var winCount, winEver int32
var lastWinClose time.Time

func windowOpened() { atomic.AddInt32(&winCount, 1); atomic.StoreInt32(&winEver, 1) }
func windowClosed() {
	atomic.AddInt32(&winCount, -1)
	beatMu.Lock()
	lastWinClose = time.Now()
	beatMu.Unlock()
}

var lastBeat = time.Now()
var beatMu sync.Mutex

func beat() {
	beatMu.Lock()
	lastBeat = time.Now()
	beatMu.Unlock()
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	_ = json.NewEncoder(w).Encode(v)
}

func (s *Store) handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/api/ping", func(w http.ResponseWriter, r *http.Request) {
		beat()
		writeJSON(w, map[string]any{"app": "ritm", "ok": true, "version": appVersion})
	})
	mux.HandleFunc("/api/show", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method", 405)
			return
		}
		beat()
		go openWindow(fmt.Sprintf("http://127.0.0.1:%d/", port), s.dir)
		writeJSON(w, map[string]any{"ok": true})
	})
	mux.HandleFunc("/api/quit", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method", 405)
			return
		}
		writeJSON(w, map[string]any{"ok": true})
		select {
		case quitCh <- struct{}{}:
		default:
		}
	})
	mux.HandleFunc("/api/state", func(w http.ResponseWriter, r *http.Request) {
		beat()
		s.mu.Lock()
		defer s.mu.Unlock()
		out := map[string][]json.RawMessage{}
		for c, docs := range s.data {
			arr := make([]json.RawMessage, 0, len(docs))
			for _, d := range docs {
				arr = append(arr, d)
			}
			out[c] = arr
		}
		writeJSON(w, map[string]any{"collections": out, "dataDir": s.dir})
	})
	mux.HandleFunc("/api/import", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method", 405)
			return
		}
		var in map[string][]map[string]any
		body, _ := io.ReadAll(io.LimitReader(r.Body, 200<<20))
		if err := json.Unmarshal(body, &in); err != nil {
			http.Error(w, "bad json", 400)
			return
		}
		nd := map[string]map[string]json.RawMessage{}
		for c, arr := range in {
			if !validName(c) {
				continue
			}
			nd[c] = map[string]json.RawMessage{}
			for _, d := range arr {
				id, _ := d["id"].(string)
				if id == "" {
					continue
				}
				b, _ := json.Marshal(d)
				nd[c][id] = b
			}
		}
		s.Flush()
		s.mu.Lock()
		// keep a copy of the state before import
		if b, err := json.Marshal(s.data); err == nil {
			_ = os.MkdirAll(filepath.Join(s.dir, "backups"), 0o755)
			_ = os.WriteFile(filepath.Join(s.dir, "backups", "before-import-"+time.Now().Format("20060102-150405")+".json"), b, 0o644)
		}
		s.data = nd
		s.dirty = true
		s.mu.Unlock()
		writeJSON(w, map[string]any{"ok": true})
	})
	// /api/c/{collection}/{id}
	mux.HandleFunc("/api/c/", func(w http.ResponseWriter, r *http.Request) {
		beat()
		parts := strings.Split(strings.TrimPrefix(r.URL.Path, "/api/c/"), "/")
		if len(parts) != 2 || !validName(parts[0]) || parts[1] == "" || len(parts[1]) > 128 {
			http.Error(w, "bad path", 400)
			return
		}
		c, id := parts[0], parts[1]
		switch r.Method {
		case http.MethodPost:
			if c != "events" {
				http.Error(w, "method", 405)
				return
			}
			s.convertEventTask(w, r, id)
		case http.MethodPut:
			body, err := io.ReadAll(io.LimitReader(r.Body, 50<<20))
			if err != nil || !json.Valid(body) {
				http.Error(w, "bad json", 400)
				return
			}
			s.mu.Lock()
			if s.data[c] == nil {
				s.data[c] = map[string]json.RawMessage{}
			}
			s.data[c][id] = body
			s.dirty = true
			s.mu.Unlock()
			if c == "settings" && id == "main" {
				var st struct {
					Theme string `json:"theme"`
				}
				if json.Unmarshal(body, &st) == nil {
					_ = os.WriteFile(filepath.Join(s.dir, "theme"), []byte(st.Theme), 0o644)
				}
			}
			writeJSON(w, map[string]any{"ok": true})
		case http.MethodDelete:
			s.mu.Lock()
			if s.data[c] != nil {
				delete(s.data[c], id)
				s.dirty = true
			}
			s.mu.Unlock()
			writeJSON(w, map[string]any{"ok": true})
		default:
			http.Error(w, "method", 405)
		}
	})
	aiHandlers(mux)
	openHandlers(mux)
	weatherHandlers(mux)
	s.updateHandlers(mux)
	s.fileHandlers(mux)
	sub, _ := fs.Sub(distFS, "dist")
	files := http.FileServer(http.FS(sub))
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		p := r.URL.Path
		if p == "/" || strings.HasSuffix(p, ".html") || strings.HasSuffix(p, ".js") || strings.HasSuffix(p, ".css") {
			w.Header().Set("Cache-Control", "no-cache")
		}
		// explicit types: on Windows the registry can map .js to text/plain, which breaks ES modules
		for ext, ct := range mimeTypes {
			if strings.HasSuffix(p, ext) {
				w.Header().Set("Content-Type", ct)
				break
			}
		}
		files.ServeHTTP(w, r)
	})
	return localOnly(mux)
}

// reject requests that don't come from our own origin (protects against other websites poking the API)
func localOnly(h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host := r.Host
		if !(strings.HasPrefix(host, "127.0.0.1:") || strings.HasPrefix(host, "localhost:")) {
			http.Error(w, "forbidden", 403)
			return
		}
		if o := r.Header.Get("Origin"); o != "" && o != "http://"+host {
			http.Error(w, "forbidden", 403)
			return
		}
		h.ServeHTTP(w, r)
	})
}

func dataDir() string {
	if d := platformDataDir(); d != "" {
		_ = os.MkdirAll(d, 0o755)
		return d
	}
	exe, err := os.Executable()
	if err == nil {
		d := filepath.Join(filepath.Dir(exe), "data")
		if err := os.MkdirAll(d, 0o755); err == nil {
			test := filepath.Join(d, ".w")
			if os.WriteFile(test, []byte("1"), 0o644) == nil {
				_ = os.Remove(test)
				return d
			}
		}
	}
	if ad := os.Getenv("APPDATA"); ad != "" {
		return filepath.Join(ad, "Ritm", "data")
	}
	home, _ := os.UserHomeDir()
	return filepath.Join(home, ".ritm", "data")
}

// returns whether our app answers on the port and which version it is
func runningVersion(url string) (bool, string) {
	c := http.Client{Timeout: 800 * time.Millisecond}
	resp, err := c.Get(url + "api/ping")
	if err != nil {
		return false, ""
	}
	defer resp.Body.Close()
	var v map[string]any
	_ = json.NewDecoder(resp.Body).Decode(&v)
	ver, _ := v["version"].(string)
	return v["app"] == "ritm", ver
}

func main() {
	url := fmt.Sprintf("http://127.0.0.1:%d/", port)
	noBrowser := len(os.Args) > 1 && os.Args[1] == "--server"
	if len(os.Args) > 2 && os.Args[1] == "--window" { // the window process (Windows)
		os.Exit(runNativeWindow(os.Args[2], dataDir()))
	}

	cleanupAfterUpdate()
	if len(os.Args) > 1 && os.Args[1] == "--after-update" {
		time.Sleep(1500 * time.Millisecond) // let the previous version release the port
		// the previous version may still be closing and keep its .old file locked — retry for a while
		go func() {
			for i := 0; i < 30; i++ {
				time.Sleep(2 * time.Second)
				cleanupAfterUpdate()
			}
		}()
	}
	dir := dataDir()
	if lf, err := os.OpenFile(filepath.Join(dir, "ritm.log"), os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644); err == nil {
		log.SetOutput(lf)
	}

	ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", port))
	if err != nil {
		ours, ver := runningVersion(url)
		if ours && ver != appVersion {
			// an older version is still running in the background: ask it to quit and take over
			c := http.Client{Timeout: 2 * time.Second}
			if resp, e := c.Post(url+"api/quit", "application/json", nil); e == nil {
				resp.Body.Close()
			}
			for i := 0; i < 30 && err != nil; i++ {
				time.Sleep(200 * time.Millisecond)
				ln, err = net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", port))
			}
		}
	}
	if err != nil {
		if ours, _ := runningVersion(url); ours {
			// let the running server open (and track) the window
			c := http.Client{Timeout: 3 * time.Second}
			if resp, e := c.Post(url+"api/show", "application/json", nil); e == nil {
				resp.Body.Close()
				if resp.StatusCode == 200 {
					return
				}
			}
			openWindow(url, dir)
			return
		}
		showError("Не удалось запустить «Ритм»: порт " + fmt.Sprint(port) + " занят другой программой.")
		return
	}
	store, err := NewStore(dir)
	if err != nil {
		showError("Не удалось открыть папку с данными: " + err.Error())
		return
	}
	ensureShortcuts()

	srv := &http.Server{Handler: store.handler(), ReadHeaderTimeout: 10 * time.Second}
	go func() {
		if err := srv.Serve(ln); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Println(err)
		}
	}()
	afterUpdate := len(os.Args) > 1 && os.Args[1] == "--after-update"
	if !noBrowser && !afterUpdate { // after an update the open window simply reloads
		openWindow(url, dir)
	}
	// shut down when no window has pinged for a while
	for {
		select {
		case <-quitCh:
			store.Flush()
			time.Sleep(300 * time.Millisecond)
			_ = srv.Close()
			return
		case <-time.After(5 * time.Second):
		}
		beatMu.Lock()
		idle := time.Since(lastBeat)
		if c := time.Since(lastWinClose); c < idle {
			idle = c
		}
		beatMu.Unlock()
		limit := 30 * time.Minute // a browser window: heartbeats can be throttled, so be patient
		if atomic.LoadInt32(&winEver) == 1 {
			limit = 90 * time.Second // our own window was closed
		}
		if !noBrowser && atomic.LoadInt32(&winCount) == 0 && idle > limit {
			store.Flush()
			_ = srv.Close()
			return
		}
	}
}
