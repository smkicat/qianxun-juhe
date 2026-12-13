// The MyGo application owns a fresh workspace beside its Windows executable.
package main

import (
	"context"
	_ "embed"
	"errors"
	"fmt"
	"io/fs"
	"log"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/egoist/mygo"
	"golang.org/x/sys/windows"
	"infinite-canvas/backend/internal/bootstrap"
	"infinite-canvas/backend/internal/depthcapture"
	"infinite-canvas/backend/internal/desktopstorage"
	"infinite-canvas/backend/internal/referencestorage"
)

//go:embed bridge.js
var bridge string

func main() {
	if err := runDesktop(); err != nil {
		// The frontend and even WebView2 itself may be unavailable at this point.
		// Show only local recovery instructions, never raw paths or runtime errors.
		message := "请检查安装目录是否可写、磁盘空间是否充足，并确认工作区没有被其他程序占用。"
		if errors.Is(err, os.ErrNotExist) {
			message = "安装文件不完整，请重新下载安装包并选择新的空目录。请保留原目录中的 data 文件夹。"
		} else if strings.Contains(strings.ToLower(err.Error()), "webview2") {
			message = "请安装或修复 Microsoft Edge WebView2 运行时，然后重新打开千寻聚合。"
		}
		text, _ := windows.UTF16PtrFromString(message)
		title, _ := windows.UTF16PtrFromString("千寻聚合启动失败")
		_, _ = windows.MessageBox(0, text, title, windows.MB_OK|windows.MB_ICONERROR)
		log.Fatal(err)
	}
}

func runDesktop() error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	// Assets and user data are siblings, never under the static web root.
	base := filepath.Dir(exe)
	webPath := filepath.Join(base, "ui")
	root := filepath.Join(base, "data")
	if len(os.Args) == 2 && os.Args[1] == "--preview" {
		webPath = "../../../web/dist"
		root, err = filepath.Abs("../../../.local/mygo-lab")
		if err != nil {
			return err
		}
	} else if len(os.Args) != 1 {
		return errors.New("unsupported desktop option")
	}
	if _, err := os.Stat(filepath.Join(webPath, "index.html")); err != nil {
		return fmt.Errorf("desktop frontend: %w", err)
	}
	if err := os.MkdirAll(root, 0700); err != nil {
		return err
	}
	resolved, err := filepath.EvalSymlinks(root)
	if err != nil || !strings.EqualFold(root, resolved) {
		return errors.New("desktop requires an isolated local directory")
	}
	for _, name := range []string{"workspace", "webview"} {
		path := filepath.Join(root, name)
		if err := os.MkdirAll(path, 0700); err != nil {
			return err
		}
		if actual, err := filepath.EvalSymlinks(path); err != nil || !strings.EqualFold(path, actual) {
			return errors.New("linked workspace directory rejected")
		}
	}
	profile := filepath.Join(root, "webview")
	if err := os.Setenv("WEBVIEW2_USER_DATA_FOLDER", profile); err != nil {
		return err
	}
	mygo.App.SetName("QianxunJuheMyGo")
	mygo.App.SetPath(mygo.PathUserData, profile)
	if !mygo.App.RequestSingleInstanceLock() {
		return nil
	}
	web, err := os.OpenRoot(webPath)
	if err != nil {
		return err
	}
	defer web.Close()
	host := startWorkspace(filepath.Join(root, "workspace"))
	defer host.close()
	return host.run(web.FS(), nil, "")
}

type workspace struct {
	releaseMu      sync.Mutex
	offeredVersion string
	windows        map[*mygo.Window]*canvasWindow
	main           *mygo.Window
	tray           *mygo.Tray
	hidden         bool
	quitting       bool
	checkingQuit   bool
	referenceMu    sync.RWMutex
	ready          chan struct{}
	openErr        error
	rt             *bootstrap.Runtime
	dir            string
	saveDialog     func(mygo.SaveDialogOptions) (string, error)
}

// Initialize SQLite and the WebView2 profile concurrently after the instance
// lock is held. Closing ready publishes the initialized runtime or its error.
func startWorkspace(dir string) *workspace {
	host := &workspace{dir: dir, ready: make(chan struct{}), saveDialog: mygo.Dialog.Save}
	go func() {
		defer close(host.ready)
		host.rt, host.openErr = openRuntime(dir)
	}()
	return host
}

func openRuntime(dir string) (*bootstrap.Runtime, error) {
	rt, err := bootstrap.Open(context.Background(), bootstrap.Config{
		Profile: bootstrap.ProfileDesktop, DataDir: dir, DatabaseDriver: "sqlite", ListenAddr: "127.0.0.1:0",
		AutoMigrate: true, ShutdownTimeout: 10 * time.Second,
	})
	if err != nil {
		return nil, err
	}
	if err := rt.Start(); err != nil {
		_ = rt.Close(context.Background())
		return nil, err
	}
	return rt, nil
}

func (a *workspace) waitReady(ctx context.Context) error {
	select {
	case <-ctx.Done():
		return ctx.Err()
	case <-a.ready:
		if err := ctx.Err(); err != nil {
			return err
		}
		return a.openErr
	}
}

