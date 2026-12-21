//go:build !windows && !darwin

package main

import (
	"context"
	"fmt"
	"net"
	"os"
	"os/exec"
	"time"
)

// The Android app starts this same binary (built for linux/arm64) with RITM_ANDROID=1 and RITM_DATA=<app files dir>.
// Android has no /etc/resolv.conf, so Go's resolver would fall back to localhost:53 — point it at public DNS instead.
func isAndroid() bool { return os.Getenv("RITM_ANDROID") == "1" }

func init() {
	if !isAndroid() {
		return
	}
	d := &net.Dialer{Timeout: 4 * time.Second}
	net.DefaultResolver = &net.Resolver{PreferGo: true, Dial: func(ctx context.Context, network, _ string) (net.Conn, error) {
		var last error
		for _, s := range []string{"77.88.8.8:53", "8.8.8.8:53", "1.1.1.1:53"} {
			c, err := d.DialContext(ctx, network, s)
			if err == nil {
				return c, nil
			}
			last = err
		}
		return nil, last
	}}
}

func openWindow(url, dir string) {
	if isAndroid() {
		return // the app itself is the window
	}
	_ = exec.Command("xdg-open", url).Start()
}
func ensureShortcuts()           {}
func showError(msg string)       { fmt.Println(msg) }

const autostartSupported = false

func autostartEnabled() bool     { return false }
func setAutostart(on bool) error { return nil }

func platformDataDir() string {
	if isAndroid() {
		return os.Getenv("RITM_DATA")
	}
	return ""
}
func cleanupAfterUpdate()     {}
func applyUpdate(file string) error {
	if isAndroid() {
		return nil // the app installs the downloaded .apk itself
	}
	return fmt.Errorf("обновление не поддерживается на этой системе")
}

const updateAssetHint = ""

func runNativeWindow(url, dir string) int { return 1 }
