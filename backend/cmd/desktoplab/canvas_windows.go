package main

import (
	"context"
	"errors"
	"regexp"
	"strings"
	"time"
	"unicode"
	"unsafe"

	"github.com/egoist/mygo"
	"golang.org/x/sys/windows"
)

// All entries are owned by MyGo's UI thread. Reserve the canvas before its
// page loads, so two close-together menu clicks cannot create two editors.
type canvasWindow struct {
	id       string
	saving   bool
	dark     bool
	removing map[string]bool
}

func (a *workspace) SetDarkTheme(ctx context.Context, dark bool) {
	mygo.RunOnMain(func() {
		win := mygo.CallerWindow(ctx)
		state := a.windows[win]
		if state == nil {
			return
		}
		state.dark = dark
		// MyGo applies its global theme to every title bar. Keep the main
		// window in charge of menus and restore each editor's own caption.
		if win == a.main {
			source := mygo.ThemeLight
			if dark {
				source = mygo.ThemeDark
			}
			mygo.Theme.SetSource(source)
		}
		for w, editor := range a.windows {
			if w == a.main || w.IsDestroyed() {
				continue
			}
			var flag int32
			if editor.dark {
				flag = 1
			}
			// Older Windows versions fall back to the system title bar.
			_ = windows.DwmSetWindowAttribute(windows.HWND(w.NativeHandle()), windows.DWMWA_USE_IMMERSIVE_DARK_MODE, unsafe.Pointer(&flag), uint32(unsafe.Sizeof(flag)))
		}
	})
}

var canvasWindowID = regexp.MustCompile(`^[A-Za-z0-9_-]{1,128}$`)

func (a *workspace) newWindow(id, script string) *mygo.Window {
	route, title := "/", "千寻聚合 · 正在打开工作区"
	if id != "" {
		route = "/#/canvas/" + id
		title = "千寻聚合 · 正在打开画布"
	}
	win := mygo.NewWindow(mygo.WindowOptions{
		Title: title, Hidden: a.hidden, Width: 1280, Height: 800,
		URL: route, Page: mygo.PageOptions{PreloadScript: bridge + "\n" + script},
	})
	if win.IsDestroyed() {
		return win
	}
	state := &canvasWindow{id: id}
	a.windows[win] = state
	win.OnClosed(func() { delete(a.windows, win) })
	// A page that has been reloaded cannot complete its old bridge calls.
	win.Page().OnDOMReady(func() { state.removing = nil })
	win.Page().OnRenderProcessGone(func(string) {
		state.id, state.removing = "", nil
		win.SetTitle("页面已停止，请重新打开 · 千寻聚合")
	})
	win.Page().OnPageTitleUpdated(func(e *mygo.TitleEvent) { e.PreventDefault() })
	win.Page().OnWillNavigate(func(e *mygo.NavigateEvent) {
		if !workspacePage(e.URL) {
			e.PreventDefault()
		}
	})
	win.Page().SetWindowOpenHandler(func(request mygo.WindowOpenRequest) *mygo.WindowOptions {
		if source := researchSourceURL(request); source != "" && workspacePage(win.Page().URL()) {
			go mygo.Shell.OpenExternal(source)
		}
		return nil
	})
	win.OnClose(func(e *mygo.CloseEvent) {
		if a.checkingQuit {
			e.PreventDefault()
			return
		}
		if a.quitting {
			return
		}
		if win == a.main && a.tray != nil && a.tray.Visible() {
			e.PreventDefault()
			win.Hide()
			return
		}
		if !a.flushWindow(win) {
			e.PreventDefault()
		}
	})
	return win
}

func (a *workspace) showWindow(win *mygo.Window) {
	if a.hidden || win.IsDestroyed() {
		return
	}
	if win.IsMinimized() {
		win.Restore()
	}
	win.Show()
	win.Focus()
}

func (a *workspace) canvasOwner(id string) *mygo.Window {
	for win, state := range a.windows {
		if state.id == id && !win.IsDestroyed() {
			return win
		}
	}
	return nil
}

func (a *workspace) removingCanvas(id string) bool {
	for _, state := range a.windows {
		if state.removing[id] {
			return true
		}
	}
	return false
}

