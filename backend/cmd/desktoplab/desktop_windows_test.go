//go:build windows

// This opt-in native test is a separate Go module so that MyGo and its
// toolchain cannot enter a release build through the backend dependency graph.
package main

import (
	"bytes"
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"time"

	"github.com/egoist/mygo"
	win32 "golang.org/x/sys/windows"
)

//go:embed probe.js
var probe string

func TestWindowsReleaseSelection(t *testing.T) {
	var releases []windowsRelease
	err := json.Unmarshal([]byte(`[
		{"tag_name":"v0.3.22","prerelease":true},
		{"tag_name":"v0.3.21","draft":true},
		{"tag_name":"v0.3.12-rc1"},
		{"tag_name":"media-v9.0.1"},
		{"tag_name":"v0.3.10","body":"## v0.3.10\n改进剪辑","assets":[{"name":"QianxunJuhe-v0.3.10-windows-amd64-setup.exe","size":524288,"state":"uploaded","digest":"sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"}]},
		{"tag_name":"v0.3.9"},
		{"tag_name":"v0.2.4"}
	]`), &releases)
	if err != nil {
		t.Fatal(err)
	}
	got := selectRelease("v0.3.9", releases)
	if got.Status != "available" || got.LatestVersion != "v0.3.10" || got.ReleaseNotes != "改进剪辑" || got.TotalBytes != 524288 {
		t.Fatalf("wrong offer %+v", got)
	}
	if got := selectRelease("v0.3.10", releases); got.Status != "idle" || got.LatestVersion != "" {
		t.Fatalf("current %+v", got)
	}
	releases[4].Assets[0].Digest = ""
	if got := selectRelease("v0.3.9", releases); got.Status != "error" {
		t.Fatalf("incomplete %+v", got)
	}
	host := &workspace{offeredVersion: "v0.3.10"}
	if err := host.OpenRelease("v0.3.11", true); err == nil {
		t.Fatal("accepted unreviewed version")
	}
}

func TestFreshDesktop(t *testing.T) {
	if os.Getenv("QIANXUN_NATIVE_LAB") != "1" {
		t.Skip("set QIANXUN_NATIVE_LAB=1 to run isolated WebView2 hosts")
	}
	dir := t.TempDir()
	ffmpeg := os.Getenv("QIANXUN_LAB_FFMPEG")
	if ffmpeg == "" {
		ffmpeg = "ffmpeg"
	}
	cmd := exec.CommandContext(t.Context(), ffmpeg, "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=24:duration=6", "-threads", "2", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "14", "-movflags", "+faststart", filepath.Join(dir, "sample.mp4"))
	if out, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("create synthetic H.264 clip: %v %s", err, out)
	}
	info, err := os.Stat(filepath.Join(dir, "sample.mp4"))
	if err != nil || info.Size() <= 4<<20 {
		t.Fatal("need a clip larger than one WebView2 range")
	}
	t.Logf("fixture bytes=%d", info.Size())
	for _, step := range []string{"create", "edit", "reopen", "invalid-workspace"} {
		// Start a new native process against the same temporary profile.
		ctx, cancel := context.WithTimeout(t.Context(), 100*time.Second)
		child := exec.CommandContext(ctx, os.Args[0], "-test.run=^$", "-test.timeout=90s")
		child.Env = append(os.Environ(), "QIANXUN_LAB_CHILD="+step, "QIANXUN_LAB_DIR="+dir)
		out, err := child.CombinedOutput()
		cancel()
		// The WebView2 browser can outlive the native process. Wait for
		// release before reopening the profile or letting TempDir clean it.
		{
			lock, convErr := win32.UTF16PtrFromString(filepath.Join(dir, "webview", "EBWebView", "lockfile"))
			if convErr != nil {
				t.Fatal(convErr)
			}
			deadline := time.Now().Add(15 * time.Second)
			for {
				h, openErr := win32.CreateFile(lock, win32.GENERIC_READ, 0, nil, win32.OPEN_EXISTING, 0, 0)
				if openErr == nil {
					win32.CloseHandle(h)
					break
				}
				if errors.Is(openErr, os.ErrNotExist) {
					break
				}
				if time.Now().After(deadline) {
					t.Fatalf("WebView2 profile still busy: %v", openErr)
				}
				<-time.After(100 * time.Millisecond)
			}
		}
		for line := range strings.SplitSeq(string(out), "\n") {
			if strings.HasPrefix(line, "LAB ") {
				t.Log(line)
			}
		}
		if err != nil || !strings.Contains(string(out), "LAB PASS "+step+" ") {
			t.Fatalf("%s failed (%v), see sanitized diagnostics above", step, err)
		}
	}
}

