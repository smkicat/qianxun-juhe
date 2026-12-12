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
	"infinite-canvas/backend/internal/bootstrap"
	"infinite-canvas/backend/internal/depthcapture"
	"infinite-canvas/backend/internal/desktopstorage"
	"infinite-canvas/backend/internal/referencestorage"
)

//go:embed bridge.js
var bridge string

func main() {
	if err := preview(); err != nil {
		log.Fatal(err)
	}
}

func preview() error {
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	// The preview is installed into its own user-selected directory.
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
		return errors.New("unsupported MyGo preview option")
	}
	if _, err := os.Stat(filepath.Join(webPath, "index.html")); err != nil {
		return errors.New("missing MyGo preview frontend")
	}
	if err := os.MkdirAll(root, 0700); err != nil {
		return err
	}
	resolved, err := filepath.EvalSymlinks(root)
	if err != nil || !strings.EqualFold(root, resolved) {
		return errors.New("preview requires an isolated local directory")
	}
	for _, name := range []string{"workspace", "webview"} {
		path := filepath.Join(root, name)
		if err := os.MkdirAll(path, 0700); err != nil {
			return err
		}
		if actual, err := filepath.EvalSymlinks(path); err != nil || !strings.EqualFold(path, actual) {
			return errors.New("linked preview directory rejected")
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
	host, err := openWorkspace(filepath.Join(root, "workspace"))
	if err != nil {
		return err
	}
	defer host.rt.Close(context.Background())
	web, err := os.OpenRoot(webPath)
	if err != nil {
		return err
	}
	defer web.Close()
	return host.run(web.FS(), nil, "")
}

type workspace struct {
	referenceMu sync.Mutex
	rt          *bootstrap.Runtime
	dir         string
	saveDialog  func(mygo.SaveDialogOptions) (string, error)
}

func openWorkspace(dir string) (*workspace, error) {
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
	return &workspace{rt: rt, dir: dir, saveDialog: mygo.Dialog.Save}, nil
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
	if len(ids) == 0 || len(ids) > 20 {
		return nil, errors.New("参考素材数量无效")
	}
	if !a.referenceMu.TryLock() {
		return nil, errors.New("参考存储正忙，请稍后上传")
	}
	defer a.referenceMu.Unlock()
	config, err := referencestorage.Load(a.dir)
	if err != nil {
		return nil, err
	}
	temp := filepath.Join(a.dir, "cache", "tmp")
	if err := os.MkdirAll(temp, 0700); err != nil {
		return nil, err
	}
	staging, err := os.MkdirTemp(temp, "reference-upload-*")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(staging)
	ctx, cancel := context.WithTimeout(ctx, 10*time.Minute)
	defer cancel()
	links := make(map[string]string, len(ids))
	for index, id := range ids {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		if _, ok := links[id]; ok {
			continue
		}
		path := filepath.Join(staging, fmt.Sprint(index))
		if err := a.rt.CopyOwnedResourceTo(id, path); err != nil {
			return nil, fmt.Errorf("参考素材 %d 读取失败：%w", index+1, err)
		}
		link, err := referencestorage.Upload(ctx, config, path)
		if err != nil {
			return nil, fmt.Errorf("参考素材 %d 上传失败：%w", index+1, err)
		}
		links[id] = link
	}
	return links, nil
}

func (a *workspace) SetDarkTheme(dark bool) {
	if dark {
		mygo.Theme.SetSource(mygo.ThemeDark)
		return
	}
	mygo.Theme.SetSource(mygo.ThemeLight)
}

func (a *workspace) SaveOwnedMedia(ctx context.Context, name, id string) (bool, error) {
	return a.save(ctx, name, func(dest string) error { return a.rt.CopyOwnedResourceTo(id, dest) })
}

func (a *workspace) SaveOwnedArtifact(ctx context.Context, name string, data []byte) (bool, error) {
	return a.save(ctx, name, func(dest string) error { return bootstrap.WriteOwnedArtifact(dest, data) })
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

func (a *workspace) run(web fs.FS, fixtures http.Handler, script string) error {
	mygo.Intercept(func(ctx context.Context, call mygo.CallInfo, next func(context.Context) (any, error)) (any, error) {
		page := mygo.CallerPage(ctx)
		if page == nil || !workspacePage(page.URL()) {
			return nil, errors.New("untrusted workspace page")
		}
		return next(ctx)
	})
	mygo.BindAs("DesktopApp", a)
	files := mygo.FileServer(web)
	if err := mygo.Protocol.HandleFunc("mygo", func(w http.ResponseWriter, r *http.Request) {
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
		mygo.Theme.SetSource(mygo.ThemeLight)
		win := mygo.NewWindow(mygo.WindowOptions{
			Title: "千寻聚合", Hidden: fixtures != nil, Width: 1280, Height: 800,
			URL: "/", Page: mygo.PageOptions{PreloadScript: bridge + "\n" + script},
		})
		win.Page().OnWillNavigate(func(e *mygo.NavigateEvent) {
			if !workspacePage(e.URL) {
				e.PreventDefault()
			}
		})
		win.Page().SetWindowOpenHandler(func(mygo.WindowOpenRequest) *mygo.WindowOptions { return nil })
		show := func() {
			if win.IsMinimized() {
				win.Restore()
			}
			win.Show()
			win.Focus()
		}
		mygo.App.OnSecondInstance(func([]string, string) { show() })
		if fixtures != nil {
			return
		}
		icon, err := fs.ReadFile(web, "brand/qianxun-icon-32.png")
		if err != nil {
			log.Print("tray icon unavailable, close exits preview")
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
			log.Print("tray unavailable, close exits preview")
			return
		}
		quitting := false
		mygo.App.OnBeforeQuit(func(*mygo.QuitEvent) { quitting = true })
		mygo.App.OnQuitCanceled(func() { quitting = false })
		win.OnClose(func(e *mygo.CloseEvent) {
			if quitting || !tray.Visible() {
				return
			}
			e.PreventDefault()
			win.Hide()
		})
	})
	if err := mygo.App.Run(); err != nil {
		return fmt.Errorf("MyGo: %w", err)
	}
	return nil
}