// Keep project-library removal and editor entry mutually exclusive across
// windows. A closed window takes its reservation with it.
func (a *workspace) BeginCanvasRemoval(ctx context.Context, ids []string) bool {
	ok := false
	mygo.RunOnMain(func() {
		win := mygo.CallerWindow(ctx)
		state := a.windows[win]
		if state == nil || state.removing != nil || state.saving || a.checkingQuit || a.quitting || ctx.Err() != nil || len(ids) == 0 {
			return
		}
		selected := make(map[string]bool, len(ids))
		for _, id := range ids {
			owner := a.canvasOwner(id)
			if id == "" || (owner != nil && owner != win) || a.removingCanvas(id) {
				return
			}
			selected[id] = true
		}
		state.removing = selected
		ok = true
	})
	return ok
}

func (a *workspace) EndCanvasRemoval(ctx context.Context) {
	mygo.RunOnMain(func() {
		if state := a.windows[mygo.CallerWindow(ctx)]; state != nil {
			state.removing = nil
		}
	})
}

// Only a canvas ID crosses the bridge. URLs, preload scripts and storage
// locations are always chosen by the host.
func (a *workspace) OpenCanvasWindow(ctx context.Context, id string) (string, error) {
	if !canvasWindowID.MatchString(id) {
		return "", errors.New("无效的画布编号")
	}
	result := ""
	mygo.RunOnMain(func() {
		if a.checkingQuit || a.quitting || ctx.Err() != nil || a.windows[mygo.CallerWindow(ctx)] == nil {
			return
		}
		if owner := a.canvasOwner(id); owner != nil {
			a.showWindow(owner)
			result = "focused"
			return
		}
		if a.removingCanvas(id) {
			return
		}
		win := a.newWindow(id, "")
		if !win.IsDestroyed() {
			a.showWindow(win)
			result = "opened"
		}
	})
	if result == "" {
		return "", errors.New("无法打开画布窗口，请稍后重试")
	}
	return result, nil
}

// Route entry is checked even for a deep link or the browser back button.
func (a *workspace) ClaimCanvas(ctx context.Context, id string) (bool, error) {
	if !canvasWindowID.MatchString(id) {
		return false, errors.New("无效的画布编号")
	}
	claimed := false
	mygo.RunOnMain(func() {
		win := mygo.CallerWindow(ctx)
		state := a.windows[win]
		if state == nil || state.saving || a.checkingQuit || a.quitting || ctx.Err() != nil {
			return
		}
		if owner := a.canvasOwner(id); owner != nil && owner != win {
			a.showWindow(owner)
			return
		}
		if a.removingCanvas(id) {
			return
		}
		state.id = id
		claimed = true
	})
	return claimed, nil
}

func (a *workspace) ReleaseCanvas(ctx context.Context, id string) {
	mygo.RunOnMain(func() {
		win := mygo.CallerWindow(ctx)
		if state := a.windows[win]; state != nil && state.id == id && !state.saving {
			state.id = ""
			win.SetTitle("千寻聚合")
		}
	})
}

func (a *workspace) SetCanvasTitle(ctx context.Context, id, name string) {
	title := strings.TrimSpace(strings.Map(func(r rune) rune {
		if unicode.IsControl(r) || unicode.Is(unicode.Cf, r) {
			return -1
		}
		return r
	}, name))
	if title == "" {
		title = "未命名画布"
	}
	if runes := []rune(title); len(runes) > 80 {
		title = string(runes[:80]) + "…"
	}
	mygo.RunOnMain(func() {
		win := mygo.CallerWindow(ctx)
		if state := a.windows[win]; state != nil && state.id == id && id != "" {
			win.SetTitle(title + " · 千寻聚合")
		}
	})
}

func (a *workspace) flushWindow(win *mygo.Window) bool {
	state := a.windows[win]
	if state != nil && state.removing != nil {
		a.showWindow(win)
		return false
	}
	if state == nil || state.id == "" || win.IsDestroyed() {
		return true
	}
	if state.saving {
		return false
	}
	state.saving = true
	defer func() { state.saving = false }()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	// The hook is installed only by a mounted editor, never supplied by
	// another window. The same local commit path handles explicit saves.
	saved, err := win.Page().EvalContext(ctx, `window.go?.main?.DesktopApp?.saveBeforeClose?.() ?? true`)
	if err == nil && saved == true {
		return true
	}
	if !win.IsDestroyed() {
		a.showWindow(win)
		win.SetTitle("画布未保存，请重试 · 千寻聚合")
	}
	return false
}