func TestMain(m *testing.M) {
	step := os.Getenv("QIANXUN_LAB_CHILD")
	if step == "" {
		os.Exit(m.Run())
	}
	if err := runHost(step, os.Getenv("QIANXUN_LAB_DIR")); err != nil {
		fmt.Printf("LAB host failure: %v\n", err)
		os.Exit(1)
	}
}

type Probe struct {
	host      *workspace
	result    chan string
	started   time.Time
	step      string
	streamURL string
}

func (a *Probe) Scenario() map[string]string {
	return map[string]string{"step": a.step, "stream": a.streamURL, "cli": os.Getenv("QIANXUN_LAB_CLI")}
}

func (a *Probe) Theme() string { return string(mygo.Theme.Source()) }

// Fixed commands only, compiled into the disposable native test binary.
func (a *Probe) Child(action string) string {
	var child *mygo.Window
	var count int
	id, title := "lab-notes", "分镜表 · 千寻聚合"
	if strings.HasPrefix(action, "sibling-") {
		id, title = "lab-draft", "备用画布 · 千寻聚合"
		action = strings.TrimPrefix(action, "sibling-")
	}
	mygo.RunOnMain(func() {
		child = a.host.canvasOwner(id)
		count = len(a.host.windows)
	})
	if child == nil || child == a.host.main {
		return fmt.Sprintf("absent-%d", count)
	}
	if count != 2 {
		return "duplicate"
	}
	var script string
	switch action {
	case "processing":
		entries, err := os.ReadDir(a.host.dir)
		if err != nil {
			return "unavailable"
		}
		for _, entry := range entries {
			if entry.IsDir() && strings.HasPrefix(entry.Name(), ".video-edit-") {
				return "processing"
			}
		}
		return "idle"
	case "state":
		if child.Title() != title {
			return "loading"
		}
		script = `Boolean(document.querySelector('.canvas-editor-shell [data-node-id="lab-note"]') && window.go.main.DesktopApp.saveBeforeClose)`
	case "edit":
		script = `const find = async selector => {
				for(let i=0; i<40; i++) {
					const element=document.querySelector(selector);
					if(element) return element;
					await new Promise(resolve=>setTimeout(resolve,25));
				}
				throw new Error("missing control");
			};
			const title = await find('[data-node-id="lab-note"] button[aria-label^="编辑节点名称"]');
			title.click();
			const input=await find('input[aria-label="节点名称"]');
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"独立窗口修改");
			input.dispatchEvent(new Event("input",{bubbles:true}));
			await Promise.resolve();
			input.dispatchEvent(new FocusEvent("focusout",{bubbles:true}));
			return Boolean(await find('button[title="独立窗口修改"]'))`
	case "reject":
		script = `const app=window.go.main.DesktopApp;const save=app.saveBeforeClose;app.saveBeforeClose=async()=>{app.saveBeforeClose=save;return false};return true`
	case "close":
		child.Close()
		if child.IsDestroyed() {
			return "closed"
		}
		return "retained"
	default:
		return "unknown"
	}
	ctx, cancel := context.WithTimeout(context.Background(), 4*time.Second)
	defer cancel()
	value, err := child.Page().EvalContext(ctx, script)
	if err != nil {
		return "page-error"
	}
	if value == true {
		return "ok"
	}
	return "not-ready"
}

