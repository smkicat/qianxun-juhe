"""Compare the canvas Wasm worker and the desktop FFmpeg path on the same fixture.

Run from the repository with Go, Bun, ffmpeg and ffprobe on PATH, the pinned
web dependencies and media runtime installed, and CHROME_PATH or Playwright
Chromium available. Only the generated clip and a temporary build are used.
"""

import json
import os
from pathlib import Path
import statistics
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"

NATIVE = r'''
package editing
import ("os";"path/filepath";"testing";"time";"fmt")
func TestMeasureCanvasEdit(t *testing.T) {
    dir := os.Getenv("QX_BENCH_DIR")
    for _, op := range []VideoEdit{
        {Operation:"trim", StartMs:1500, EndMs:4500},
        {Operation:"crop", Crop:&VideoCrop{X:160, Y:90, Width:960, Height:540}},
    } {
        for i:=range 3 {
            temp:=t.TempDir()
            start:=time.Now()
            src,err:=OpenShotSource(t.Context(),filepath.Join(dir,"input.mp4"))
            if err!=nil { t.Fatal(err) }
            files,err:=src.Edit(t.Context(),temp,op)
            if err!=nil { t.Fatal(err) }
            elapsed:=time.Since(start).Milliseconds()
            data,err:=os.ReadFile(files[0].Path)
            if err!=nil { t.Fatal(err) }
            if err=os.WriteFile(filepath.Join(dir,fmt.Sprintf("native-%s-%d.mp4",op.Operation,i)),data,0600);err!=nil{ t.Fatal(err) }
            fmt.Printf("measure native %s %d %d\n",op.Operation,i,elapsed)
        }
    }
}
'''

WORKER = r'''
import { build } from 'vite';
import { chromium } from 'playwright';
import { join,resolve,sep } from 'node:path';
const root=process.cwd(), dir=process.env.QX_BENCH_DIR, dist=join(dir,"bundle");
const version=(await Bun.file("../release/media-runtime.json").json()).version;
await build({ root, configFile:false, publicDir:false, cacheDir:join(dir,"cache"),logLevel:"error",
    resolve:{alias:{"@":resolve(root,"src")}},
    define:{__BEEFTV_HEAVY_MEDIA_ENABLED__:"true",__APP_VERSION__:'"benchmark"',__APP_CHANGELOG__:'""'},
    build:{outDir:dist,rolldownOptions:{input:join(dir,"entry.js"),output:{entryFileNames:"entry.js"}}}
});
const server=Bun.serve({hostname:"127.0.0.1",port:0,fetch(req){
    const path=new URL(req.url).pathname;
    if(path==="/favicon.ico")return new Response(null,{status:204});
    if(path==="/")return new Response('<!doctype html><script type="module" src="/entry.js"></script>',{headers:{"content-type":"text/html"}});
    if(path==="/input.mp4")return new Response(Bun.file(join(dir,"input.mp4")));
    if(req.method==="POST" && /^\/worker-(trim|crop)-[0-2]\.mp4$/.test(path))
        return Bun.write(join(dir,path.slice(1)),req).then(()=>new Response("ok"));
    const base=path.startsWith("/qianxun-media/"+version+"/")?join(root,"public","qianxun-media",version):dist;
    const file=resolve(base,base===dist?"."+path:path.split("/").pop());
    return file.startsWith(base+sep)?new Response(Bun.file(file)):new Response(null,{status:404});
}});
let browser;
try {
    browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true});
    for(const op of ["trim","crop"]){
        const page=await browser.newPage();
        page.on("pageerror",e=>console.error(e.message));
        await page.goto(server.url.toString());
        await page.waitForFunction(()=>typeof window.measure==="function");
        for(let i=0;i<3;i++)console.log("measure worker",op,i,await page.evaluate(([op,i])=>window.measure(op,i),[op,i]));
        await page.close();
    }
} finally { await browser?.close(); server.stop(true); }
'''
ENTRY = r'''
import { trimVideoSegment, cropVideo } from "@/lib/canvas/canvas-video-segment";
window.measure=async (op,i)=>{
    const src={url:"/input.mp4"};
    const start=performance.now();
    const blob=op==="trim"?await trimVideoSegment(src,{startMs:1500,endMs:4500},6000)
        :await cropVideo(src,{x:160,y:90,width:960,height:540});
    const elapsed=Math.round(performance.now()-start);
    const response=await fetch("/worker-"+op+"-"+i+".mp4",{method:"POST",body:blob});
    if(!response.ok)throw Error("could not save output");
    return elapsed;
};
'''


def measure(directory):
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-f", "lavfi", "-i",
                    "testsrc2=size=1280x720:rate=30:duration=6", "-f", "lavfi", "-i", "sine=duration=6",
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-c:a", "aac",
                    str(directory / "input.mp4")], check=True)
    (directory / "entry.js").write_text(ENTRY, encoding="utf-8")
    helper = directory / "edit_test.go"
    helper.write_text(NATIVE, encoding="utf-8")
    overlay = directory / "overlay.json"
    target = ROOT / "backend/internal/editing/measure_canvas_edit_test.go"
    overlay.write_text(json.dumps({"Replace": {str(target): str(helper)}}), encoding="utf-8")
    env = {**os.environ, "QX_BENCH_DIR": str(directory)}
    timings = {}
    for cwd, command, script in [
        (WEB, ["bun", "-"], WORKER),
        (ROOT / "backend", ["go", "test", "-overlay", str(overlay), "./internal/editing",
                            "-run", "^TestMeasureCanvasEdit$", "-count=1", "-v"], None),
    ]:
        output = subprocess.run(command, cwd=cwd, env=env, input=script, text=True,
                                stdout=subprocess.PIPE, timeout=300)
        print(output.stdout, flush=True)
        output.check_returncode()
        for line in output.stdout.splitlines():
            if not line.startswith("measure "):
                continue
            _, engine, op, number, ms = line.split()
            path = directory / f"{engine}-{op}-{number}.mp4"
            info = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-of", "json",
                              "-show_entries", "stream=codec_type,width,height:format=duration", str(path)]))
            streams = {s["codec_type"]: s for s in info["streams"]}
            if set(streams) != {"audio", "video"}:
                raise ValueError("Missing output track")
            video = streams["video"]
            expected = (1280, 720, 3) if op == "trim" else (960, 540, 6)
            if (video["width"], video["height"]) != expected[:2] or abs(float(info["format"]["duration"]) - expected[2]) > .1:
                raise ValueError("Unexpected dimensions or duration")
            timings.setdefault((engine, op), []).append(int(ms))
    for engine in ["worker", "native"]:
        for op in ["trim", "crop"]:
            runs = timings[engine, op]
            if len(runs) != 3:
                raise ValueError("Incomplete measurements")
            print(engine, op, "median_ms", statistics.median(runs))


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="qx-video-measure-") as temp:
        measure(Path(temp))
