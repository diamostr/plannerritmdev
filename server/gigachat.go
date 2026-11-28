package main

import (
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

// GigaChat (Sber): the authorization key is exchanged for a 30-minute access token,
// and both hosts use certificates of the Russian Trusted Root CA (НУЦ Минцифры).
const (
	gigaOAuth = "https://ngw.devices.sberbank.ru:9443/api/v2/oauth"
	gigaAPI   = "https://gigachat.devices.sberbank.ru/api/v1"
)

var gigaCAURLs = []string{
	"https://gu-st.ru/content/lending/russian_trusted_root_ca_pem.crt",
	"https://gu-st.ru/content/lending/russian_trusted_sub_ca_pem.crt",
}

var (
	gigaMu     sync.Mutex
	gigaTokens = map[string]gigaTok{}
	gigaHTTP   *http.Client
	gigaCAOK   bool
	gigaCATry  time.Time
)

type gigaTok struct {
	token string
	until time.Time
}

func gigaForget(key string) {
	key = strings.TrimPrefix(strings.TrimPrefix(key, "Basic "), "basic ")
	gigaMu.Lock()
	delete(gigaTokens, key)
	gigaMu.Unlock()
}

// gigaClient trusts the system roots plus the Russian CA (cached in the data folder, downloaded once).
func gigaClient() *http.Client {
	gigaMu.Lock()
	defer gigaMu.Unlock()
	if gigaHTTP != nil && (gigaCAOK || time.Since(gigaCATry) < 10*time.Minute) {
		return gigaHTTP // the CA download is retried at most every 10 minutes
	}
	gigaCATry = time.Now()
	pool, err := x509.SystemCertPool()
	if err != nil || pool == nil {
		pool = x509.NewCertPool()
	}
	gigaCAOK = addRussianCA(pool)
	gigaHTTP = &http.Client{Timeout: 10 * time.Minute, Transport: &http.Transport{
		Proxy:               http.ProxyFromEnvironment,
		TLSClientConfig:     &tls.Config{RootCAs: pool, MinVersion: tls.VersionTLS12},
		TLSHandshakeTimeout: 20 * time.Second,
	}}
	return gigaHTTP
}

func addRussianCA(pool *x509.CertPool) bool {
	file := filepath.Join(dataDir(), "russian_trusted_ca.pem")
	if b, err := os.ReadFile(file); err == nil && appendPEM(pool, b) {
		return true
	}
	c := &http.Client{Timeout: 10 * time.Second}
	var all []byte
	for _, u := range gigaCAURLs {
		resp, err := c.Get(u)
		if err != nil {
			continue
		}
		b, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
		resp.Body.Close()
		if resp.StatusCode == 200 && validCA(b) {
			all = append(all, b...)
			all = append(all, '\n')
		}
	}
	if len(all) == 0 || !appendPEM(pool, all) {
		return false
	}
	_ = os.WriteFile(file, all, 0o644)
	return true
}

// validCA accepts only CA certificates issued to "Russian Trusted ..." — nothing else is added to the pool.
func validCA(b []byte) bool {
	ok := false
	for {
		var blk *pem.Block
		blk, b = pem.Decode(b)
		if blk == nil {
			return ok
		}
		c, err := x509.ParseCertificate(blk.Bytes)
		if err != nil || !c.IsCA || !strings.HasPrefix(c.Subject.CommonName, "Russian Trusted") {
			return false
		}
		ok = true
	}
}

func appendPEM(pool *x509.CertPool, b []byte) bool {
	return validCA(b) && pool.AppendCertsFromPEM(b)
}

func uuid4() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	b[6] = b[6]&0x0f | 0x40
	b[8] = b[8]&0x3f | 0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[0:4], b[4:6], b[6:8], b[8:10], b[10:])
}

func gigaToken(r *http.Request, key, scope string) (string, error) {
	key = strings.TrimPrefix(strings.TrimPrefix(key, "Basic "), "basic ")
	gigaMu.Lock()
	t, ok := gigaTokens[key]
	gigaMu.Unlock()
	if ok && time.Now().Before(t.until) {
		return t.token, nil
	}
	if scope == "" {
		scope = "GIGACHAT_API_PERS"
	}
	req, _ := http.NewRequestWithContext(r.Context(), http.MethodPost, gigaOAuth, strings.NewReader(url.Values{"scope": {scope}}.Encode()))
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("RqUID", uuid4())
	req.Header.Set("Authorization", "Basic "+key)
	resp, err := gigaClient().Do(req)
	if err != nil {
		if strings.Contains(err.Error(), "certificate") {
			return "", errors.New("Не удалось проверить сертификат GigaChat. Установите сертификат НУЦ Минцифры (gosuslugi.ru/crt) и перезапустите Ритм")
		}
		return "", errors.New("Нет соединения с GigaChat: " + err.Error())
	}
	defer resp.Body.Close()
	var out struct {
		AccessToken string `json:"access_token"`
		ExpiresAt   int64  `json:"expires_at"`
		Message     string `json:"message"`
	}
	_ = json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&out)
	if resp.StatusCode != 200 || out.AccessToken == "" {
		if resp.StatusCode == 400 || resp.StatusCode == 401 {
			return "", errors.New("GigaChat не принял ключ авторизации — скопируйте его заново в личном кабинете (проект GigaChat API → «Ключ авторизации»)")
		}
		return "", fmt.Errorf("GigaChat: ошибка авторизации %d %s", resp.StatusCode, out.Message)
	}
	until := time.Now().Add(25 * time.Minute)
	if out.ExpiresAt > 0 {
		until = time.UnixMilli(out.ExpiresAt).Add(-time.Minute)
	}
	gigaMu.Lock()
	gigaTokens[key] = gigaTok{out.AccessToken, until}
	gigaMu.Unlock()
	return out.AccessToken, nil
}