func (a *Probe) Report(result string) {
	select {
	case a.result <- result:
	default:
	}
}

func runHost(step, dir string) error {
	if !filepath.IsAbs(dir) || !strings.HasPrefix(filepath.Base(filepath.Dir(dir)), "TestFreshDesktop") {
		return errors.New("only the test's generated workspace is allowed")
	}
	if step != "create" && step != "edit" && step != "reopen" && step != "invalid-workspace" {
		return errors.New("invalid step")
	}
	webPath := os.Getenv("QIANXUN_LAB_UI")
	if webPath == "" {
		webPath = "../../../web/dist"
	}
	web := os.DirFS(webPath)
	if _, err := os.Stat(filepath.Join(webPath, "index.html")); err != nil {
		return errors.New("build web/dist first")
	}
	profile := filepath.Join(dir, "webview")
	if err := os.Setenv("WEBVIEW2_USER_DATA_FOLDER", profile); err != nil {
		return err
	}
	app := &Probe{started: time.Now(), step: step, result: make(chan string, 1)}
	workspaceDir := filepath.Join(dir, "试验工程")
	if step == "invalid-workspace" {
		// A regular file cannot be opened as a workspace. Exercise the real
		// startup failure path without changing the three earlier trials.
		workspaceDir = filepath.Join(dir, "sample.mp4")
	}
	host := startWorkspace(workspaceDir)
	app.host = host
	defer host.close()
	// No API, credentials or workspace content is served by this test stream.
	stream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "http://mygo.localhost")
		events(w, r)
	}))
	defer stream.Close()
	app.streamURL = stream.URL
	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/lab.mp4":
			http.ServeFile(w, r, filepath.Join(dir, "sample.mp4"))
		case "/lab.events":
			events(w, r)
		default:
			host.serveMedia(w, r)
		}
	})
	status := make(chan string, 1)
	watch := func(quit func()) {
		select {
		case result := <-app.result:
			if strings.HasPrefix(result, "FAIL ") && regexp.MustCompile(`^[0-9A-Za-z =,._-]{1,320}$`).MatchString(result) {
				fmt.Printf("LAB %s %s before quit\n", step, result)
			}
			status <- result
		case <-time.After(75 * time.Second):
			fmt.Println("LAB timeout waiting for", step)
			status <- "FAIL host=timeout"
		}
		quit()
	}
	mygo.App.SetName("QianxunDesktopLab")
	mygo.App.SetPath(mygo.PathUserData, profile)
	mygo.BindAs("Probe", app)
	host.saveDialog = func(opts mygo.SaveDialogOptions) (string, error) {
		switch opts.DefaultPath {
		case "cancel.mp4":
			return "", nil
		case "sample-copy.mp4", "subtitle.srt":
			return filepath.Join(dir, opts.DefaultPath), nil
		default:
			return "", errors.New("unexpected export")
		}
	}
	mygo.App.WhenReady(func() { go watch(mygo.App.Quit) })
	runErr := host.run(web, handler, probe)
	if step == "invalid-workspace" {
		<-host.ready
		if runErr == nil || host.openErr == nil || !errors.Is(runErr, host.openErr) || host.rt != nil {
			return errors.New("invalid workspace did not stop the native host")
		}
		select {
		case <-status:
			return errors.New("workspace was loaded or timed out after startup failure")
		default:
		}
		fmt.Println("LAB PASS invalid-workspace no-runtime")
		return nil
	}
	if runErr != nil {
		return runErr
	}
	anon, err := http.Get(host.rt.BaseURL() + "/canvas-projects")
	if err != nil {
		return err
	}
	anon.Body.Close()
	if anon.StatusCode != http.StatusUnauthorized && anon.StatusCode != http.StatusForbidden {
		return fmt.Errorf("unexpected anonymous status %d", anon.StatusCode)
	}
	fmt.Printf("LAB anonymous HTTP %d\n", anon.StatusCode)
	select {
	case result := <-status:
		if !regexp.MustCompile(`^(PASS|FAIL) [0-9A-Za-z =,._-]{1,320}$`).MatchString(result) {
			return errors.New("invalid probe response")
		}
		kind, details, _ := strings.Cut(result, " ")
		fmt.Printf("LAB %s %s %s total_ms=%d\n", kind, step, details, time.Since(app.started).Milliseconds())
		if step == "edit" && kind == "PASS" {
			original, err := os.ReadFile(filepath.Join(dir, "sample.mp4"))
			saved, saveErr := os.ReadFile(filepath.Join(dir, "sample-copy.mp4"))
			sub, subErr := os.ReadFile(filepath.Join(dir, "subtitle.srt"))
			if err != nil || saveErr != nil || !bytes.Equal(saved, original) || subErr != nil || string(sub) != "1\n00:00:00,000 --> 00:00:01,000\n字幕\n" {
				return errors.New("export mismatch")
			}
		}
		if kind != "PASS" {
			return errors.New("probe failed")
		}
		return nil
	default:
		return errors.New("unexpected window shutdown")
	}
}

