#!/usr/bin/env python3
"""Validate source, signed platform feeds and capacity before activating downloads."""
import argparse
import base64
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

parser = argparse.ArgumentParser()
parser.add_argument('--root', type=Path, required=True)
parser.add_argument('--staging', type=Path, required=True)
parser.add_argument('--capacity-check', type=Path, required=True)
parser.add_argument('--public-key', type=Path, required=True)
parser.add_argument('--notes', type=Path, required=True)
parser.add_argument('--check-only', action='store_true')
args = parser.parse_args()
root, stage = args.root.resolve(strict=True), args.staging.resolve(strict=True)
if args.root.is_symlink() or args.staging.is_symlink() or stage.is_relative_to(root):
    parser.error('use real, separate public and private directories')
receipt = json.loads((stage / 'download-receipt.json').read_text())
version, commit = receipt['version'], receipt['commit']
if not re.fullmatch(r'v\d+\.\d+\.\d+', version) or not re.fullmatch(r'[a-f0-9]{40}', commit):
    parser.error('invalid release identity')
artifacts = receipt['artifacts']
expected = {'QianxunJuhe-' + version + '-' + platform + suffix for platform, suffixes in [
    ('windows-amd64', ['-setup.exe', '.zip']), ('darwin-arm64', ['.dmg', '.zip']), ('darwin-amd64', ['.dmg', '.zip'])] for suffix in suffixes}
expected.add('QianxunJuhe-' + version + '-source.tar.gz')
by_name = {item['filename']: item for item in artifacts}
if set(by_name) != expected or len(artifacts) != 7:
    parser.error('missing or duplicate release artifacts')
files = stage / 'files'
if files.is_symlink() or set(file.name for file in files.iterdir()) != expected:
    parser.error('unexpected files in publication stage')
for name, item in by_name.items():
    file = files / name
    digest = hashlib.sha256()
    if file.is_symlink() or not file.is_file():
        parser.error('invalid release file: ' + name)
    with file.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(chunk)
    if file.stat().st_size != item['size'] or digest.hexdigest() != item['sha256']:
        parser.error('release checksum mismatch: ' + name)
    if item['url'] != 'https://video-b.qianxunjuhe.com/software/qianxun-juhe/versions/' + version + '/' + name or item['githubUrl'] != 'https://github.com/smkicat/qianxun-juhe/releases/download/' + version + '/' + name:
        parser.error('release download URL mismatch: ' + name)
public_key = Ed25519PublicKey.from_public_bytes(base64.b64decode(args.public_key.read_text().strip(), validate=True))
feeds = {}
for platform in ['windows-amd64', 'darwin-arm64', 'darwin-amd64']:
    channel = 'stable' if platform == 'windows-amd64' else 'preview'
    name = 'desktop-update-' + platform + '-' + channel + '.json'
    file = stage / name
    if file.is_symlink() or not file.is_file() or file.stat().st_size > 1024 * 1024:
        parser.error('missing or invalid platform feed: ' + platform)
    data = file.read_bytes()
    envelope = json.loads(data)
    payload = base64.b64decode(envelope['payload'], validate=True)
    public_key.verify(base64.b64decode(envelope['signature'], validate=True), payload)
    body = json.loads(payload)
    if body['schema'] != 1 or body['version'] != version or body['commit'] != commit or set(body['platforms']) != {platform}:
        parser.error('signed feed identity/platform mismatch: ' + platform)
    archive = by_name['QianxunJuhe-' + version + '-' + platform + '.zip']
    signed = body['platforms'][platform]
    primary = 'https://video-b.qianxunjuhe.com/software/qianxun-juhe/versions/' + version + '/' + archive['filename']
    fallback = 'https://github.com/smkicat/qianxun-juhe/releases/download/' + version + '/' + archive['filename']
    if signed['url'] != primary or signed.get('mirrors') != [fallback] or signed['sha256'] != archive['sha256'] or signed['size'] != archive['size']:
        parser.error('signed archive metadata does not match verified release: ' + platform)
    feeds[platform] = {'filename': name, 'sha256': hashlib.sha256(data).hexdigest(),
                       'url': 'https://video-b.qianxunjuhe.com/software/qianxun-juhe/channels/' + channel + '/' + platform + '.json'}
