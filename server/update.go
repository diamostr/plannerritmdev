package main

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"time"
)

// Updates come from GitHub Releases of a public repository.
// Asset naming: Windows — an .exe whose name contains "win"; macOS — a .zip whose name contains "mac".
type ghRelease struct {
	Tag     string `json:"tag_name"`
	Name    string `json:"name"`
	Body    string `json:"body"`
	HTMLURL string `json:"html_url"`
	Draft   bool   `json:"draft"`
	Pre     bool   `json:"prerelease"`
	Assets  []struct {
		Name   string `json:"name"`
		URL    string `json:"browser_download_url"`
		APIURL string `json:"url"`
		Size   int64  `json:"size"`
	} `json:"assets"`
}

var repoRe = regexp.MustCompile(`^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$`)

func normRepo(s string) string {
	s = strings.TrimSpace(s)
	s = strings.TrimPrefix(s, "https://")
	s = strings.TrimPrefix(s, "http://")
	s = strings.TrimPrefix(s, "github.com/")
	s = strings.TrimSuffix(strings.TrimSuffix(s, "/"), ".git")
	return s
}

func latestRelease(repo, token string) (*ghRelease, error) {
	req, _ := http.NewRequest(http.MethodGet, "https://api.github.com/repos/"+repo+"/releases/latest", nil)
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "Ritm-planner/"+appVersion)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	resp, err := netClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode == 404 {
		if token == "" {
			return nil, fmt.Errorf("репозиторий %s не найден или закрытый — сделайте его публичным или укажите токен GitHub", repo)
		}
		return nil, fmt.Errorf("нет доступа к релизам %s (проверьте токен) или релизов ещё нет", repo)
	}
	if resp.StatusCode == 401 {
		return nil, fmt.Errorf("токен GitHub недействителен")
	}
	if resp.StatusCode != 200 {
		return nil, fmt.Errorf("GitHub ответил %d", resp.StatusCode)
	}
	var r ghRelease
	return &r, json.NewDecoder(resp.Body).Decode(&r)
}

// returns the asset for this OS; with a token the API url is used (works for private repos)
func pickAsset(r *ghRelease, token string) (name, url string, size int64) {
	for _, a := range r.Assets {
		n := strings.ToLower(a.Name)
		ok := (runtime.GOOS == "windows" && strings.HasSuffix(n, ".exe") && strings.Contains(n, "win")) ||
			(runtime.GOOS == "darwin" && strings.HasSuffix(n, ".zip") && strings.Contains(n, "mac")) ||
			(isAndroid() && strings.HasSuffix(n, ".apk"))
		if ok {
			if token != "" && a.APIURL != "" {
				return a.Name, a.APIURL, a.Size
			}
			return a.Name, a.URL, a.Size
		}
	}
	return "", "", 0
}

// "v1.10.2" > "1.9"
func newerVersion(a, b string) bool {
	pa, pb := verParts(a), verParts(b)
	for i := 0; i < 3; i++ {
		if pa[i] != pb[i] {
			return pa[i] > pb[i]
		}
	}
	return false
}
func verParts(v string) [3]int {
	v = strings.TrimLeft(strings.TrimSpace(v), "vV")
	var out [3]int
	for i, p := range strings.SplitN(v, ".", 3) {
		n, _ := strconv.Atoi(strings.TrimFunc(p, func(r rune) bool { return r < '0' || r > '9' }))
		out[i] = n
	}
	return out
}

func (s *Store) updateHandlers(mux *http.ServeMux) {
	mux.HandleFunc("/api/update/check", func(w http.ResponseWriter, r *http.Request) {
		repo := normRepo(r.URL.Query().Get("repo"))
		token := strings.TrimSpace(r.Header.Get("X-GitHub-Token"))
		if !repoRe.MatchString(repo) {
			jsonErr(w, 400, "Укажите репозиторий в формате владелец/название")
			return
		}
		rel, err := latestRelease(repo, token)
		if err != nil {
			jsonErr(w, 502, err.Error())
			return
		}
		name, _, size := pickAsset(rel, token)
		writeJSON(w, map[string]any{"current": appVersion, "latest": strings.TrimLeft(rel.Tag, "vV"), "newer": newerVersion(rel.Tag, appVersion),
			"notes": rel.Body, "title": rel.Name, "page": rel.HTMLURL, "asset": name, "size": size, "os": runtime.GOOS})
	})
	mux.HandleFunc("/api/update/install", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "method", 405)
			return
		}
		var in struct {
			Repo  string `json:"repo"`
			Token string `json:"token"`
		}
		_ = json.NewDecoder(r.Body).Decode(&in)
		repo := normRepo(in.Repo)
		if !repoRe.MatchString(repo) {
			jsonErr(w, 400, "Неверный репозиторий")
			return
		}
		token := strings.TrimSpace(in.Token)
		rel, err := latestRelease(repo, token)
		if err != nil {
			jsonErr(w, 502, err.Error())
			return
		}
		name, url, _ := pickAsset(rel, token)
		if url == "" {
			jsonErr(w, 404, "В релизе нет файла для этой системы ("+runtime.GOOS+")")
			return
		}
		exe, _ := os.Executable()
		dl := filepath.Join(filepath.Dir(exe), "."+name+".download")
		if runtime.GOOS == "darwin" {
			dl = filepath.Join(filepath.Dir(s.dir), name+".download")
		}
		if isAndroid() {
			dl = filepath.Join(s.dir, "update.apk")
		}
		if err := download(url, dl, token); err != nil {
			jsonErr(w, 502, "Не удалось скачать обновление: "+err.Error())
			return
		}
		s.Flush()
		if err := applyUpdate(dl); err != nil {
			log.Println("update apply:", err)
			jsonErr(w, 500, "Не удалось установить: "+err.Error())
			return
		}
		if isAndroid() { // the Android app takes the file from here and shows the system installer
			writeJSON(w, map[string]any{"ok": true, "version": rel.Tag, "apk": true})
			return
		}
		writeJSON(w, map[string]any{"ok": true, "version": rel.Tag})
		go func() {
			time.Sleep(800 * time.Millisecond)
			select {
			case quitCh <- struct{}{}:
			default:
			}
		}()
	})
}

func download(url, dst, token string) error {
	c := &http.Client{Timeout: 10 * time.Minute}
	req, _ := http.NewRequest(http.MethodGet, url, nil)
	req.Header.Set("User-Agent", "Ritm-planner/"+appVersion)
	if token != "" && strings.HasPrefix(url, "https://api.github.com/") {
		req.Header.Set("Authorization", "Bearer "+token)
		req.Header.Set("Accept", "application/octet-stream")
	}
	resp, err := c.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	f, err := os.OpenFile(dst, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o755)
	if err != nil {
		return err
	}
	n, err := io.Copy(f, resp.Body)
	f.Close()
	if err == nil && n < 1024*100 {
		err = fmt.Errorf("файл слишком маленький (%d байт)", n)
	}
	if err != nil {
		os.Remove(dst)
	}
	return err
}
