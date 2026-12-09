//go:build windows

package main

import (
	"context"
	_ "embed"
	"log"
	"os"
	"runtime"
	"sync"
	"time"
	"unsafe"

	"github.com/energye/systray"
	"golang.org/x/sys/windows"
)

//go:embed resources/qianxun-juhe.ico
var desktopTrayIcon []byte

func preparePlatformIdentity() {
	// Use a stable identity for the renamed app instead of the old cached group.
	id, err := windows.UTF16PtrFromString("com.qianxunjuhe.desktop")
	if err != nil {
		return
	}
	setID := windows.NewLazySystemDLL("shell32.dll").NewProc("SetCurrentProcessExplicitAppUserModelID")
	result, _, _ := setID.Call(uintptr(unsafe.Pointer(id)))
	if result != 0 {
		log.Printf("设置桌面应用标识失败: HRESULT %#x", result)
	}
}

func startPlatformTray(ctx context.Context, app *DesktopApp) func() {
	trayCtx, cancel := context.WithCancel(ctx)
	done := make(chan struct{})
	var finish sync.Once
	go func() {
		runtime.LockOSThread()
		defer runtime.UnlockOSThread()
		systray.Run(func() {
			systray.SetIcon(desktopTrayIcon)
			systray.SetTooltip("千寻聚合")
			systray.SetOnClick(func(systray.IMenu) { app.restoreWindow(ctx) })
			systray.SetOnDClick(func(systray.IMenu) { app.restoreWindow(ctx) })
			systray.AddMenuItem("打开千寻聚合", "显示主窗口").Click(func() { app.restoreWindow(ctx) })
			systray.AddMenuItem("隐藏到托盘", "在后台保留当前工作区").Click(func() { app.beforeClose(ctx) })
			systray.AddSeparator()
			systray.AddMenuItem("退出千寻聚合", "关闭软件和本地服务").Click(func() { go app.quit(ctx) })
			go func() {
				<-trayCtx.Done()
				systray.Quit()
			}()
		}, func() { finish.Do(func() { close(done) }) })
	}()
	go func() {
		ticker := time.NewTicker(time.Second)
		defer ticker.Stop()
		for {
			select {
			case <-trayCtx.Done():
				return
			case <-done:
				app.mu.RLock()
				hidden, exiting := app.trayHidden, app.exitRequested || app.closing
				app.mu.RUnlock()
				if hidden && !exiting {
					app.restoreWindow(ctx)
				}
				return
			case <-ticker.C:
				app.mu.RLock()
				hidden, exiting := app.trayHidden, app.exitRequested || app.closing
				app.mu.RUnlock()
				if hidden && !exiting && !platformTrayAvailable() {
					app.restoreWindow(ctx)
				}
			}
		}
	}()
	return func() {
		cancel()
		select {
		case <-done:
		case <-time.After(2 * time.Second):
			log.Print("系统托盘关闭超时，继续关闭本地服务")
		}
	}
}

// Query the actual Shell notification entry, not only systray's onReady callback.
// SystrayClass and icon ID 100 are the identifiers in the pinned systray v1.0.3.
func platformTrayAvailable() bool {
	user32 := windows.NewLazySystemDLL("user32.dll")
	findWindow := user32.NewProc("FindWindowExW")
	windowPID := user32.NewProc("GetWindowThreadProcessId")
	class, _ := windows.UTF16PtrFromString("SystrayClass")
	var window uintptr
	for {
		next, _, _ := findWindow.Call(0, window, uintptr(unsafe.Pointer(class)), 0)
		if next == 0 {
			return false
		}
		window = next
		var pid uint32
		windowPID.Call(window, uintptr(unsafe.Pointer(&pid)))
		if pid != uint32(os.Getpid()) {
			continue
		}
		identifier := struct {
			Size   uint32
			Window uintptr
			ID     uint32
			GUID   windows.GUID
		}{Window: window, ID: 100}
		identifier.Size = uint32(unsafe.Sizeof(identifier))
		var rectangle struct{ Left, Top, Right, Bottom int32 }
		result, _, _ := windows.NewLazySystemDLL("shell32.dll").NewProc("Shell_NotifyIconGetRect").Call(uintptr(unsafe.Pointer(&identifier)), uintptr(unsafe.Pointer(&rectangle)))
		return int32(result) >= 0
	}
}
