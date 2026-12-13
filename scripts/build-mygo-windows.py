"""Build and exercise a clean-install MyGo package without using an existing desktop build."""
import hashlib
import json
import os
import re
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
LAB = ROOT / "backend/cmd/desktoplab"
WEB = ROOT / "web"
TOOLS = ROOT / ".local/tools"
VERSION = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
OUT = ROOT / f"dist/QianxunJuhe-{VERSION}-windows-amd64-setup.exe"


def package_protocols(destination):
    destination.mkdir()
    for manifest in sorted((ROOT / "plugin-packages").glob("*/manifest.json")):
        source = manifest.parent
        with zipfile.ZipFile(destination / f"{source.name}.beeftv-plugin", "w", zipfile.ZIP_DEFLATED) as package:
            for path in sorted(source.rglob("*")):
                relative = path.relative_to(source)
                if relative.parts[0] not in {"manifest.json", "README.md", "docs", "assets", "web", "backend", "LICENSE"}:
                    continue
                if path.is_symlink() or path.is_junction():
                    raise ValueError(f"Linked plugin entry: {path}")
                if path.is_file():
                    package.write(path, relative.as_posix())


def build(stage):
    env = os.environ.copy()
    if not re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+", VERSION):
        raise ValueError("Invalid release version")
    env.update(CGO_ENABLED="1", BEEFTV_FULL_MEDIA_RESOURCES="1", CANVAS_BUILD_VERSION=VERSION)
    env["PATH"] = os.pathsep.join([
        str(TOOLS / "bun-1.4.5/bun-windows-x64"),
        str(TOOLS / "node-v24.15.0-win-x64"),
        str(TOOLS / "msys64/ucrt64/bin"),
        str(TOOLS / "nsis-3.13"),
        str(Path(os.environ["ProgramFiles(x86)"]) / "NSIS"),
        env["PATH"],
    ])
    ui = stage / "ui"
    nsis = shutil.which("makensis.exe", path=env["PATH"])
    if not nsis:
        raise RuntimeError("NSIS is required for Windows")
    node = shutil.which("node.exe", path=env["PATH"])
    if not node:
        raise RuntimeError("Install the pinned Node.js distribution")
    env["BEEFTV_NODE_RUNTIME"] = str(Path(node).parent)
    subprocess.run([sys.executable, "scripts/prepare-release-media.py", "--kind", "wasm"], cwd=ROOT, env=env, check=True)
    subprocess.run(["pwsh", "-NoProfile", "-File", "scripts/package-media-runtime-windows.ps1",
                    "-Destination", str(stage / "media-runtime")], cwd=ROOT, env=env, check=True)
    package_protocols(stage / "plugin-packages")
    env["CANVAS_OFFICIAL_PLUGIN_DIR"] = str(stage / "plugin-packages")
    env["QIANXUN_LAB_FFMPEG"] = str(stage / "media-runtime/ffmpeg.exe")
    subprocess.run(["go", "test", "./internal/handler", "-run", "^TestDesktopVideoShots$", "-count=1", "-v"],
                   cwd=ROOT / "backend", check=True,
                   env=dict(env, CANVAS_FFMPEG_PATH=env["QIANXUN_LAB_FFMPEG"],
                            CANVAS_FFPROBE_PATH=str(stage / "media-runtime/ffprobe.exe")))
    public_key = (ROOT / "release/updater-public-key.txt").read_text(encoding="utf-8").strip()
    subprocess.run(["go", "run", "./cmd/update-release", "verify-depth", "--input",
                    "../release/depth-runtime-manifest.v2.json", "--public-key", "../release/updater-public-key.txt"],
                   cwd=ROOT / "backend", env=env, check=True)
    subprocess.run(["bun", "scripts/package-agent-host.mjs", "windows/amd64", str(stage / "agent-host"), "--mygo"],
                   cwd=ROOT, env=env, check=True)
    env["QIANXUN_LAB_UI"] = str(ui)
    env["QIANXUN_NATIVE_LAB"] = "1"
    subprocess.run(["bun", "run", "vite", "build", "--logLevel", "warn", "--outDir", str(ui)], cwd=WEB, env=env, check=True)
    media = json.loads((ROOT / "release/media-runtime.json").read_text(encoding="utf-8"))["version"]
    for name in ("ffmpeg-core.js", "ffmpeg-core.wasm"):
        if not (ui / "qianxun-media" / media / name).is_file():
            raise RuntimeError(f"Missing {media}/{name}")
    flags = (f"-X infinite-canvas/backend/internal/buildinfo.Version={VERSION} "
             f"-X infinite-canvas/backend/internal/app.depthWindowsManifestPublicKeyBase64={public_key}")
    cli = stage / "cli/qianxuntv.exe"
    cli.parent.mkdir()
    subprocess.run(["go", "build", "-trimpath", "-ldflags", f"-s -w -X infinite-canvas/backend/internal/buildinfo.Version={VERSION}",
                    "-o", str(cli), "./cmd/beeftv"], cwd=ROOT / "backend", env=env, check=True)
    # The desktop API only accepts a CLI adjacent to the running executable.
    # Place the test binary beside the real cli directory, outside the installer inputs.
    probe = stage / "desktoplab.test.exe"
    subprocess.run(["go", "test", "-c", "-ldflags", flags, "-o", str(probe), "."], cwd=LAB, env=env, check=True)
    # The release host must resolve its own media runtime on a clean Windows PC.
    native_env = dict(env, QIANXUN_LAB_CLI="required")
    native_env.pop("CANVAS_FFMPEG_PATH", None)
    native_env.pop("CANVAS_FFPROBE_PATH", None)
    system_root = os.environ["SystemRoot"]
    native_env["PATH"] = os.pathsep.join([str(Path(system_root) / "System32"), system_root])
    subprocess.run([str(probe), "-test.v", "-test.count=1", "-test.timeout=8m"], cwd=LAB,
                   env=native_env, check=True)
    icon = WEB / "public/qianxun-favicon.ico"
    rc = stage / "app.rc"
    rc.write_text(f'1 ICON "{icon.as_posix()}"\n', encoding="utf-8")
    # The external Windows linker requires the .syso to exist in the package.
    with tempfile.NamedTemporaryFile(dir=LAB, prefix="icon", suffix="_windows_amd64.syso", delete_on_close=False) as obj:
        obj.close()
        subprocess.run(["windres", "-i", str(rc), "-O", "coff", "-o", obj.name], env=env, check=True)
        subprocess.run(["go", "build", "-trimpath", "-ldflags", f"-s -w -H windowsgui {flags}",
                        "-o", str(stage / "QianxunMyGo.exe"), "."], cwd=LAB, env=env, check=True)
    subprocess.run([nsis, "/V2", "/INPUTCHARSET", "UTF8", f"/DSTAGE={stage}", f"/DROOT={ROOT}", f"/DOUTPUT={OUT.name}",
                    f"/DMEDIA={media}", str(LAB / "preview.nsi")], env=env, check=True)
    package = stage / OUT.name
    # Run the actual installer away from the repository. Development launches
    # can otherwise discover missing protocol packages via the working directory.
    check = stage / "check"
    subprocess.run([str(package), "/S", f"/D={check}"], cwd=stage, check=True)
    plugins = list((stage / "plugin-packages").glob("*.beeftv-plugin"))
    if not plugins or (check / "data").exists():
        raise RuntimeError("Unexpected fresh-install layout")
    for source in plugins:
        if source.read_bytes() != (check / "plugin-packages" / source.name).read_bytes():
            raise RuntimeError(f"Plugin mismatch: {source.name}")
    for relative in ("QianxunMyGo.exe", "cli/qianxuntv.exe", "agent-host/licenses/cli-go/go-notices.json",
                     "ui/index.html", "ui/brand/qianxun-icon-32.png",
                     "ui/qianxun-favicon.ico", "media-runtime/ffmpeg.exe", "media-runtime/ffprobe.exe",
                     "agent-host/server.mjs", "agent-host/runtime/node.exe", "agent-host/licenses/go/go-notices.json"):
        if not (check / relative).is_file():
            raise RuntimeError(f"Missing installation asset: {relative}")
    if (check / "cli/qianxuntv.exe").read_bytes() != cli.read_bytes():
        raise RuntimeError("Installed CLI differs from build")
    subprocess.run([sys.executable, "scripts/smoke-packaged-cli.py", "--platform", "windows-amd64",
                    "--installed-dir", str(check)], cwd=ROOT, env=env, check=True)
    subprocess.run([str(check / "agent-host/runtime/node.exe"), "--check", str(check / "agent-host/server.mjs")], check=True)
    print("Clean install verified, protocol packages:", len(plugins))
    with package.open("rb") as stream:
        print("SHA256", hashlib.file_digest(stream, "sha256").hexdigest())
    OUT.parent.mkdir(exist_ok=True)
    package.replace(OUT)
    print(OUT, OUT.stat().st_size)


if __name__ == "__main__":
    if os.name != "nt":
        raise SystemExit("Windows only")
    (ROOT / ".local").mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="mygo-build-", dir=ROOT / ".local") as temp:
        build(Path(temp))