func events(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "text/event-stream")
	io.WriteString(w, "data: first\n\n")
	if err := http.NewResponseController(w).Flush(); err != nil && !errors.Is(err, http.ErrNotSupported) {
		log.Print("stream flush failed")
	}
	select {
	case <-r.Context().Done():
		return
	case <-time.After(750 * time.Millisecond):
		io.WriteString(w, "data: last\n\n")
	}
}

func TestWorkspaceNavigation(t *testing.T) {
	const citation = "mygo://localhost/__research_source#"
	for _, tc := range []struct {
		raw   string
		click bool
		want  string
	}{
		{citation + "https%3A%2F%2Fexample.org%2Ffilm%3Fq%3Da%2520b%23history", true, "https://example.org/film?q=a%20b#history"},
		{citation + "https://example.org/", false, ""},
		{"https://example.org/", true, ""},
		{citation + "file:///local", true, ""},
		{citation + "https://user@example.org/", true, ""},
		{citation + "http://mygo.localhost/", true, ""},
		{citation + "http://127.0.0.1:8888/api/", true, ""},
	} {
		if got := researchSourceURL(mygo.WindowOpenRequest{URL: tc.raw, UserInitiated: tc.click}); got != tc.want {
			t.Errorf("source link %q: got %q, want %q", tc.raw, got, tc.want)
		}
	}
	for _, tc := range []struct {
		raw     string
		allowed bool
	}{
		{"mygo://localhost/", true},
		{"mygo://localhost/index.html#/canvas/lab-media", true},
		{"mygo://localhost/resources/abc/file", false},
		{"mygo://localhost:8080/", false},
		{"mygo://other.localhost/", false},
		{"mygo://name@localhost/", false},
		{"http://mygo.localhost/", false},
		{"wails://localhost/", false},
		{"about:blank", false},
		{"file:///index.html", false},
	} {
		if workspacePage(tc.raw) != tc.allowed {
			t.Errorf("unexpected native navigation decision for %s", tc.raw)
		}
	}
}

func TestCanceledStartupDoesNotOpenWorkspace(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	cancel()
	host := &workspace{ready: make(chan struct{})}
	if err := host.waitReady(ctx); !errors.Is(err, context.Canceled) {
		t.Fatalf("canceled page got workspace access before startup: %v", err)
	}
	close(host.ready)
	if err := host.waitReady(ctx); !errors.Is(err, context.Canceled) {
		t.Fatalf("canceled page got workspace access after startup: %v", err)
	}
}
