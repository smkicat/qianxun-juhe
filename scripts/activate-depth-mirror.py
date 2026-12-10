#!/usr/bin/env python3
"""Expose verified optional CPU components without increasing software capacity."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import subprocess

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

parser = argparse.ArgumentParser()
parser.add_argument('--root', type=Path, required=True)
parser.add_argument('--staging', type=Path, required=True)
parser.add_argument('--public-key', type=Path, required=True)
parser.add_argument('--capacity-check', type=Path, required=True)
parser.add_argument('--desktop-version', required=True)
parser.add_argument('--check-only', action='store_true')
args = parser.parse_args()
root = args.root.resolve(strict=True)
stage = args.staging.resolve(strict=True)
if args.root.is_symlink() or args.staging.is_symlink() or stage == root or stage.is_relative_to(root):
    parser.error('use real, separate public and staging directories')
name = 'depth-runtime-manifest.v2.json'
envelope = json.loads((stage / name).read_bytes())
payload = base64.b64decode(envelope['payload'], validate=True)
public = Ed25519PublicKey.from_public_bytes(base64.b64decode(args.public_key.read_text().strip(), validate=True))
public.verify(base64.b64decode(envelope['signature'], validate=True), payload)
manifest = json.loads(payload)
if manifest['version'] != 2 or set(manifest['runtimes']) != {'windows-amd64/cpu', 'windows-amd64/cuda'}:
    parser.error('unexpected signed runtime platforms')
cpu = manifest['runtimes']['windows-amd64/cpu']
model = manifest['model']
items = {'QianxunDepth-v1-windows-amd64-cpu.zip': cpu, 'video_depth_anything_vits.pth': model}
expected = {name, *items}
if {file.name for file in stage.iterdir()} != expected:
    parser.error('unexpected or missing staged files')
for filename, item in items.items():
    primary = 'https://video-b.qianxunjuhe.com/software/qianxun-juhe/components/depth-v1/' + filename
    fallback = 'https://github.com/smkicat/qianxun-juhe/releases/download/depth-runtime-v1/' + filename
    file = stage / filename
    if item['urls'] != [primary, fallback] or file.is_symlink() or not file.is_file():
        parser.error('invalid component path or download sources')
    digest = hashlib.sha256()
    with file.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    if file.stat().st_size != item['size'] or digest.hexdigest() != item['sha256']:
        parser.error('component checksum mismatch: ' + filename)
if (stage / name).is_symlink():
    parser.error('manifest cannot be a symbolic link')
subprocess.run(['python3', str(args.capacity_check), '--root', str(root), '--version', args.desktop_version,
                '--incoming-bytes', str(sum(file.stat().st_size for file in stage.iterdir()))], check=True)
parent = root / 'components'
parent.mkdir(exist_ok=True)
target = parent / 'depth-v1'
if parent.is_symlink() or target.exists() or target.is_symlink() or stage.stat().st_dev != root.stat().st_dev:
    parser.error('component versions are immutable and must use the same filesystem')
if not args.check_only:
    # Staging stays private until activation; the static server needs read access
    # to the verified public files after the atomic rename.
    for file in stage.iterdir():
        file.chmod(0o644)
    stage.chmod(0o755)
    stage.rename(target)
print(json.dumps({'result': 'verified' if args.check_only else 'published', 'component': 'depth-v1',
                  'files': sorted(expected), 'signature': 'verified', 'cudaHostedOnGitHubOnly': True}))
