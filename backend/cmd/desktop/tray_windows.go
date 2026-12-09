//go:build windows

package main

import (
	"context"
	_ "embed"
	"log"
	"runtime"
	"time"
	"unsafe"

	"github.com/energye/systray"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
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

func startPlatformTray(ctx context.Context) func() {
	trayCtx, cancel := context.WithCancel(ctx)
	done := make(chan struct{})
	go func() {
		runtime.LockOSThread()
		defer runtime.UnlockOSThread()
		systray.Run(func() {
			systray.SetIcon(desktopTrayIcon)
			systray.SetTooltip("千寻聚合")
			systray.SetOnClick(func(systray.IMenu) { restoreDesktopWindow(ctx) })
			systray.SetOnDClick(func(systray.IMenu) { restoreDesktopWindow(ctx) })
			systray.AddMenuItem("打开千寻聚合", "显示主窗口").Click(func() { restoreDesktopWindow(ctx) })
			systray.AddMenuItem("隐藏到托盘", "在后台保留当前工作区").Click(func() { wailsruntime.Hide(ctx) })
			systray.AddSeparator()
			systray.AddMenuItem("退出千寻聚合", "关闭软件和本地服务").Click(func() { go wailsruntime.Quit(ctx) })
			go func() {
				<-trayCtx.Done()
				systray.Quit()
			}()
		}, func() { close(done) })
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

func restoreDesktopWindow(ctx context.Context) {
	wailsruntime.Show(ctx)
	wailsruntime.WindowUnminimise(ctx)
}
