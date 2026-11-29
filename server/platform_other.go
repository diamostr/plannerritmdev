//go:build !windows && !darwin

package main

import (
	"fmt"
	"os/exec"
)

func openWindow(url, dir string) { _ = exec.Command("xdg-open", url).Start() }
func ensureShortcuts()           {}
func showError(msg string)       { fmt.Println(msg) }

const autostartSupported = false

func autostartEnabled() bool     { return false }
func setAutostart(on bool) error { return nil }

func platformDataDir() string { return "" }
func cleanupAfterUpdate()     {}
func applyUpdate(file string) error {
	return fmt.Errorf("обновление не поддерживается на этой системе")
}

const updateAssetHint = ""

func runNativeWindow(url, dir string) int { return 1 }
