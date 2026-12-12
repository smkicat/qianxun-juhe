"""Measure Windows navigation in two native hosts using the same trusted Vite output."""
import argparse
import json
import os
from pathlib import Path
import re
import statistics
import subprocess
import tempfile
import time

ROOT = Path(__file__).resolve().parents[1]
PROBE = Path(__file__).with_name("desktop-navigation-probe.js")
WORKSPACE_STAGES = ("workspace", "schema", "service", "defaults", "prompts", "workflow", "skills", "packages")

# An overlay keeps the marker and temporary entry point out of production builds.
ENTRY = """
package main

import (
    "context"
    "fmt"
    "os"
    "path/filepath"
    "strings"
    "time"
    HOST_IMPORTS
)

type NavigationBench struct {
    start time.Time
    done chan bool
}

func (b *NavigationBench) Mark(event string) {
    if strings.HasPrefix(event, "home ") && len(event) < 50 && !strings.ContainsAny(event, "\\r\\n") {
        fmt.Printf("NAV %s %d\\n", event, time.Since(b.start).Milliseconds())
        return
    }
    if len(event) < 180 && !strings.ContainsAny(event, "\\r\\n") {
        fmt.Println("NAV result", event)
    }
    select {
    case b.done <- true:
    default:
    }
}

func main() {
    b := &NavigationBench{time.Now(), make(chan bool, 1)}
    base, err := os.Getwd()
    if err != nil || !strings.HasPrefix(filepath.Base(filepath.Dir(base)), "navtmp-") {
        panic("benchmark requires a disposable workspace")
    }
    profile := filepath.Join(base, "webview")
    dir := filepath.Join(base, "workspace")
    if err := os.MkdirAll(dir, 0700); err != nil { panic(err) }
    if err := os.Setenv("WEBVIEW2_USER_DATA_FOLDER", profile); err != nil { panic(err) }
    web := os.DirFS(os.Getenv("BENCH_UI"))
    data, err := os.ReadFile(os.Getenv("BENCH_JS"))
    if err != nil { panic(err) }
    HOST_START
}
"""

WAILS = """
    app := newDesktopApp(dir)
    opts := desktopAppOptions(app)
    opts.Width, opts.Height, opts.StartHidden = 1280, 800, true
    opts.Windows.WebviewUserDataPath = profile
    opts.AssetServer.Assets = web
    opts.SingleInstanceLock = nil
    opts.Bind = append(opts.Bind, b)
    opts.OnStartup = func(ctx context.Context) {
        start := time.Now()
        app.startup(ctx)
        fmt.Printf("NAV backend %d\\n", time.Since(start).Milliseconds())
    }
    opts.OnDomReady = func(ctx context.Context) {
        wr.WindowExecJS(ctx, "window.navMark=window.go.main.NavigationBench.Mark;" + string(data))
        go func() { <-b.done; wr.Quit(ctx) }()
    }
    if err := wails.Run(opts); err != nil { panic(err) }
"""

MYGO = """
    mygo.App.SetName("QianxunNavigationLab")
    mygo.App.SetPath(mygo.PathUserData, profile)
    start := time.Now()
    h := startWorkspace(dir)
    defer h.close()
    if os.Getenv("BENCH_SERIAL") == "1" {
        if err := h.waitReady(context.Background()); err != nil { panic(err) }
    }
    go func() {
        if err := h.waitReady(context.Background()); err != nil { panic(err) }
        fmt.Printf("NAV backend %d\\n", time.Since(start).Milliseconds())
    }()
    mygo.BindAs("NavigationBench", b)
    mygo.App.WhenReady(func() { go func() { <-b.done; mygo.App.Quit() }() })
    script := "window.navMark=(s)=>window.mygo.call('NavigationBench.Mark',s);" + string(data)
    if err := h.run(web, http.NotFoundHandler(), script); err != nil { panic(err) }
"""


