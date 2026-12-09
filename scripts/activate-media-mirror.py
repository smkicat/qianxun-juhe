#!/usr/bin/env python3
"""Atomically expose a source-complete media component after checking every byte."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument('--root', type=Path, required=True)
parser.add_argument('--staging', type=Path, required=True)
parser.add_argument('--manifest', type=Path, required=True)
parser.add_argument('--desktop-version', required=True)
parser.add_argument('--capacity-check', type=Path, required=True)
args = parser.parse_args()
manifest = json.loads(args.manifest.read_text())
if not re.fullmatch(r'v\d+\.\d+\.\d+-\d+', manifest['version']):
    parser.error('invalid immutable component version')
root = args.root.resolve(strict=True)
staging = args.staging.resolve(strict=True)
if staging == root or staging.is_relative_to(root) or args.staging.is_symlink():
    parser.error('staging must be a separate real directory outside the public root')
items = [manifest['source'], *manifest['artifacts'].values()]
expected = {item['filename'] for item in items}
if set(file.name for file in staging.iterdir()) != expected:
    parser.error('staging contains unexpected or missing files')
for item in items:
    file = staging / item['filename']
    if file.is_symlink() or not file.is_file() or file.resolve().parent != staging:
        parser.error('invalid staged component member')
    digest = hashlib.sha256()
    with file.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    if file.stat().st_size != item['size'] or digest.hexdigest() != item['sha256']:
        parser.error('component checksum or size mismatch: ' + file.name)
subprocess.run(['python3', str(args.capacity_check), '--root', str(root), '--version', args.desktop_version,
                '--incoming-bytes', str(sum(item['size'] for item in items))], check=True)
parent = root / 'components'
parent.mkdir(exist_ok=True)
if parent.is_symlink():
    parser.error('components directory cannot be a symbolic link')
target = parent / ('media-' + manifest['version'])
if target.exists() or target.parent.resolve() != parent:
    parser.error('component versions are immutable; refusing to overwrite')
staging.rename(target)
print(json.dumps({'result': 'published', 'component': manifest['version'], 'files': sorted(expected)}))
