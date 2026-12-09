#!/usr/bin/env python3
"""Package locally rebuilt media binaries with their captured source provenance."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import zipfile

parser = argparse.ArgumentParser()
parser.add_argument('--root', type=Path, required=True)
parser.add_argument('--output', type=Path, required=True)
parser.add_argument('--version', required=True)
parser.add_argument('--desktop-version', required=True)
args = parser.parse_args()
if not re.fullmatch(r'v\d+\.\d+\.\d+-\d+', args.version) or not re.fullmatch(r'v\d+\.\d+\.\d+', args.desktop_version):
    parser.error('expected immutable component and desktop versions')
args.output.mkdir(parents=True, exist_ok=True)
base = 'https://video-b.qianxunjuhe.com/software/qianxun-juhe/components/media-' + args.version + '/'
github = 'https://github.com/smkicat/qianxun-juhe/releases/download/media-' + args.version + '/'
source = args.output / ('QianxunMedia-' + args.version + '-source.tar.gz')
if not source.is_file():
    parser.error('create the complete source archive before packaging binaries')

def metadata(file):
    return {'filename': file.name, 'size': file.stat().st_size,
            'sha256': hashlib.file_digest(file.open('rb'), 'sha256').hexdigest(),
            'urls': [base + file.name, github + file.name]}

source_meta = metadata(source)
manifest = {'schema': 1, 'version': args.version, 'source': source_meta, 'artifacts': {}}
lock = json.loads((args.root / 'complete-source-lock.json').read_text())
legal = {}
for file in (args.root / 'context/sources').rglob('*'):
    if file.is_file() and not file.is_symlink() and re.match(r'^(licen[cs]e|copying|notice|copyright|ofl)([._-]|$)', file.name, re.I):
        if file.stat().st_size > 2 * 1024**2:
            raise ValueError('Unexpected large license file: ' + str(file))
        relative = file.relative_to(args.root / 'context/sources').as_posix()
        data = file.read_bytes()
        legal[relative] = {'sha256': hashlib.sha256(data).hexdigest(), 'bytes': data}
for name, file in [('ffmpeg-wasm/LICENSE', args.root / 'context/LICENSE'),
                   ('emscripten/LICENSE', args.root / 'sources/emscripten/LICENSE')]:
    data = file.read_bytes()
    legal[name] = {'sha256': hashlib.sha256(data).hexdigest(), 'bytes': data}

for kind, directory in [('wasm', args.root / 'output/wasm/dist/esm'), ('windows-amd64', args.root / 'output/native/windows-amd64')]:
    archive = args.output / ('QianxunMedia-' + args.version + '-' + kind + '.zip')
    files = [directory / name for name in ['ffmpeg-core.js', 'ffmpeg-core.wasm']] if kind == 'wasm' else sorted(file for file in directory.rglob('*') if file.is_file())
    members = {}
    with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=7) as package:
        for file in files:
            data = file.read_bytes()
            name = file.relative_to(directory).as_posix()
            members[name] = hashlib.sha256(data).hexdigest()
            package.writestr(name, data)
        package.writestr('source-lock.json', json.dumps(lock, indent=2) + '\n')
        package.writestr('SOURCE.json', json.dumps(source_meta, indent=2) + '\n')
        package.writestr('README.txt', 'Qianxun Juhe independently rebuilt media components.\nFFmpeg and linked libraries retain their own licenses; this bundle is not MIT-only.\nComplete corresponding source, all pinned inputs and build recipes:\n' + '\n'.join(source_meta['urls']) + '\nSHA256: ' + source_meta['sha256'] + '\nSee licenses/ and source-lock.json.\n')
        package.writestr('licenses/index.json', json.dumps({name: {'sha256': record['sha256']} for name, record in legal.items()}, indent=2) + '\n')
        for name, record in legal.items():
            package.writestr('licenses/sources/' + name, record['bytes'])
        if kind == 'wasm':
            package.write(args.root / 'context/sources/ffmpeg/COPYING.GPLv2', 'LICENSE')
    manifest['artifacts'][kind] = {**metadata(archive), 'files': members}
(args.output / 'media-runtime.json').write_text(json.dumps(manifest, indent=2) + '\n')
print(json.dumps({'version': args.version, 'artifacts': {key: {'size': value['size'], 'sha256': value['sha256']} for key, value in manifest['artifacts'].items()}, 'source': source_meta}))
