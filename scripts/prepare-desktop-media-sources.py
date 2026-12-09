#!/usr/bin/env python3
"""Capture immutable source inputs before rebuilding the desktop media tools."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import subprocess


def git_output(*args, cwd=None):
    return subprocess.check_output(['git', '-c', 'core.autocrlf=false', *args], cwd=cwd, text=True).strip()


def resolve_source(repository, ref):
    if re.fullmatch(r'[a-f0-9]{40}', ref):
        return ref
    refs = git_output('ls-remote', repository, 'refs/heads/' + ref, 'refs/tags/' + ref, 'refs/tags/' + ref + '^{}')
    parsed = dict(line.split('\t')[::-1] for line in refs.splitlines() if line)
    for candidate in ['refs/tags/' + ref + '^{}', 'refs/tags/' + ref, 'refs/heads/' + ref]:
        if candidate in parsed:
            return parsed[candidate]
    raise ValueError('Source ref not found: ' + repository + ' ' + ref)


def capture_source(item, destination):
    path = destination / item['name']
    if not path.exists():
        path.mkdir(parents=True)
        git_output('init', '--initial-branch=main', str(path))
        git_output('remote', 'add', 'origin', item['repository'], cwd=path)
    if git_output('remote', 'get-url', 'origin', cwd=path) != item['repository']:
        raise ValueError('Existing source has a different origin: ' + str(path))
    try:
        head = git_output('rev-parse', 'HEAD', cwd=path)
    except subprocess.CalledProcessError:
        head = ''
    if head and head != item['commit']:
        raise ValueError('Refusing to replace a different source checkout: ' + str(path))
    if not head:
        git_output('fetch', '--depth=1', 'origin', item['commit'], cwd=path)
        git_output('checkout', '--detach', 'FETCH_HEAD', cwd=path)
    assert git_output('rev-parse', 'HEAD', cwd=path) == item['commit']
    if (path / '.gitmodules').exists():
        urls = git_output('config', '--file', '.gitmodules', '--get-regexp', r'submodule\..*\.url', cwd=path)
        for row in urls.splitlines():
            url = row.split(maxsplit=1)[1]
            if not url.startswith('https://github.com/'):
                raise ValueError('Review submodule origin before fetching: ' + url)
        git_output('submodule', 'update', '--init', '--recursive', '--depth=1', cwd=path)
    status = git_output('submodule', 'status', '--recursive', cwd=path)
    if git_output('status', '--porcelain', '--untracked-files=normal', cwd=path):
        raise ValueError('Source checkout has local changes: ' + str(path))
    if any(row.startswith(('+', '-','U')) for row in status.splitlines()):
        raise ValueError('Submodule checkout does not match its gitlink: ' + str(path))
    item['submodules'] = status.splitlines() if status else []
    print(item['name'] + '=' + item['commit'], flush=True)
    return item


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--root', type=Path, required=True)
    parser.add_argument('--lock', type=Path)
    args = parser.parse_args()
    root = args.root.resolve()
    root.mkdir(parents=True, exist_ok=True)
    destination = root / 'sources'
    destination.mkdir(exist_ok=True)
    lockfile = root / 'source-lock.json'
    committed_lock = Path(__file__).resolve().parents[1] / 'release/media-sources.lock.json'
    selected_lock = args.lock or (committed_lock if committed_lock.exists() else lockfile)
    base_lock = {}
    if selected_lock.exists():
        base_lock = json.loads(selected_lock.read_text())
        items = base_lock['sources']
    else:
        wrapper = {'name': 'ffmpeg-wasm', 'repository': 'https://github.com/ffmpegwasm/ffmpeg.wasm.git', 'ref': 'v12.15', 'commit': '71aa99d37c02a7b4c435275ca9ef50e612f6efa1'}
        capture_source(wrapper, destination)
        dockerfile = (destination / 'ffmpeg-wasm/Dockerfile').read_text()
        variables = dict(re.findall(r'^ENV (\w+)=([^\s]+)$', dockerfile, re.M))
        items = [wrapper]
        for repository, variable in re.findall(r'^ADD (https://[^\s]+\.git)#\$(\w+) /src$', dockerfile, re.M):
            ref = variables[variable]
            items.append({'name': repository.rsplit('/', 1)[1][:-4].lower(), 'repository': repository, 'ref': ref, 'commit': resolve_source(repository, ref)})
        zimg_repository = 'https://github.com/sekrit-twc/zimg.git'
        items.append({'name': 'zimg', 'repository': zimg_repository, 'ref': variables['ZIMG_BRANCH'], 'commit': resolve_source(zimg_repository, variables['ZIMG_BRANCH'])})
        native = [
            ('native-ffmpeg', 'https://github.com/FFmpeg/FFmpeg.git', 'n8.0.1'),
            ('native-x264', 'https://code.videolan.org/videolan/x264.git', '0480cb05fa188d37ae87e8f4fd8f1aea3711f7ee'),
            ('native-x265', 'https://github.com/videolan/x265.git', '419182243fb2e2dfbe91dfc45a51778cf704f849'),
            ('emscripten', 'https://github.com/emscripten-core/emscripten.git', '3.1.40'),
        ]
        for name, repository, ref in native:
            items.append({'name': name, 'repository': repository, 'ref': ref, 'commit': resolve_source(repository, ref)})
        (root / 'source-lock.pending.json').write_text(json.dumps({'schema': 1, 'sources': items}, indent=2) + '\n')
    with ThreadPoolExecutor(max_workers=4) as pool:
        items = list(pool.map(lambda item: capture_source(item, destination), items))
    assert next(item for item in items if item['name'] == 'native-ffmpeg')['commit'].startswith('894da5ca7d')
    lockfile.write_text(json.dumps({**base_lock, 'schema': 1, 'sources': items}, indent=2) + '\n')
    print('Captured source lock: ' + str(lockfile), flush=True)


if __name__ == '__main__':
    main()
