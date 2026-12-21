//go:build windows

package main

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

const createNoWindow = 0x08000000

func hidden(cmd *exec.Cmd) *exec.Cmd {
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
	return cmd
}

func findBrowser() string {
	cands := []string{}
	for _, env := range []string{"ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"} {
		base := os.Getenv(env)
		if base == "" {
			continue
		}
		cands = append(cands,
			filepath.Join(base, "Microsoft", "Edge", "Application", "msedge.exe"),
			filepath.Join(base, "Google", "Chrome", "Application", "chrome.exe"),
			filepath.Join(base, "Yandex", "YandexBrowser", "Application", "browser.exe"),
		)
	}
	for _, c := range cands {
		if _, err := os.Stat(c); err == nil {
			return c
		}
	}
	return ""
}

// openWindow opens the app in its own native window (WebView2), else Edge/Chrome "app" mode, else the default browser.
func openWindow(url, dir string) {
	if nativeWindow(url, dir) {
		return
	}
	if b := findBrowser(); b != "" {
		profile := filepath.Join(filepath.Dir(dir), "window-profile")
		cmd := exec.Command(b, "--app="+url, "--user-data-dir="+profile, "--window-size=1440,920",
			"--no-first-run", "--no-default-browser-check", "--disable-features=Translate")
		if err := cmd.Start(); err == nil {
			return
		}
	}
	_ = hidden(exec.Command("rundll32", "url.dll,FileProtocolHandler", url)).Start()
}

func psQuote(s string) string { return "'" + strings.ReplaceAll(s, "'", "''") + "'" }

// ensureShortcuts creates "Ритм" shortcuts on the Desktop and in the Start menu (once).
func ensureShortcuts() {
	exe, err := os.Executable()
	if err != nil {
		return
	}
	exeDir := filepath.Dir(exe)
	icon := filepath.Join(exeDir, "ritm.ico")
	marker := filepath.Join(exeDir, "data", ".shortcuts-"+fnvHash(exe))
	if _, err := os.Stat(marker); err == nil {
		return
	}
	iconLine := ""
	if _, err := os.Stat(icon); err == nil {
		iconLine = "$s.IconLocation = " + psQuote(icon+",0") + ";"
	}
	script := "$w = New-Object -ComObject WScript.Shell;" +
		"foreach ($d in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('Programs'))) {" +
		"$s = $w.CreateShortcut((Join-Path $d 'Ритм.lnk'));" +
		"$s.TargetPath = " + psQuote(exe) + ";" +
		"$s.WorkingDirectory = " + psQuote(exeDir) + ";" +
		"$s.Description = 'Ритм — планер';" + iconLine +
		"$s.Save() }"
	cmd := hidden(exec.Command("powershell", "-NoProfile", "-NonInteractive", "-Command", script))
	if err := cmd.Run(); err == nil {
		_ = os.WriteFile(marker, []byte("ok"), 0o644)
	}
}

func showError(msg string) {
	user32 := syscall.NewLazyDLL("user32.dll")
	mb := user32.NewProc("MessageBoxW")
	t, _ := syscall.UTF16PtrFromString(msg)
	c, _ := syscall.UTF16PtrFromString("Ритм")
	mb.Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(c)), 0x10)
}

const autostartSupported = true

func startupLink() string {
	return filepath.Join(os.Getenv("APPDATA"), "Microsoft", "Windows", "Start Menu", "Programs", "Startup", "Ритм.lnk")
}

func autostartEnabled() bool {
	_, err := os.Stat(startupLink())
	return err == nil
}

func setAutostart(on bool) error {
	if !on {
		err := os.Remove(startupLink())
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	icon := filepath.Join(filepath.Dir(exe), "ritm.ico")
	script := "$w = New-Object -ComObject WScript.Shell;" +
		"$s = $w.CreateShortcut(" + psQuote(startupLink()) + ");" +
		"$s.TargetPath = " + psQuote(exe) + ";" +
		"$s.WorkingDirectory = " + psQuote(filepath.Dir(exe)) + ";" +
		"$s.IconLocation = " + psQuote(icon+",0") + ";" +
		"$s.Save()"
	return hidden(exec.Command("powershell", "-NoProfile", "-NonInteractive", "-Command", script)).Run()
}

func platformDataDir() string { return "" }

const updateAssetHint = "windows"

// on Windows a running exe can be renamed but not overwritten.
// The previous exe may still be held by a window that stayed open after an update,
// so every update renames to a fresh name and the cleanup removes all leftovers it can.
func oldExePattern(exe string) string { return strings.TrimSuffix(exe, ".exe") + ".old*.exe" }

func cleanupAfterUpdate() {
	exe, err := os.Executable()
	if err != nil {
		return
	}
	matches, _ := filepath.Glob(oldExePattern(exe))
	for _, m := range matches {
		_ = os.Remove(m)
	}
}

func applyUpdate(file string) error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	base := strings.TrimSuffix(exe, ".exe")
	old := base + ".old.exe"
	if err := os.Remove(old); err != nil && !os.IsNotExist(err) {
		old = base + ".old-" + time.Now().Format("20060102-150405") + ".exe" // the usual name is still in use
	}
	if err := os.Rename(exe, old); err != nil {
		return err
	}
	if err := os.Rename(file, exe); err != nil {
		_ = os.Rename(old, exe)
		return err
	}
	return exec.Command(exe, "--after-update").Start()
}

func isAndroid() bool { return false }