catalog = json.loads((root / 'catalog.json').read_text())
if catalog.get('schema') != 1 or catalog.get('product') != 'qianxun-juhe' or any(item['version'] == version for item in catalog['releases']):
    parser.error('invalid catalog or already published version')
current = [tuple(map(int, item['version'][1:].split('.'))) for item in catalog['releases']]
if current and tuple(map(int, version[1:].split('.'))) <= max(current):
    parser.error('new publication must increase the catalog version')
notes = [line[2:].strip() for line in args.notes.read_text().splitlines() if line.startswith('- ')]
if not notes or len(notes) > 30:
    parser.error('provide the exact version changelog with 1-30 bullet entries')
installers = []
for platform in feeds:
    suffix = '-setup.exe' if platform == 'windows-amd64' else '.dmg'
    item = by_name['QianxunJuhe-' + version + '-' + platform + suffix]
    installers.append({**item, 'platform': platform, 'channel': 'stable' if platform == 'windows-amd64' else 'preview'})
entry = {'version': version, 'releasedAt': datetime.now(timezone.utc).isoformat().replace('+00:00', 'Z'),
         'commit': commit, 'notes': notes, 'artifacts': installers}
catalog['releases'].insert(0, entry)
incoming = sum(item['size'] for item in artifacts) + 1024 * 1024
subprocess.run([sys.executable, str(args.capacity_check), '--root', str(root), '--version', version,
                '--incoming-bytes', str(incoming)], check=True)
version_dir = root / 'versions' / version
if version_dir.exists() or version_dir.parent.is_symlink():
    parser.error('release versions are immutable')
if files.stat().st_dev != root.stat().st_dev:
    parser.error('staging and publication must share a filesystem for atomic activation')
for platform in feeds:
    channel = 'stable' if platform == 'windows-amd64' else 'preview'
    directory = root / 'channels' / channel
    if directory.is_symlink() or not directory.resolve().is_relative_to(root):
        parser.error('unsafe channel directory')
    if (directory / (platform + '.json')).is_symlink():
        parser.error('channel pointer cannot be a symbolic link')
result = {**receipt, 'feeds': feeds, 'macOSPreview': True}
if args.check_only:
    print(json.dumps({'result': 'verified', 'version': version, 'artifacts': len(artifacts), 'feeds': len(feeds)}))
    raise SystemExit(0)
# Files become visible first, feeds next, catalog last. Every mutable file uses
# a same-filesystem atomic replacement; previous signed feed bytes are retained.
files.rename(version_dir)
previous = stage / 'previous-pointers'
previous.mkdir()
for platform, item in feeds.items():
    channel = 'stable' if platform == 'windows-amd64' else 'preview'
    directory = root / 'channels' / channel
    directory.mkdir(parents=True, exist_ok=True)
    if directory.is_symlink() or not directory.resolve().is_relative_to(root):
        raise ValueError('Unsafe channel directory')
    target = directory / (platform + '.json')
    if target.exists():
        shutil.copyfile(target, previous / item['filename'])
    with tempfile.NamedTemporaryFile(dir=directory, delete=False) as output:
        output.write((stage / item['filename']).read_bytes())
        temporary = Path(output.name)
    temporary.chmod(0o644)
    temporary.replace(target)
shutil.copyfile(root / 'catalog.json', previous / 'catalog.json')
with tempfile.NamedTemporaryFile(dir=root, delete=False) as output:
    output.write((json.dumps(catalog, ensure_ascii=False, indent=2) + '\n').encode())
    temporary = Path(output.name)
temporary.chmod(0o644)
temporary.replace(root / 'catalog.json')
(stage / 'publication-receipt.json').write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps({'result': 'activated', 'version': version, 'artifacts': len(artifacts), 'feeds': len(feeds)}))
