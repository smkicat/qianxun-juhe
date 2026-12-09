#!/usr/bin/env python3
"""Fetch a public preview's exact assets into a private, capacity-gated stage."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import tarfile
import urllib.request

parser = argparse.ArgumentParser()
parser.add_argument('--version', required=True)
parser.add_argument('--root', type=Path, required=True)
parser.add_argument('--staging', type=Path, required=True)
parser.add_argument('--capacity-check', type=Path, required=True)
args = parser.parse_args()
if not re.fullmatch(r'v\d+\.\d+\.\d+', args.version):
    parser.error('expected stable desktop version')
root = args.root.resolve(strict=True)
stage = args.staging.resolve()
if args.staging.exists() or stage.is_relative_to(root):
    parser.error('use a new private stage outside the public software root')
request = urllib.request.Request('https://api.github.com/repos/smkicat/qianxun-juhe/releases/tags/' + args.version,
                                headers={'User-Agent': 'qianxun-release-mirror', 'Accept': 'application/vnd.github+json'})
with urllib.request.urlopen(request, timeout=60) as response:
    release = json.load(response)
commit = release['target_commitish']
if release['draft'] or release['tag_name'] != args.version or not re.fullmatch(r'[a-f0-9]{40}', commit):
    parser.error('expected a public, immutable-commit desktop preview')
prefix = 'QianxunJuhe-' + args.version
expected = {prefix + '-' + platform + suffix for platform, suffixes in [
    ('windows-amd64', ['-setup.exe', '.zip']), ('darwin-arm64', ['.dmg', '.zip']), ('darwin-amd64', ['.dmg', '.zip'])] for suffix in suffixes}
expected.add(prefix + '-source.tar.gz')
checksums = {platform + '-SHA256SUMS.txt' for platform in ['windows-amd64', 'darwin-arm64', 'darwin-amd64']}
assets = {item['name']: item for item in release['assets'] if item['name'] in expected | checksums}
if set(assets) != expected | checksums or len(assets) != 10:
    parser.error('release does not contain all three installers, ZIPs, source and checksum lists')
incoming = sum(item['size'] for item in assets.values())
if any(not 0 < item['size'] <= 2**31 for item in assets.values()):
    parser.error('unexpected artifact size')
subprocess.run([sys.executable, str(args.capacity_check), '--root', str(root), '--version', args.version,
                '--incoming-bytes', str(incoming + 1024 * 1024)], check=True)
files = stage / 'files'
audit = stage / 'audit'
files.mkdir(parents=True)
audit.mkdir()
records = []
for name, item in sorted(assets.items()):
    url = 'https://github.com/smkicat/qianxun-juhe/releases/download/' + args.version + '/' + name
    if item['browser_download_url'] != url:
        raise ValueError('Artifact URL does not match the canonical release: ' + name)
    target = (files if name in expected else audit) / name
    digest = hashlib.sha256()
    size = 0
    with urllib.request.urlopen(url, timeout=120) as response, target.open('xb') as output:
        for chunk in iter(lambda: response.read(1024 * 1024), b''):
            size += len(chunk)
            if size > item['size']:
                raise ValueError('Artifact exceeds declared size: ' + name)
            digest.update(chunk)
            output.write(chunk)
    actual = digest.hexdigest()
    if size != item['size'] or (item.get('digest') and item['digest'] != 'sha256:' + actual):
        raise ValueError('Artifact size or GitHub digest mismatch: ' + name)
    if name in expected:
        records.append({'filename': name, 'size': size, 'sha256': actual,
                        'url': 'https://video-b.qianxunjuhe.com/software/qianxun-juhe/versions/' + args.version + '/' + name,
                        'githubUrl': url})
    print(json.dumps({'downloaded': name, 'size': size, 'sha256': actual}), flush=True)
by_name = {item['filename']: item for item in records}
covered = set()
for filename in checksums:
    for line in (audit / filename).read_text().splitlines():
        digest, name = line.split(maxsplit=1)
        name = name.lstrip('*')
        if name not in by_name or by_name[name]['sha256'] != digest:
            raise ValueError('Published checksum list does not match artifact: ' + name)
        covered.add(name)
if covered != expected - {prefix + '-source.tar.gz'}:
    raise ValueError('Published checksum lists do not cover all six binary artifacts')
with tarfile.open(files / (prefix + '-source.tar.gz'), 'r:gz') as source:
    if source.pax_headers.get('comment') != commit:
        raise ValueError('Source archive does not identify the release commit')
    if source.extractfile('VERSION').read().decode().strip() != args.version:
        raise ValueError('Source archive version mismatch')
receipt = {'schema': 1, 'version': args.version, 'commit': commit, 'releaseId': release['id'], 'artifacts': records}
(stage / 'download-receipt.json').write_text(json.dumps(receipt, indent=2) + '\n')
print(json.dumps({'result': 'verified', 'artifacts': len(records), 'commit': commit}))