func (a *workspace) close() {
	<-a.ready
	if a.rt != nil {
		_ = a.rt.Close(context.Background())
	}
}

func (a *workspace) RuntimeConfig() map[string]string {
	return map[string]string{"baseURL": a.rt.BaseURL(), "launchToken": a.rt.LaunchToken(), "uiBootstrapToken": a.rt.UIBootstrapToken()}
}

func (a *workspace) StorageSettings() (desktopstorage.Usage, error) {
	return desktopstorage.Inspect(a.dir)
}

func (a *workspace) DepthComponentStatus(ctx context.Context, refresh bool) (depthcapture.ComponentState, error) {
	ctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	return a.rt.DepthComponents().ComponentStatus(ctx, refresh)
}

func (a *workspace) DownloadDepthComponents(ctx context.Context) (depthcapture.ComponentState, error) {
	ctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	return a.rt.DepthComponents().StartComponentDownload(ctx)
}

func (a *workspace) PauseDepthComponentDownload(ctx context.Context) (depthcapture.ComponentState, error) {
	ctx, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	service := a.rt.DepthComponents()
	if err := service.PauseComponentDownload(ctx); err != nil {
		return depthcapture.ComponentState{}, err
	}
	return service.ComponentStatus(ctx)
}

func (a *workspace) ReferenceStorageSettings() (referencestorage.PublicConfig, error) {
	config, err := referencestorage.Load(a.dir)
	return config.Public(), err
}

func (a *workspace) SaveReferenceStorage(config referencestorage.Config) (referencestorage.PublicConfig, error) {
	if !a.referenceMu.TryLock() {
		return referencestorage.PublicConfig{}, errors.New("参考存储正忙，请稍后保存")
	}
	defer a.referenceMu.Unlock()
	return referencestorage.Save(a.dir, config)
}

func (a *workspace) TestReferenceStorage(ctx context.Context) error {
	if !a.referenceMu.TryLock() {
		return errors.New("参考存储正忙，请稍后测试")
	}
	defer a.referenceMu.Unlock()
	config, err := referencestorage.Load(a.dir)
	if err != nil {
		return err
	}
	temp := filepath.Join(a.dir, "cache", "tmp")
	if err := os.MkdirAll(temp, 0700); err != nil {
		return err
	}
	ctx, cancel := context.WithTimeout(ctx, time.Minute)
	defer cancel()
	return referencestorage.Check(ctx, config, temp)
}

func (a *workspace) UploadReferenceMedia(ctx context.Context, ids []string) (map[string]string, error) {
	if !a.referenceMu.TryRLock() {
		return nil, errors.New("参考存储正忙，请稍后上传")
	}
	defer a.referenceMu.RUnlock()
	ctx, cancel := context.WithTimeout(ctx, 10*time.Minute)
	defer cancel()
	return a.rt.UploadReferenceMedia(ctx, ids)
}

func (a *workspace) SaveOwnedMedia(ctx context.Context, name, id string) (bool, error) {
	return a.save(ctx, name, func(dest string) error { return a.rt.CopyOwnedResourceTo(id, dest) })
}

func (a *workspace) SaveOwnedArtifact(ctx context.Context, name string, data []byte) (bool, error) {
	return a.save(ctx, name, func(dest string) error { return bootstrap.WriteOwnedArtifact(dest, data) })
}

func (a *workspace) SaveTimelinePackage(ctx context.Context, project bootstrap.TimelinePackage) (bool, error) {
	return a.save(ctx, "千寻聚合剪辑工程.zip", func(dest string) error {
		return a.rt.ExportTimelinePackage(ctx, project, dest)
	})
}

func (a *workspace) SaveTimelineSubtitles(ctx context.Context, project bootstrap.TimelinePackage) (bool, error) {
	data, err := bootstrap.TimelineSubtitleFile(project)
	if err != nil {
		return false, err
	}
	return a.SaveOwnedArtifact(ctx, "时间线字幕.srt", data)
}

func (a *workspace) save(ctx context.Context, name string, write func(string) error) (bool, error) {
	dest, err := a.saveDialog(mygo.SaveDialogOptions{Parent: mygo.CallerWindow(ctx), DefaultPath: bootstrap.SanitizeSaveFileName(name)})
	if err != nil || dest == "" {
		return false, err
	}
	if err := ctx.Err(); err != nil {
		return false, err
	}
	if err := write(dest); err != nil {
		return false, err
	}
	return true, nil
}

var mediaPath = regexp.MustCompile(`^/api/resources/[-a-zA-Z0-9_]{1,80}/file$`)

func (a *workspace) serveMedia(w http.ResponseWriter, r *http.Request) {
	if !mediaPath.MatchString(r.URL.Path) || r.Method != http.MethodGet {
		http.NotFound(w, r)
		return
	}
	req := r.Clone(r.Context())
	req.Header.Set("X-Desktop-Token", a.rt.LaunchToken())
	// Uploaded resources must never become executable pages on the trusted origin.
	w.Header().Set("Content-Security-Policy", "sandbox; default-src 'none'")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	a.rt.Handler().ServeHTTP(w, req)
}

