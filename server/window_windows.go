//go:build windows

package main

// Own native window on Windows: a plain Win32 window hosting Microsoft WebView2
// (the system web engine that ships with Windows 10/11). No Edge icon in the taskbar,
// the window carries the «Ритм» icon and name. Pure stdlib: the WebView2 runtime DLL is
// loaded directly, without WebView2Loader.dll.
//
// The window runs in a separate process (`Ритм.exe --window <url>`), so the server keeps
// working exactly as before. If anything fails before the page is shown, the process
// exits with a non-zero code and openWindow falls back to Edge/Chrome in --app mode.

import (
	"encoding/json"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

var (
	k32      = syscall.NewLazyDLL("kernel32.dll")
	u32      = syscall.NewLazyDLL("user32.dll")
	ole32    = syscall.NewLazyDLL("ole32.dll")
	gdi32    = syscall.NewLazyDLL("gdi32.dll")
	dwmapi   = syscall.NewLazyDLL("dwmapi.dll")
	shell32w = syscall.NewLazyDLL("shell32.dll")

	pGetModuleHandleW   = k32.NewProc("GetModuleHandleW")
	pLoadLibraryExW     = k32.NewProc("LoadLibraryExW")
	pRegisterClassExW   = u32.NewProc("RegisterClassExW")
	pCreateWindowExW    = u32.NewProc("CreateWindowExW")
	pDefWindowProcW     = u32.NewProc("DefWindowProcW")
	pShowWindow         = u32.NewProc("ShowWindow")
	pUpdateWindow       = u32.NewProc("UpdateWindow")
	pDestroyWindow      = u32.NewProc("DestroyWindow")
	pGetMessageW        = u32.NewProc("GetMessageW")
	pTranslateMessage   = u32.NewProc("TranslateMessage")
	pDispatchMessageW   = u32.NewProc("DispatchMessageW")
	pPostQuitMessage    = u32.NewProc("PostQuitMessage")
	pGetClientRect      = u32.NewProc("GetClientRect")
	pLoadImageW         = u32.NewProc("LoadImageW")
	pLoadCursorW        = u32.NewProc("LoadCursorW")
	pGetSystemMetrics   = u32.NewProc("GetSystemMetrics")
	pGetWindowPlacement = u32.NewProc("GetWindowPlacement")
	pSetWindowPlacement = u32.NewProc("SetWindowPlacement")
	pMonitorFromRect    = u32.NewProc("MonitorFromRect")
	pSetDpiCtx          = u32.NewProc("SetProcessDpiAwarenessContext")
	pGetDpiForSystem    = u32.NewProc("GetDpiForSystem")
	pSetForeground      = u32.NewProc("SetForegroundWindow")
	pCoInitializeEx     = ole32.NewProc("CoInitializeEx")
	pCoTaskMemFree      = ole32.NewProc("CoTaskMemFree")
	pCreateSolidBrush   = gdi32.NewProc("CreateSolidBrush")
	pDwmSetWindowAttr   = dwmapi.NewProc("DwmSetWindowAttribute")
	pSetAppID           = shell32w.NewProc("SetCurrentProcessExplicitAppUserModelID")
)

const (
	wmDestroy       = 0x0002
	wmMove          = 0x0003
	wmSize          = 0x0005
	wmSetFocus      = 0x0007
	wmClose         = 0x0010
	wmGetMinMaxInfo = 0x0024
)

type wRect struct{ Left, Top, Right, Bottom int32 }
type wPoint struct{ X, Y int32 }
type wMsg struct {
	Hwnd    uintptr
	Message uint32
	WParam  uintptr
	LParam  uintptr
	Time    uint32
	Pt      wPoint
	_       uint32
}
type wndClassEx struct {
	Size       uint32
	Style      uint32
	WndProc    uintptr
	ClsExtra   int32
	WndExtra   int32
	Instance   uintptr
	Icon       uintptr
	Cursor     uintptr
	Background uintptr
	MenuName   *uint16
	ClassName  *uint16
	IconSm     uintptr
}
type windowPlacement struct {
	Length         uint32
	Flags          uint32
	ShowCmd        uint32
	MinPosition    wPoint
	MaxPosition    wPoint
	NormalPosition wRect
}
type minMaxInfo struct {
	Reserved, MaxSize, MaxPosition, MinTrackSize, MaxTrackSize wPoint
}

// ---- minimal COM plumbing ----

// comVtbl calls method #idx of a COM object.
func comCall(obj uintptr, idx int, args ...uintptr) uintptr {
	vtbl := *(*uintptr)(unsafe.Pointer(obj))
	fn := *(*uintptr)(unsafe.Pointer(vtbl + uintptr(idx)*unsafe.Sizeof(uintptr(0))))
	r, _, _ := syscall.SyscallN(fn, append([]uintptr{obj}, args...)...)
	return r
}

// comHandler is a Go-implemented COM callback object (IUnknown + Invoke).
type comHandler struct {
	vtbl *[4]uintptr
	refs int32
}

var (
	cbQI      = syscall.NewCallback(func(this, iid, out uintptr) uintptr { *(*uintptr)(unsafe.Pointer(out)) = this; return 0 })
	cbAddRef  = syscall.NewCallback(func(this uintptr) uintptr { return 1 })
	cbRelease = syscall.NewCallback(func(this uintptr) uintptr { return 1 })
	keepAlive []any
)

func newHandler(invoke uintptr) uintptr {
	h := &comHandler{vtbl: &[4]uintptr{cbQI, cbAddRef, cbRelease, invoke}, refs: 1}
	keepAlive = append(keepAlive, h) // keep it out of the GC's reach for the whole process lifetime
	return uintptr(unsafe.Pointer(h))
}

// ---- the window ----

var (
	wvHwnd       uintptr
	wvController uintptr
	wvView       uintptr
	wvURL        string
	wvDir        string
	wvDark       bool
	wvShown      bool
)

func utf16(s string) *uint16 { p, _ := syscall.UTF16PtrFromString(s); return p }

func ptrToString(p uintptr) string {
	if p == 0 {
		return ""
	}
	var s []uint16
	for i := uintptr(0); ; i += 2 {
		c := *(*uint16)(unsafe.Pointer(p + i))
		if c == 0 {
			break
		}
		s = append(s, c)
	}
	return syscall.UTF16ToString(s)
}

// findWebView2 returns the path of EmbeddedBrowserWebView.dll of the newest installed WebView2 runtime.
func findWebView2() string {
	best, bestVer := "", []int(nil)
	for _, env := range []string{"ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"} {
		base := os.Getenv(env)
		if base == "" {
			continue
		}
		root := filepath.Join(base, "Microsoft", "EdgeWebView", "Application")
		entries, err := os.ReadDir(root)
		if err != nil {
			continue
		}
		for _, e := range entries {
			ver := parseVer(e.Name())
			if !e.IsDir() || ver == nil {
				continue
			}
			dll := filepath.Join(root, e.Name(), "EBWebView", "x64", "EmbeddedBrowserWebView.dll")
			if _, err := os.Stat(dll); err != nil {
				continue
			}
			if bestVer == nil || verLess(bestVer, ver) {
				best, bestVer = dll, ver
			}
		}
	}
	return best
}

func parseVer(s string) []int {
	parts := strings.Split(s, ".")
	if len(parts) != 4 {
		return nil
	}
	out := make([]int, 4)
	for i, p := range parts {
		n, err := strconv.Atoi(p)
		if err != nil {
			return nil
		}
		out[i] = n
	}
	return out
}

func verLess(a, b []int) bool {
	for i := range a {
		if a[i] != b[i] {
			return a[i] < b[i]
		}
	}
	return false
}

func fail(why string) {
	log.Println("native window:", why)
	if wvHwnd != 0 && !wvShown {
		pPostQuitMessage.Call(2)
		return
	}
	os.Exit(2)
}

func resizeWebView() {
	if wvController == 0 {
		return
	}
	var r wRect
	pGetClientRect.Call(wvHwnd, uintptr(unsafe.Pointer(&r)))
	comCall(wvController, 6, uintptr(unsafe.Pointer(&r))) // put_Bounds
}

func placementFile() string { return filepath.Join(wvDir, "window.json") }

func savePlacement() {
	var wp windowPlacement
	wp.Length = uint32(unsafe.Sizeof(wp))
	if r, _, _ := pGetWindowPlacement.Call(wvHwnd, uintptr(unsafe.Pointer(&wp))); r == 0 {
		return
	}
	b, _ := json.Marshal(map[string]any{"r": wp.NormalPosition, "max": wp.ShowCmd == 3})
	_ = os.WriteFile(placementFile(), b, 0o644)
}

func restorePlacement() (show uintptr) {
	show = 1 // SW_SHOWNORMAL
	b, err := os.ReadFile(placementFile())
	if err != nil {
		return
	}
	var p struct {
		R   wRect
		Max bool
	}
	if json.Unmarshal(b, &p) != nil || p.R.Right-p.R.Left < 400 || p.R.Bottom-p.R.Top < 300 {
		return
	}
	if m, _, _ := pMonitorFromRect.Call(uintptr(unsafe.Pointer(&p.R)), 0); m == 0 {
		return // that monitor is gone
	}
	var wp windowPlacement
	wp.Length = uint32(unsafe.Sizeof(wp))
	pGetWindowPlacement.Call(wvHwnd, uintptr(unsafe.Pointer(&wp)))
	wp.NormalPosition = p.R
	wp.ShowCmd = 0 // keep hidden, ShowWindow below
	pSetWindowPlacement.Call(wvHwnd, uintptr(unsafe.Pointer(&wp)))
	if p.Max {
		show = 3 // SW_SHOWMAXIMIZED
	}
	return
}

func wndProc(hwnd, msg, wp, lp uintptr) uintptr {
	switch msg {
	case wmSize:
		resizeWebView()
	case wmMove:
		if wvController != 0 {
			comCall(wvController, 23) // NotifyParentWindowPositionChanged
		}
	case wmSetFocus:
		if wvController != 0 {
			comCall(wvController, 12, 0) // MoveFocus(PROGRAMMATIC)
		}
	case wmGetMinMaxInfo:
		mmi := (*minMaxInfo)(unsafe.Pointer(lp))
		mmi.MinTrackSize = wPoint{760, 520}
	case wmClose:
		savePlacement()
		if wvController != 0 {
			comCall(wvController, 24) // Close
			wvController = 0
		}
		pDestroyWindow.Call(hwnd)
		return 0
	case wmDestroy:
		pPostQuitMessage.Call(0)
		return 0
	}
	r, _, _ := pDefWindowProcW.Call(hwnd, msg, wp, lp)
	return r
}

func onNewWindow(this, sender, args uintptr) uintptr {
	// links with target=_blank / window.open → the default browser
	var uri uintptr
	if comCall(args, 3, uintptr(unsafe.Pointer(&uri))) == 0 { // get_Uri
		u := ptrToString(uri)
		pCoTaskMemFree.Call(uri)
		if strings.HasPrefix(u, "http://") || strings.HasPrefix(u, "https://") || strings.HasPrefix(u, "mailto:") {
			_ = hidden(exec.Command("rundll32", "url.dll,FileProtocolHandler", u)).Start()
		}
	}
	comCall(args, 6, 1) // put_Handled(TRUE)
	return 0
}

// the app's own page gets location (weather), notifications and clipboard without asking every time
func onPermission(this, sender, args uintptr) uintptr {
	var uri uintptr
	var kind int32
	if comCall(args, 3, uintptr(unsafe.Pointer(&uri))) != 0 { // get_Uri
		return 0
	}
	u := ptrToString(uri)
	pCoTaskMemFree.Call(uri)
	comCall(args, 4, uintptr(unsafe.Pointer(&kind)))                               // get_PermissionKind
	if strings.HasPrefix(u, wvOrigin()) && (kind == 3 || kind == 4 || kind == 6) { // geolocation, notifications, clipboard read
		comCall(args, 7, 1) // put_State(ALLOW)
	}
	return 0
}

func wvOrigin() string {
	if i := strings.Index(wvURL[len("http://"):], "/"); i >= 0 {
		return wvURL[:len("http://")+i+1]
	}
	return wvURL
}

func onController(this, hr, controller uintptr) uintptr {
	if int32(hr) < 0 || controller == 0 {
		fail("controller: 0x" + strconv.FormatUint(uint64(uint32(hr)), 16))
		return 0
	}
	comCall(controller, 1) // AddRef
	wvController = controller

	// background colour while the page loads (ICoreWebView2Controller2), avoids a white flash in the dark theme
	iidController2 := [16]byte{0x3e, 0x90, 0x79, 0xc9, 0xca, 0xd4, 0x28, 0x42, 0x92, 0xeb, 0x47, 0xee, 0x3f, 0xa9, 0x6e, 0xab}
	var c2 uintptr
	if comCall(controller, 0, uintptr(unsafe.Pointer(&iidController2[0])), uintptr(unsafe.Pointer(&c2))) == 0 && c2 != 0 {
		col := uintptr(0xFFFFFFFF) // A,R,G,B bytes: opaque white
		if wvDark {
			col = 0xFF + 0x0f<<8 + 0x17<<16 + 0x2a<<24 // #0f172a
		}
		comCall(c2, 27, col) // put_DefaultBackgroundColor
		comCall(c2, 2)
	}

	comCall(controller, 25, uintptr(unsafe.Pointer(&wvView))) // get_CoreWebView2
	if wvView == 0 {
		fail("no CoreWebView2")
		return 0
	}
	var settings uintptr
	if comCall(wvView, 3, uintptr(unsafe.Pointer(&settings))) == 0 && settings != 0 { // get_Settings
		comCall(settings, 10, 0) // put_IsStatusBarEnabled(FALSE): no URL popup in the corner
		comCall(settings, 2)
	}
	var token int64
	comCall(wvView, 23, newHandler(syscall.NewCallback(onPermission)), uintptr(unsafe.Pointer(&token))) // add_PermissionRequested
	comCall(wvView, 44, newHandler(syscall.NewCallback(onNewWindow)), uintptr(unsafe.Pointer(&token)))  // add_NewWindowRequested
	resizeWebView()
	comCall(controller, 4, 1)                                 // put_IsVisible(TRUE)
	comCall(wvView, 5, uintptr(unsafe.Pointer(utf16(wvURL)))) // Navigate
	comCall(controller, 12, 0)                                // focus
	wvShown = true
	_, _ = os.Stdout.WriteString("ok\n") // tells the launching process that the window is up
	return 0
}

func onEnvironment(this, hr, env uintptr) uintptr {
	if int32(hr) < 0 || env == 0 {
		fail("environment: 0x" + strconv.FormatUint(uint64(uint32(hr)), 16))
		return 0
	}
	r := comCall(env, 3, wvHwnd, newHandler(syscall.NewCallback(onController))) // CreateCoreWebView2Controller
	if int32(r) < 0 {
		fail("CreateCoreWebView2Controller: 0x" + strconv.FormatUint(uint64(uint32(r)), 16))
	}
	return 0
}

// runNativeWindow is the entry point of `Ритм.exe --window <url>`. Returns the exit code.
func runNativeWindow(url, dir string) int {
	runtime.LockOSThread()
	wvURL, wvDir = url, dir
	if lf, err := os.OpenFile(filepath.Join(dir, "window.log"), os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o644); err == nil {
		log.SetOutput(lf)
	}
	if b, err := os.ReadFile(filepath.Join(dir, "theme")); err == nil && isDarkTheme(strings.TrimSpace(string(b))) {
		wvDark = true
	}
	dll := findWebView2()
	if dll == "" {
		log.Println("native window: WebView2 runtime not found")
		return 2
	}
	pSetAppID.Call(uintptr(unsafe.Pointer(utf16("Ritm.Planner"))))
	pSetDpiCtx.Call(^uintptr(3)) // DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2 (-4)
	pCoInitializeEx.Call(0, 2)   // COINIT_APARTMENTTHREADED

	inst, _, _ := pGetModuleHandleW.Call(0)
	icon, _, _ := pLoadImageW.Call(inst, 1, 1, 0, 0, 0x40) // IMAGE_ICON, LR_DEFAULTSIZE
	iconSm, _, _ := pLoadImageW.Call(inst, 1, 1, 16, 16, 0)
	cursor, _, _ := pLoadCursorW.Call(0, 32512) // IDC_ARROW
	bgColor := uintptr(0xFFFFFF)
	if wvDark {
		bgColor = 0x2a170f // COLORREF is 0x00BBGGRR → #0f172a
	}
	brush, _, _ := pCreateSolidBrush.Call(bgColor)
	className := utf16("RitmWindow")
	wc := wndClassEx{
		Style: 0x0003, WndProc: syscall.NewCallback(wndProc), Instance: inst,
		Icon: icon, IconSm: iconSm, Cursor: cursor, Background: brush, ClassName: className,
	}
	wc.Size = uint32(unsafe.Sizeof(wc))
	if r, _, _ := pRegisterClassExW.Call(uintptr(unsafe.Pointer(&wc))); r == 0 {
		log.Println("native window: RegisterClassEx failed")
		return 2
	}

	dpi := uintptr(96)
	if d, _, _ := pGetDpiForSystem.Call(); d != 0 {
		dpi = d
	}
	scr := func(i uintptr) int32 { v, _, _ := pGetSystemMetrics.Call(i); return int32(v) }
	sw, sh := scr(0), scr(1)
	w, h := int32(1440*dpi/96), int32(920*dpi/96)
	if w > sw-40 {
		w = sw - 40
	}
	if h > sh-80 {
		h = sh - 80
	}
	x, y := (sw-w)/2, (sh-h)/2
	if y < 0 {
		y = 0
	}
	hwnd, _, _ := pCreateWindowExW.Call(0, uintptr(unsafe.Pointer(className)), uintptr(unsafe.Pointer(utf16("Ритм"))),
		0x00CF0000, // WS_OVERLAPPEDWINDOW
		uintptr(x), uintptr(y), uintptr(w), uintptr(h), 0, 0, inst, 0)
	if hwnd == 0 {
		log.Println("native window: CreateWindowEx failed")
		return 2
	}
	wvHwnd = hwnd
	if wvDark {
		on := int32(1)
		pDwmSetWindowAttr.Call(hwnd, 20, uintptr(unsafe.Pointer(&on)), 4) // DWMWA_USE_IMMERSIVE_DARK_MODE
	}

	// load the runtime and create the environment
	h2, _, err := pLoadLibraryExW.Call(uintptr(unsafe.Pointer(utf16(dll))), 0, 0x8) // LOAD_WITH_ALTERED_SEARCH_PATH
	if h2 == 0 {
		log.Println("native window: cannot load", dll, err)
		return 2
	}
	create, err := syscall.GetProcAddress(syscall.Handle(h2), "CreateWebViewEnvironmentWithOptionsInternal")
	if err != nil {
		log.Println("native window: no entry point:", err)
		return 2
	}
	profile := filepath.Join(filepath.Dir(dir), "webview-profile")
	_ = os.MkdirAll(profile, 0o755)
	r, _, _ := syscall.SyscallN(create, 1, 0, uintptr(unsafe.Pointer(utf16(profile))), 0,
		newHandler(syscall.NewCallback(onEnvironment)))
	if int32(r) < 0 {
		log.Println("native window: create environment: 0x" + strconv.FormatUint(uint64(uint32(r)), 16))
		return 2
	}

	show := restorePlacement()
	pShowWindow.Call(hwnd, show)
	pUpdateWindow.Call(hwnd)
	pSetForeground.Call(hwnd)

	// if the page never shows up, give up so that the caller can fall back to a browser
	go func() {
		time.Sleep(20 * time.Second)
		if !wvShown {
			log.Println("native window: timeout")
			os.Exit(2)
		}
	}()

	var m wMsg
	for {
		r, _, _ := pGetMessageW.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
		if int32(r) <= 0 {
			break
		}
		pTranslateMessage.Call(uintptr(unsafe.Pointer(&m)))
		pDispatchMessageW.Call(uintptr(unsafe.Pointer(&m)))
	}
	return int(m.WParam)
}

// nativeWindow starts the window process; true if it is up (or was opened and closed normally).
func nativeWindow(url, dir string) bool {
	if _, err := os.Stat(filepath.Join(dir, "use-browser")); err == nil {
		return false // escape hatch: create data\use-browser to go back to the Edge/Chrome window
	}
	if findWebView2() == "" {
		return false
	}
	exe, err := os.Executable()
	if err != nil {
		return false
	}
	pr, pw, err := os.Pipe()
	if err != nil {
		return false
	}
	cmd := exec.Command(exe, "--window", url)
	cmd.Stdout = pw
	if cmd.Start() != nil {
		pr.Close()
		pw.Close()
		return false
	}
	pw.Close()
	windowOpened()
	go func() { _ = cmd.Wait(); windowClosed() }()
	ok := make(chan bool, 1)
	go func() {
		buf := make([]byte, 3)
		n, _ := pr.Read(buf)
		ok <- n > 0
		pr.Close()
	}()
	select {
	case v := <-ok:
		return v
	case <-time.After(25 * time.Second):
		_ = cmd.Process.Kill()
		return false
	}
}
