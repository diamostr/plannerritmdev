//go:build darwin

package main

import (
	"archive/zip"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

func hidden(cmd *exec.Cmd) *exec.Cmd { return cmd }

func platformDataDir() string {
	home, err := os.UserHomeDir()
	if err != nil {
		return ""
	}
	return filepath.Join(home, "Library", "Application Support", "Ritm", "data")
}

// Ритм.app/Contents/MacOS/ritm → Ритм.app
func bundlePath() string {
	exe, err := os.Executable()
	if err != nil {
		return ""
	}
	exe, _ = filepath.EvalSymlinks(exe)
	p := filepath.Dir(filepath.Dir(filepath.Dir(exe)))
	if strings.HasSuffix(p, ".app") {
		return p
	}
	return ""
}

func resource(name string) string {
	if b := bundlePath(); b != "" {
		return filepath.Join(b, "Contents", "Resources", name)
	}
	return ""
}

// native window: a WKWebView created through JavaScript for Automation (no extra runtime needed)
const windowScript = `
ObjC.import('Cocoa'); ObjC.import('WebKit');
var env = $.NSProcessInfo.processInfo.environment;
function E(k){ var v = env.objectForKey(k); return v.isNil() ? '' : v.js; }
var url = E('RITM_URL'), icon = E('RITM_ICON'), dark = E('RITM_DARK') === '1';
var app = $.NSApplication.sharedApplication;
app.setActivationPolicy(0);
if (icon) { var img = $.NSImage.alloc.initWithContentsOfFile(icon); if (!img.isNil()) app.applicationIconImage = img; }
var wv = null;
ObjC.registerSubclass({ name: 'RitmDelegate', protocols: ['NSWindowDelegate'], methods: {
  'windowWillClose:': { types: ['void', ['id']], implementation: function (n) { $.NSApplication.sharedApplication.terminate(null); } },
  'zoomIn:': { types: ['void', ['id']], implementation: function (s) { wv.pageZoom = Math.min(2, wv.pageZoom + 0.1); } },
  'zoomOut:': { types: ['void', ['id']], implementation: function (s) { wv.pageZoom = Math.max(0.6, wv.pageZoom - 0.1); } },
  'zoomReset:': { types: ['void', ['id']], implementation: function (s) { wv.pageZoom = 1; } },
  'reloadPage:': { types: ['void', ['id']], implementation: function (s) { wv.reload; } }
}});
var del = $.RitmDelegate.alloc.init;
function item(t, a, k, m, target) { var it = $.NSMenuItem.alloc.initWithTitleActionKeyEquivalent(t, a, k); if (m !== undefined) it.keyEquivalentModifierMask = m; if (target) it.target = target; return it; }
var CMD = 1 << 20, SHIFT = 1 << 17, CTRL = 1 << 18;
var main = $.NSMenu.alloc.init;
function sub(title, items) { var mi = $.NSMenuItem.alloc.init; var m = $.NSMenu.alloc.initWithTitle(title); items.forEach(function (x) { m.addItem(x || $.NSMenuItem.separatorItem); }); mi.submenu = m; main.addItem(mi); }
sub('Ритм', [item('Скрыть Ритм', 'hide:', 'h'), null, item('Завершить Ритм', 'terminate:', 'q')]);
sub('Правка', [item('Отменить', 'undo:', 'z'), item('Повторить', 'redo:', 'z', CMD | SHIFT), null, item('Вырезать', 'cut:', 'x'), item('Копировать', 'copy:', 'c'), item('Вставить', 'paste:', 'v'), item('Выбрать всё', 'selectAll:', 'a')]);
sub('Вид', [item('Обновить', 'reloadPage:', 'r', CMD, del), null, item('Крупнее', 'zoomIn:', '=', CMD, del), item('Мельче', 'zoomOut:', '-', CMD, del), item('Обычный размер', 'zoomReset:', '0', CMD, del), null, item('Во весь экран', 'toggleFullScreen:', 'f', CMD | CTRL)]);
sub('Окно', [item('Свернуть', 'performMiniaturize:', 'm'), item('Закрыть', 'performClose:', 'w')]);
app.mainMenu = main;
var vf = $.NSScreen.mainScreen.visibleFrame;
var W = Math.min(1380, vf.size.width - 40), H = Math.min(880, vf.size.height - 40);
var rect = $.NSMakeRect(0, 0, W, H);
var win = $.NSWindow.alloc.initWithContentRectStyleMaskBackingDefer(rect, 1 | 2 | 4 | 8, 2, false);
win.title = 'Ритм';
win.minSize = $.NSMakeSize(860, 560);
win.releasedWhenClosed = false;
if (dark) win.appearance = $.NSAppearance.appearanceNamed('NSAppearanceNameDarkAqua');
var conf = $.WKWebViewConfiguration.alloc.init;
conf.applicationNameForUserAgent = 'RitmNativeWindow';
wv = $.WKWebView.alloc.initWithFrameConfiguration(rect, conf);
wv.autoresizingMask = 2 | 16;
win.contentView = wv;
win.delegate = del;
win.center;
win.setFrameAutosaveName('RitmMainWindow');
wv.loadRequest($.NSURLRequest.requestWithURL($.NSURL.URLWithString(url)));
win.makeKeyAndOrderFront(null);
app.activateIgnoringOtherApps(true);
app.run;
`

func chromiumBrowser() string {
	for _, a := range []string{"Google Chrome", "Microsoft Edge", "Yandex", "Brave Browser", "Vivaldi", "Chromium"} {
		for _, base := range []string{"/Applications", filepath.Join(os.Getenv("HOME"), "Applications")} {
			p := filepath.Join(base, a+".app")
			if _, err := os.Stat(p); err == nil {
				return p
			}
		}
	}
	return ""
}

func openWindow(url, dir string) {
	// 1) own native window
	script := filepath.Join(filepath.Dir(dir), "window.js")
	if os.WriteFile(script, []byte(windowScript), 0o644) == nil {
		cmd := exec.Command("/usr/bin/osascript", "-l", "JavaScript", script)
		dark := "0"
		if b, err := os.ReadFile(filepath.Join(dir, "theme")); err == nil && isDarkTheme(strings.TrimSpace(string(b))) {
			dark = "1"
		}
		cmd.Env = append(os.Environ(), "RITM_URL="+url, "RITM_ICON="+resource("ritm.icns"), "RITM_DARK="+dark)
		if err := cmd.Start(); err == nil {
			windowOpened()
			done := make(chan error, 1)
			go func() { err := cmd.Wait(); windowClosed(); done <- err }()
			select {
			case err := <-done:
				if err == nil {
					return // window opened and was closed quickly — nothing else to do
				}
				// script failed: fall through to a browser
			case <-time.After(2500 * time.Millisecond):
				return // window is running
			}
		}
	}
	// 2) Chromium-based browser in app mode
	if b := chromiumBrowser(); b != "" {
		profile := filepath.Join(filepath.Dir(dir), "window-profile")
		if exec.Command("open", "-na", b, "--args", "--app="+url, "--user-data-dir="+profile, "--window-size=1380,880", "--no-first-run", "--no-default-browser-check").Start() == nil {
			return
		}
	}
	// 3) default browser
	_ = exec.Command("open", url).Start()
}

func ensureShortcuts() {}

func showError(msg string) {
	_ = exec.Command("/usr/bin/osascript", "-e", fmt.Sprintf("display alert %q message %q as critical", "Ритм", msg)).Run()
}

const autostartSupported = true

func agentPlist() string {
	return filepath.Join(os.Getenv("HOME"), "Library", "LaunchAgents", "app.ritm.planner.plist")
}
func autostartEnabled() bool { _, err := os.Stat(agentPlist()); return err == nil }
func setAutostart(on bool) error {
	if !on {
		err := os.Remove(agentPlist())
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	target := bundlePath()
	if target == "" {
		return fmt.Errorf("приложение должно быть запущено из Ритм.app")
	}
	_ = os.MkdirAll(filepath.Dir(agentPlist()), 0o755)
	plist := `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>app.ritm.planner</string>
<key>ProgramArguments</key><array><string>/usr/bin/open</string><string>` + xmlEsc(target) + `</string></array>
<key>RunAtLoad</key><true/>
</dict></plist>`
	return os.WriteFile(agentPlist(), []byte(plist), 0o644)
}

func xmlEsc(s string) string {
	return strings.NewReplacer("&", "&amp;", "<", "&lt;", ">", "&gt;").Replace(s)
}

const updateAssetHint = "mac"

func cleanupAfterUpdate() {
	if b := bundlePath(); b != "" {
		_ = os.RemoveAll(b + ".old")
	}
}

// the update is a .zip with Ритм.app inside: unpack next to the current bundle and swap them
func applyUpdate(file string) error {
	b := bundlePath()
	if b == "" {
		return fmt.Errorf("приложение должно быть запущено из Ритм.app")
	}
	tmp := b + ".new"
	_ = os.RemoveAll(tmp)
	if err := unzip(file, tmp); err != nil {
		return err
	}
	var newApp string
	_ = filepath.Walk(tmp, func(p string, info os.FileInfo, err error) error {
		if err == nil && info.IsDir() && strings.HasSuffix(p, ".app") && newApp == "" {
			newApp = p
			return filepath.SkipDir
		}
		return nil
	})
	if newApp == "" {
		return fmt.Errorf("в архиве нет .app")
	}
	_ = os.RemoveAll(b + ".old")
	if err := os.Rename(b, b+".old"); err != nil {
		return err
	}
	if err := os.Rename(newApp, b); err != nil {
		_ = os.Rename(b+".old", b)
		return err
	}
	_ = os.RemoveAll(tmp)
	return exec.Command("open", "-n", b, "--args", "--after-update").Start()
}

func unzip(src, dst string) error {
	r, err := zip.OpenReader(src)
	if err != nil {
		return err
	}
	defer r.Close()
	for _, f := range r.File {
		p := filepath.Join(dst, f.Name)
		if !strings.HasPrefix(p, filepath.Clean(dst)+string(os.PathSeparator)) {
			return fmt.Errorf("недопустимый путь в архиве")
		}
		if f.FileInfo().IsDir() {
			_ = os.MkdirAll(p, 0o755)
			continue
		}
		_ = os.MkdirAll(filepath.Dir(p), 0o755)
		if f.Mode()&os.ModeSymlink != 0 {
			rc, _ := f.Open()
			t, _ := io.ReadAll(rc)
			rc.Close()
			_ = os.Symlink(string(t), p)
			continue
		}
		rc, err := f.Open()
		if err != nil {
			return err
		}
		mode := f.Mode().Perm()
		if mode == 0 {
			mode = 0o644
		}
		out, err := os.OpenFile(p, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, mode)
		if err != nil {
			rc.Close()
			return err
		}
		_, err = io.Copy(out, rc)
		out.Close()
		rc.Close()
		if err != nil {
			return err
		}
	}
	return nil
}

func runNativeWindow(url, dir string) int { return 1 }

func isAndroid() bool { return false }