func workspacePage(raw string) bool {
	u, err := url.Parse(raw)
	return err == nil && u.Scheme == "mygo" && u.Host == "localhost" && u.User == nil && (u.Path == "/" || u.Path == "/index.html")
}

var sourceDomain = regexp.MustCompile(`^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$`)

// The target stays in the fragment so it never reaches the app's file server.
// A research link can open a browser but can never create a privileged WebView.
func researchSourceURL(request mygo.WindowOpenRequest) string {
	if !request.UserInitiated || !strings.HasPrefix(request.URL, "mygo://localhost/__research_source#") {
		return ""
	}
	link, err := url.Parse(request.URL)
	if err != nil || len(link.Fragment) > 4096 || strings.ContainsAny(link.Fragment, "\\\"\r\n\t ") {
		return ""
	}
	target, err := url.Parse(link.Fragment)
	if err != nil || (target.Scheme != "https" && target.Scheme != "http") || target.User != nil || !sourceDomain.MatchString(target.Host) {
		return ""
	}
	for _, suffix := range []string{".localhost", ".local", ".internal", ".lan"} {
		if strings.HasSuffix(target.Host, suffix) {
			return ""
		}
	}
	return target.String()
}

func (a *workspace) run(web fs.FS, fixtures http.Handler, script string) error {
	mygo.Intercept(func(ctx context.Context, call mygo.CallInfo, next func(context.Context) (any, error)) (any, error) {
		page := mygo.CallerPage(ctx)
		if page == nil || !workspacePage(page.URL()) {
			return nil, errors.New("untrusted workspace page")
		}
		if a.waitReady(ctx) != nil {
			return nil, errors.New("本地工作区未就绪")
		}
		return next(ctx)
	})
	mygo.BindAs("DesktopApp", a)
	files := mygo.FileServer(web)
	if err := mygo.Protocol.HandleFunc("mygo", func(w http.ResponseWriter, r *http.Request) {
		// WebView2 can initialize while the database opens. Do not load the
		// application or proxy local media until the workspace is available.
		if a.waitReady(r.Context()) != nil {
			http.Error(w, "工作区打开失败，请检查目录权限和磁盘空间后重新启动。", http.StatusServiceUnavailable)
			return
		}
		switch {
		case fixtures != nil && strings.HasPrefix(r.URL.Path, "/lab."):
			fixtures.ServeHTTP(w, r)
		case strings.HasPrefix(r.URL.Path, "/api/"):
			a.serveMedia(w, r)
		default:
			files.ServeHTTP(w, r)
		}
	}); err != nil {
		return err
	}
	mygo.App.WhenReady(func() {
		select {
		case <-a.ready:
			if a.openErr != nil {
				mygo.App.Quit()
				return
			}
		default:
		}
		mygo.Theme.SetSource(mygo.ThemeLight)
		a.windows = make(map[*mygo.Window]*canvasWindow)
		a.hidden = fixtures != nil
		win := a.newWindow("", script)
		a.main = win
		mygo.App.OnBeforeQuit(func(e *mygo.QuitEvent) {
			if a.quitting || a.checkingQuit {
				e.PreventDefault()
				return
			}
			a.checkingQuit = true
			defer func() { a.checkingQuit = false }()
			for current := range a.windows {
				if !a.flushWindow(current) {
					e.PreventDefault()
					return
				}
			}
			a.quitting = true
		})
		mygo.App.OnQuitCanceled(func() { a.quitting = false })
		go func() {
			<-a.ready
			if win.IsDestroyed() {
				return
			}
			if a.openErr != nil {
				win.SetTitle("千寻聚合 · 工作区打开失败")
				mygo.App.Quit()
				return
			}
			win.SetTitle("千寻聚合")
		}()
		show := func() { a.showWindow(win) }
		mygo.App.OnSecondInstance(func([]string, string) { show() })
		if fixtures != nil {
			return
		}
		icon, err := fs.ReadFile(web, "brand/qianxun-icon-32.png")
		if err != nil {
			log.Print("tray icon unavailable, close exits application")
			return
		}
		tray, err := mygo.NewTray(mygo.TrayOptions{
			ID: "qianxun-juhe-mygo", Icon: icon, ToolTip: "千寻聚合",
			Menu: mygo.NewMenu([]*mygo.MenuItem{
				{Label: "打开千寻聚合", Click: func(*mygo.MenuItem, *mygo.Window) { show() }},
				mygo.Separator(),
				{Label: "退出千寻聚合", Click: func(*mygo.MenuItem, *mygo.Window) { mygo.App.Quit() }},
			}),
		})
		if err != nil {
			log.Print("tray unavailable, close exits application")
			return
		}
		a.tray = tray
	})
	if err := mygo.App.Run(); err != nil {
		return fmt.Errorf("MyGo: %w", err)
	}
	return a.waitReady(context.Background())
}
