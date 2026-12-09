#!/usr/bin/env python3
"""Fail closed before uploading a new desktop release; never delete media or releases."""
import argparse
import json
from pathlib import Path
import re
import shutil

parser = argparse.ArgumentParser()
parser.add_argument('--root', type=Path, default=Path('/www/qianxun-software'))
parser.add_argument('--version')
parser.add_argument('--incoming-bytes', type=int, default=0)
args = parser.parse_args()
if args.incoming_bytes < 0:
    parser.error('incoming-bytes cannot be negative')
if args.version is not None and not re.fullmatch(r'v\d+\.\d+\.\d+', args.version):
    parser.error('version must be vX.Y.Z')
if args.incoming_bytes and args.version is None:
    parser.error('an upload requires its version')
if args.root.is_symlink():
    parser.error('release root cannot be a symbolic link')
root = args.root.resolve(strict=True)
policy = json.loads((root / 'retention-policy.json').read_text())
max_bytes, max_versions = policy['maxBytes'], policy['maxVersions']
if not isinstance(max_bytes, int) or not 0 < max_bytes <= 5 * 1024**3:
    parser.error('release capacity must be positive and at most 5 GiB')
if not isinstance(max_versions, int) or not 0 < max_versions <= 3:
    parser.error('release retention must be between one and three versions')
current_bytes = 0
for path in root.rglob('*'):
    if path.is_symlink() or not path.resolve().is_relative_to(root):
        parser.error('refusing a release tree containing links or external paths')
    if path.is_file():
        current_bytes += path.stat().st_size
versions = []
for path in (root / 'versions').iterdir():
    if not path.is_dir() or not re.fullmatch(r'v\d+\.\d+\.\d+', path.name):
        parser.error('unknown release entry; inspect it before publishing')
    versions.append(path.name)
if args.version in versions and args.incoming_bytes:
    parser.error('published versions are immutable; do not overwrite them')
if len(versions) + int(bool(args.incoming_bytes)) > max_versions:
    parser.error('retention limit reached; preserve the current and rollback versions when retiring older releases')
if current_bytes + args.incoming_bytes > max_bytes:
    parser.error('software release capacity would be exceeded')
# Keep a free-space reserve on the video disk; this never changes its media policy.
free = shutil.disk_usage(root).free
if args.incoming_bytes and free - args.incoming_bytes < 10 * 1024**3:
    parser.error('upload would leave less than 10 GiB free on the video disk')
print(json.dumps({'currentBytes': current_bytes, 'incomingBytes': args.incoming_bytes,
                  'maxBytes': max_bytes, 'versions': sorted(versions),
                  'maxVersions': max_versions, 'diskFreeBytes': free, 'result': 'passed'}))