def build_host(temp, host, *, compare_plugin_io=False):
    if host in ("mygo", "workspace"):
        source = ROOT / "backend/cmd/desktoplab/main_windows.go"
        imports = '"net/http"\n"github.com/egoist/mygo"'
        entry = MYGO
    else:
        source = ROOT / "backend/cmd/desktop/main.go"
        imports = '"github.com/wailsapp/wails/v2"\nwr "github.com/wailsapp/wails/v2/pkg/runtime"'
        entry = WAILS
    main = temp / f"{host}.go"
    code = source.read_text(encoding="utf-8")
    if code.count("func main() {") != 1:
        raise RuntimeError(f"Unexpected entry point in {source}")
    main.write_text(code.replace("func main() {", "func regularEntry() {"), encoding="utf-8")
    fixture = temp / f"{host}_bench.go"
    template = ENTRY
    if host == "workspace":
        # The desktop entry still uses openRuntime and its normal service
        # configuration, but no window or WebView2 is created.
        imports = ""
        template = ENTRY.split("    profile :=")[0] + """
    dir := filepath.Join(base, "workspace")
    rt, err := openRuntime(dir)
    if err != nil { panic(err) }
    fmt.Printf("NAV workspace %d\\n", time.Since(b.start).Milliseconds())
    if err := rt.Close(context.Background()); err != nil { panic(err) }
}
"""
    fixture.write_text(template.replace("HOST_IMPORTS", imports).replace("HOST_START", entry), encoding="utf-8")
    overlay = temp / f"{host}.json"
    replacements = {
        str(source): str(main),
        str(source.with_name("navbench_windows.go")): str(fixture),
    }
    if compare_plugin_io:
        # Only the benchmark binary can force the durable fallback for every
        # official archive. The release binary never reads this environment flag.
        bootstrap = ROOT / "backend/internal/plugins/bootstrap.go"
        code = bootstrap.read_text(encoding="utf-8")
        anchor = "remaining := 2 << 20"
        if code.count(anchor) != 1:
            raise RuntimeError("Cannot locate official archive budget")
        override = 'if os.Getenv("BENCH_COPY_ARCHIVES") == "1" { remaining = 0 }'
        instrumented = temp / "plugin_bootstrap.go"
        instrumented.write_text(code.replace(anchor, anchor + "\n" + override), encoding="utf-8")
        replacements[str(bootstrap)] = str(instrumented)
    if host == "workspace":
        runtime = ROOT / "backend/internal/bootstrap/runtime.go"
        code = runtime.read_text(encoding="utf-8")
        instrumented = temp / "workspace_runtime.go"
        # Insert markers between existing statements, preserving all error paths.
        for label, start, end in (
            ("schema", "if cfg.AutoMigrate {", "repo := repository.New(db)"),
            ("service", "svc := app.NewLocal(repo, cfg.DataDir)", "cleanupService := func() {"),
            ("defaults", "if err := initializeService(svc); err != nil {", "providerConfig, configErr :="),
        ):
            if code.count(start) != 1 or code.count(end) != 1 or code.index(start) >= code.index(end):
                raise RuntimeError(f"Unable to isolate {label}")
            code = code.replace(start, f"{label}Start := time.Now()\n" + start)
            marker = f'fmt.Printf("NAV {label} %d\\n", time.Since({label}Start).Milliseconds())\n'
            code = code.replace(end, marker + end)
        # Keep each timing attached to its initializer, even if their order changes.
        for method, label in (("EnsureDefaultPromptTemplates", "prompts"),
                              ("EnsureBuiltinProjectWorkflowTemplate", "workflow"),
                              ("EnsureBuiltinSkills", "skills"), ("EnsureSkillPackages", "packages")):
            ref = f"svc.{method},"
            if code.count(ref) != 1:
                raise RuntimeError(f"Unable to isolate {method}")
            code = code.replace(ref, f'''func() error {{
                start := time.Now()
                err := svc.{method}()
                fmt.Printf("NAV {label} %d\\n", time.Since(start).Milliseconds())
                return err
            }},''')
        instrumented.write_text(code, encoding="utf-8")
        replacements[str(runtime)] = str(instrumented)
    overlay.write_text(json.dumps({"Replace": replacements}), encoding="utf-8")
    exe = temp / f"{host}.exe"
    subprocess.run(["go", "build", "-tags", "production", "-overlay", str(overlay), "-o", str(exe), "."],
                   cwd=source.parent, env=dict(os.environ, CGO_ENABLED="1"), check=True)
    return exe


