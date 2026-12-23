package main

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

// A native recording remains in a private temporary directory until Stop
// retrieves it. The web UI saves the bytes through the existing task store.
const nativeVoiceLimit = 512 * 1024
const nativeVoiceDuration = 60 * time.Second

var voicePermission = errors.New("microphone permission denied")
var voiceBusy = errors.New("microphone already recording")
var voiceCancelled = errors.New("recording cancelled")

type nativeRecorder interface {
	authorize(context.Context) error
	start(string) error
	stop()
}

type voiceSession struct {
	mu            sync.Mutex
	rec           nativeRecorder
	id, dir       string
	wait          context.CancelFunc
	timer, expiry *time.Timer
	started       time.Time
	finished      bool
	data          string
	duration      int
	err           error
	limit         time.Duration
	cancelled     map[string]time.Time
}

func newVoiceSession(rec nativeRecorder) *voiceSession {
	return &voiceSession{rec: rec, limit: nativeVoiceDuration, cancelled: map[string]time.Time{}}
}

func (s *voiceSession) clearLocked() {
	if s.wait != nil {
		s.wait()
		s.wait = nil
	}
	if s.timer != nil {
		s.timer.Stop()
		s.timer = nil
	}
	if s.expiry != nil {
		s.expiry.Stop()
		s.expiry = nil
	}
	if !s.started.IsZero() && !s.finished {
		s.rec.stop()
	}
	if s.dir != "" {
		_ = os.RemoveAll(s.dir)
	}
	s.id, s.dir, s.data = "", "", ""
	s.started, s.finished, s.duration, s.err = time.Time{}, false, 0, nil
}

func (s *voiceSession) start(ctx context.Context, id string) error {
	s.mu.Lock()
	if until, ok := s.cancelled[id]; ok && time.Now().Before(until) {
		s.mu.Unlock()
		return voiceCancelled
	}
	if s.id != "" {
		s.mu.Unlock()
		return voiceBusy
	}
	s.id = id
	auth, cancel := context.WithTimeout(ctx, 2*time.Minute)
	s.wait = cancel
	s.mu.Unlock()

	err := s.rec.authorize(auth)
	// A cancelled modal or disconnected page cannot begin recording even
	// if macOS grants microphone permission afterwards.
	s.mu.Lock()
	defer s.mu.Unlock()
	defer cancel()
	if s.id != id {
		return voiceCancelled
	}
	if err == nil && auth.Err() != nil {
		err = voiceCancelled
	}
	if err != nil {
		s.clearLocked()
		return err
	}
	s.wait = nil
	dir, err := os.MkdirTemp("", "ritm-voice-")
	if err != nil {
		s.clearLocked()
		return err
	}
	s.dir = dir
	if err = s.rec.start(filepath.Join(dir, "note.m4a")); err != nil {
		s.clearLocked()
		return err
	}
	s.started = time.Now()
	// Enforce the limit on the native side, even when a hidden WebView is
	// throttled or has disappeared. Do not leave the microphone running.
	s.timer = time.AfterFunc(s.limit, func() {
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.id == id && !s.finished {
			s.finishLocked()
		}
	})
	return nil
}

func (s *voiceSession) finishLocked() {
	s.rec.stop()
	s.finished = true
	if s.timer != nil {
		s.timer.Stop()
		s.timer = nil
	}
	elapsed := time.Since(s.started)
	if elapsed > s.limit {
		elapsed = s.limit
	}
	s.duration = int(elapsed / time.Second)
	if elapsed > 0 && s.duration == 0 {
		s.duration = 1
	}
	path := filepath.Join(s.dir, "note.m4a")
	if info, err := os.Stat(path); err != nil || info.Size() == 0 || info.Size() > nativeVoiceLimit {
		s.err = errors.New("invalid recording size")
	} else if b, err := os.ReadFile(path); err != nil {
		s.err = err
	} else {
		s.data = "data:audio/mp4;base64," + base64.StdEncoding.EncodeToString(b)
	}
	_ = os.RemoveAll(s.dir)
	s.dir = ""
	// Keep a stopped-but-not-yet-retrieved clip briefly in memory only.
	id := s.id
	s.expiry = time.AfterFunc(2*time.Minute, func() {
		s.mu.Lock()
		defer s.mu.Unlock()
		if s.id == id {
			s.clearLocked()
		}
	})
}

func (s *voiceSession) stop(id string) (string, int, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if id != s.id || s.started.IsZero() {
		return "", 0, voiceCancelled
	}
	if !s.finished {
		s.finishLocked()
	}
	data, duration, err := s.data, s.duration, s.err
	s.clearLocked()
	return data, duration, err
}

func (s *voiceSession) cancel(id string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	// Cancel can arrive before Start if a user closes immediately, so retain
	// a short, bounded tombstone. Late start requests must not activate audio.
	now := time.Now()
	for key, until := range s.cancelled {
		if now.After(until) {
			delete(s.cancelled, key)
		}
	}
	if len(s.cancelled) >= 128 {
		var oldest string
		var deadline time.Time
		for key, until := range s.cancelled {
			if deadline.IsZero() || until.Before(deadline) {
				oldest, deadline = key, until
			}
		}
		delete(s.cancelled, oldest)
	}
	s.cancelled[id] = now.Add(3 * time.Minute)
	if id == s.id {
		s.clearLocked()
	}
}

var nativeVoiceID = regexp.MustCompile(`^[a-f0-9]{32}$`)

// In addition to the app's localOnly wrapper, a recording mutation must
// be an explicit same-origin JSON fetch. Cross-site forms and opaque/no-origin
// requests cannot activate the microphone.
func nativeVoiceHandlers(mux *http.ServeMux, rec nativeRecorder) {
	if rec == nil {
		mux.HandleFunc("/api/native-voice", func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodGet {
				http.Error(w, "method", 405)
				return
			}
			writeJSON(w, map[string]any{"available": false})
		})
		return
	}
	s := newVoiceSession(rec)
	mux.HandleFunc("/api/native-voice", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "method", 405)
			return
		}
		writeJSON(w, map[string]any{"available": true})
	})
	mux.HandleFunc("/api/native-voice/", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method", 405)
			return
		}
		if r.Header.Get("Origin") != "http://"+r.Host || !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") {
			http.Error(w, "forbidden", 403)
			return
		}
		var in struct {
			ID string `json:"id"`
		}
		if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1024)).Decode(&in); err != nil || !nativeVoiceID.MatchString(in.ID) {
			http.Error(w, "invalid recording id", 400)
			return
		}
		var data string
		var duration int
		var err error
		switch r.URL.Path {
		case "/api/native-voice/start":
			err = s.start(r.Context(), in.ID)
		case "/api/native-voice/stop":
			data, duration, err = s.stop(in.ID)
		case "/api/native-voice/cancel":
			s.cancel(in.ID)
		default:
			http.NotFound(w, r)
			return
		}
		code := ""
		if err != nil {
			switch {
			case errors.Is(err, voicePermission):
				code = "permission"
			case errors.Is(err, voiceBusy):
				code = "busy"
			case errors.Is(err, voiceCancelled):
				code = "cancelled"
			default:
				code = "recording"
			}
		}
		writeJSON(w, map[string]any{"ok": err == nil, "error": code, "data": data, "duration": duration})
	})
}
