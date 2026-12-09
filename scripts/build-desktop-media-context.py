#!/usr/bin/env python3
"""Prepare a source-only Docker context with immutable dependency checkouts."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import urllib.request
import zipfile

parser = argparse.ArgumentParser()
parser.add_argument('--root', type=Path, required=True)
parser.add_argument('--sdk-image', required=True)
args = parser.parse_args()
if not re.fullmatch(r'emscripten/emsdk@sha256:[a-f0-9]{64}', args.sdk_image):
    parser.error('sdk-image must be an immutable Emscripten image digest')
root = args.root.resolve(strict=True)
sources = root / 'sources'
context = root / 'context'
if context.exists():
    parser.error('use a fresh context directory; existing build inputs are not overwritten')
lock = json.loads((root / 'source-lock.json').read_text())
if lock.get('sdkImage') and lock['sdkImage'] != args.sdk_image:
    parser.error('SDK digest does not match the captured source lock')
wrapper = sources / 'ffmpeg-wasm'
shutil.copytree(wrapper, context, symlinks=True, ignore=shutil.ignore_patterns('.git'))
context_sources = context / 'sources'
context_sources.mkdir()
for item in lock['sources']:
    if item['name'] in ['ffmpeg-wasm', 'emscripten']:
        continue
    shutil.copytree(sources / item['name'], context_sources / item['name'], symlinks=True, ignore=shutil.ignore_patterns('.git'))

# The SDK's SDL2 port is also part of the runtime's corresponding source.
port = (sources / 'emscripten/tools/ports/sdl2.py').read_text()
tag = re.search(r"^TAG = '([^']+)'", port, re.M)[1]
expected_sha512 = re.search(r"^HASH = '([a-f0-9]+)'", port, re.M)[1]
sdl_archive = root / 'SDL2-source.zip'
url = 'https://github.com/libsdl-org/SDL/archive/' + tag + '.zip'
if not sdl_archive.exists():
    with urllib.request.urlopen(url, timeout=120) as response, sdl_archive.open('wb') as output:
        shutil.copyfileobj(response, output)
assert hashlib.file_digest(sdl_archive.open('rb'), 'sha512').hexdigest() == expected_sha512
sdl = sources / 'sdl2'
sdl.mkdir(exist_ok=True)
with zipfile.ZipFile(sdl_archive) as archive:
    for member in archive.infolist():
        parts = Path(member.filename).parts
        if len(parts) < 2 or member.is_dir():
            continue
        target = sdl.joinpath(*parts[1:])
        assert target.resolve().is_relative_to(sdl.resolve())
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(archive.read(member))
shutil.copytree(sdl, context_sources / 'sdl2')
lock['archives'] = [{'name': 'sdl2', 'url': url, 'sha512': expected_sha512}]
lock['sdkImage'] = args.sdk_image
lock['wasmBuild'] = {'singleThread': True, 'cflags': '-O3 -msimd128', 'jobsPerStage': 2}

dockerfile = (context / 'Dockerfile').read_text()
dockerfile = re.sub(r'^# syntax=.*\n', '', dockerfile)
dockerfile = dockerfile.replace('FROM emscripten/emsdk:3.1.40 AS emsdk-base', 'FROM ' + args.sdk_image + ' AS emsdk-base')
dockerfile = re.sub(r'^ADD (https://[^\s]+\.git)#\$(\w+) /src$', lambda match: 'COPY sources/' + match[1].rsplit('/', 1)[1][:-4].lower() + ' /src', dockerfile, flags=re.M)
dockerfile = dockerfile.replace('RUN git clone --recursive -b $ZIMG_BRANCH https://github.com/sekrit-twc/zimg.git /src', 'COPY sources/zimg /src')
dockerfile = dockerfile.replace('RUN embuilder build sdl2 sdl2-mt', 'COPY sources/sdl2 /opt/qianxun-sdl2\nENV EMCC_LOCAL_PORTS=sdl2=/opt/qianxun-sdl2\nRUN embuilder build sdl2')
for script in (context / 'build').glob('*.sh'):
    text = re.sub(r'(?<!\S)-j(?=\s|$)', '-j2', script.read_text())
    script.write_text(text)
native_recipe = Path(__file__).with_name('build-native-media-windows.sh')
shutil.copy2(native_recipe, context / native_recipe.name)
dockerfile = dockerfile[:dockerfile.index('# Export ffmpeg-core.wasm')]
dockerfile += '''\nFROM emsdk-base AS native-windows-builder
RUN apt-get update && apt-get install -y --no-install-recommends gcc-mingw-w64-x86-64 g++-mingw-w64-x86-64 pkg-config nasm
COPY sources/native-x264 /native-src/native-x264
COPY sources/native-x265 /native-src/native-x265
COPY sources/native-ffmpeg /native-src/native-ffmpeg
COPY sources/zlib /native-src/zlib
COPY build-native-media-windows.sh /native-src/build.sh
RUN --mount=type=cache,target=/native-build bash /native-src/build.sh /native-src /native-build /native-output

FROM scratch AS exportor
COPY --from=ffmpeg-wasm-builder /src/dist /wasm/dist
COPY --from=native-windows-builder /native-output /native/windows-amd64
'''
assert not re.search(r'ADD https|git clone', dockerfile)
(context / 'Dockerfile').write_text(dockerfile)
(context / '.dockerignore').write_text('.git\n**/.git\nnode_modules\n**/node_modules\n**/__pycache__\n')
(context / 'source-lock.json').write_text(json.dumps(lock, indent=2) + '\n')
(root / 'complete-source-lock.json').write_text(json.dumps(lock, indent=2) + '\n')
print('Prepared Docker context: ' + str(context))