def measure(exe, directory, env):
    directory.mkdir(exist_ok=True)
    proc = subprocess.run([str(exe)], cwd=directory, env=env, stdout=subprocess.PIPE,
                          stderr=subprocess.STDOUT, timeout=90)
    text = proc.stdout.decode("utf-8", "replace")
    if exe.stem == "workspace":
        stages = dict(re.findall(r"^NAV (\w+) (\d+)\s*$", text, re.MULTILINE))
        if proc.returncode or (directory / "webview").exists():
            raise RuntimeError("No isolated workspace result")
        copies = sum(1 for _ in (directory / "workspace/plugin-packages").glob("*.beeftv-plugin"))
        return [int(stages[key]) for key in WORKSPACE_STAGES] + [copies]
    # WebView2 may hold the profile briefly after the parent exits.
    lock = directory / "webview/EBWebView/lockfile"
    deadline = time.monotonic() + 15
    while lock.exists() and time.monotonic() < deadline:
        try:
            with lock.open("rb"):
                break
        except FileNotFoundError:
            break
        except PermissionError:
            time.sleep(0.1)
    home = re.search(r"^NAV home (\d+) (\d+) (\d+)\s*$", text, re.MULTILINE)
    backend = re.search(r"^NAV backend (\d+)\s*$", text, re.MULTILINE)
    result = re.search(r"^NAV result ok ((?:canvas=\d+ home=\d+ ){3}canvas=\d+)\s*$", text, re.MULTILINE)
    if proc.returncode or not home or not backend or not result:
        reason = re.search(r"^NAV result (blocked|failed) (canvas|home)( modal| other)?", text, re.MULTILINE)
        raise RuntimeError(f"{exe.stem} {reason[0] if reason else 'no complete result'}")
    return [int(home[3]), int(backend[1]), int(home[1]), int(home[2]),
            *map(int, re.findall(r"canvas=(\d+)", result[1]))]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ui", type=Path, required=True, help="Trusted local build containing index.html")
    parser.add_argument("--scratch", type=Path, help="Existing parent on the disk being tested")
    parser.add_argument("--runs", type=int, default=4)
    parser.add_argument("--reopen", action="store_true", help="Also reopen each trial's own profile once")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--compare-startup", action="store_true",
                      help="Compare serial and parallel initialization in the same MyGo binary")
    mode.add_argument("--workspace-only", action="store_true",
                      help="Time the local service and SQLite schema setup without starting a WebView")
    mode.add_argument("--compare-plugin-io", action="store_true",
                      help="Compare fresh MyGo launches with and without per-package disk copies")
    args = parser.parse_args()
    ui = args.ui.resolve(strict=True)
    plugins = ui.parent / "plugin-packages"
    if os.name != "nt" or not (ui / "index.html").is_file() or args.runs < 1:
        parser.error("Run on Windows with a trusted build and a positive number of trials")
    env = dict(os.environ, BENCH_UI=str(ui), BENCH_JS=str(PROBE.resolve()))
    if plugins.is_dir():
        env["CANVAS_OFFICIAL_PLUGIN_DIR"] = str(plugins)
    with tempfile.TemporaryDirectory(dir=args.scratch, prefix="navtmp-") as tmp:
        temp = Path(tmp).resolve()
        if args.workspace_only:
            hosts = {"workspace": build_host(temp, "workspace")}
        elif args.compare_plugin_io:
            shipped = len(list(plugins.glob("*.beeftv-plugin")))
            if not shipped:
                parser.error("Expected packaged protocols next to the trusted UI")
            exe = build_host(temp, "mygo", compare_plugin_io=True)
            hosts = {"copied": exe, "snapshot": exe}
        elif args.compare_startup:
            exe = build_host(temp, "mygo")
            hosts = {"serial": exe, "parallel": exe}
        else:
            hosts = {name: build_host(temp, name) for name in ("wails", "mygo")}
        results = {}
        print("Durations in ms. Host startup and page timings can overlap.")
        print(" | ".join((*WORKSPACE_STAGES, "workspace package copies")) if args.workspace_only else
              "home total | backend | document interactive | navigation to home | first project | repeat x3")
        for i in range(args.runs):
            for name in (list(hosts) if i % 2 == 0 else reversed(hosts)):
                for phase in (("fresh", "reopen") if args.reopen else ("fresh",)):
                    directory = temp / f"{name}-{i}"
                    row = measure(hosts[name], directory, dict(env, BENCH_SERIAL=str(int(name == "serial")),
                                  BENCH_COPY_ARCHIVES=str(int(name == "copied"))))
                    if args.compare_plugin_io:
                        copies = len(list((directory / "workspace/plugin-packages").glob("*.beeftv-plugin")))
                        if (name == "copied" and copies != shipped) or (name == "snapshot" and copies >= shipped):
                            raise RuntimeError("Unable to verify the package copy comparison")
                        print(name, phase, "workspace package copies", copies)
                    results.setdefault((name, phase), []).append(row)
                    print(name, phase, i + 1, *row, flush=True)
        for (name, phase), rows in results.items():
            if args.workspace_only:
                print(name, phase, "median", *(statistics.median(col) for col in zip(*rows)))
                continue
            print(name, phase, "median_ms", *(statistics.median(r[i] for r in rows) for i in range(5)),
                  statistics.median(x for r in rows for x in r[5:]))


if __name__ == "__main__":
    main()
