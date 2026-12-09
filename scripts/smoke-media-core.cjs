// Exercise the rebuilt core directly, without a browser or any model request.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function main() {
  const directory = path.resolve(process.argv[2]);
  const font = process.argv[3];
  globalThis.self = globalThis;
  globalThis.location = { href: pathToFileURL(path.join(directory, 'ffmpeg-core.js')).href };
  const imported = require(path.join(directory, 'ffmpeg-core.js'));
  const createCore = imported.default || imported;
  const core = await createCore({ wasmBinary: fs.readFileSync(path.join(directory, 'ffmpeg-core.wasm')) });
  const logs = [];
  core.setLogger(({ message }) => logs.push(message));
  function exec(args) {
    core.reset();
    const result = core.exec(...args);
    assert.equal(result, 0, logs.slice(-30).join('\n'));
  }
  exec(['-f', 'lavfi', '-i', 'color=c=red:s=64x48:r=5:d=0.4', '-threads', '1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', 'first.mp4']);
  exec(['-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.4', '-threads', '1', '-c:a', 'aac', 'tone.m4a']);
  core.FS.writeFile('concat.txt', new TextEncoder().encode("file 'first.mp4'\nfile 'first.mp4'\n"));
  exec(['-f', 'concat', '-safe', '0', '-i', 'concat.txt', '-c', 'copy', 'joined.mp4']);
  const filters = [];
  if (font) {
    core.FS.mkdir('/fonts');
    core.FS.writeFile('/fonts/test.ttf', fs.readFileSync(font));
    core.FS.writeFile('captions.ass', new TextEncoder().encode('[Script Info]\nScriptType: v4.00+\nPlayResX: 64\nPlayResY: 48\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,12,&H00FFFFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,1,0,2,1,1,1,1\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:00.00,0:00:01.00,Default,,0,0,0,,Qianxun\n'));
    filters.push('-vf', 'subtitles=captions.ass:fontsdir=/fonts');
  }
  exec(['-i', 'joined.mp4', '-i', 'tone.m4a', ...filters, '-threads', '1', '-c:v', 'libx264', '-c:a', 'aac', '-shortest', 'result.mp4']);
  core.reset();
  core.ffprobe('-v', 'error', '-show_entries', 'stream=codec_name,width,height:format=duration', '-of', 'json', 'result.mp4', '-o', 'facts.json');
  const facts = JSON.parse(new TextDecoder().decode(core.FS.readFile('facts.json')));
  assert(facts.streams.some(item => item.codec_name === 'h264' && item.width === 64 && item.height === 48));
  assert(facts.streams.some(item => item.codec_name === 'aac'));
  assert(Number(facts.format.duration) > 0 && Number(facts.format.duration) < 1.5);
  assert(core.FS.readFile('result.mp4').length > 1000);
  console.log(JSON.stringify({ result: 'passed', h264: true, aac: true, concat: true, subtitles: Boolean(font), facts }));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
