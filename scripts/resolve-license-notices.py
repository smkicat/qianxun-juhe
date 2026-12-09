#!/usr/bin/env python3
"""Resolve omitted npm notice files for review; never substitute a GPL source offer."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import re
import subprocess
import urllib.error
import urllib.parse
import urllib.request


def get_url(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'qianxun-license-audit'})
    with urllib.request.urlopen(request, timeout=30) as response:
        data = response.read(2 * 1024**2)
    if len(data) == 2 * 1024**2:
        raise ValueError('Notice exceeds the audit download limit')
    return data


def resolve_notice(item, output):
    identity = item['name']
    name, version = identity.rsplit('@', 1)
    registry = 'https://registry.npmjs.org/' + urllib.parse.quote(name, safe='') + '/' + urllib.parse.quote(version, safe='')
    result = {'package': identity, 'declaredLicense': item['license'], 'metadataURL': registry}
    try:
        metadata = json.loads(get_url(registry))
        repository = metadata.get('repository', {})
        directory = repository.get('directory', '') if isinstance(repository, dict) else ''
        repository = repository.get('url', '') if isinstance(repository, dict) else repository
        match = re.search(r'github\.com[/:]([a-zA-Z0-9_.-]+)/([a-zA-Z0-9_.-]+)', repository or '')
        if not match:
            return {**result, 'unresolved': 'No GitHub repository in the published package metadata'}
        repo = match[1] + '/' + match[2].removesuffix('.git')
        result['repository'] = 'https://github.com/' + repo
        commit = metadata.get('gitHead')
        if not commit or not re.fullmatch(r'[a-f0-9]{40}', commit):
            candidates = [name + '@' + version, name.rsplit('/', 1)[-1] + '@' + version, 'v' + version, version]
            refs = ['refs/tags/' + tag + suffix for tag in candidates for suffix in ['', '^{}']]
            completed = subprocess.run(['git', '-c', 'http.lowSpeedLimit=1000', '-c', 'http.lowSpeedTime=30', 'ls-remote', result['repository'] + '.git', *refs], capture_output=True, text=True, timeout=60, check=True)
            records = dict(row.split('\t')[::-1] for row in completed.stdout.splitlines() if row)
            commit = next((records[key] for tag in candidates for key in ['refs/tags/' + tag + '^{}', 'refs/tags/' + tag] if key in records), None)
        if not commit:
            return {**result, 'unresolved': 'No immutable package source ref found'}
        result['commit'] = commit
        candidates = ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'LICENCE', 'LICENSE-MIT', 'License', 'License.md', 'license', 'license.md', 'license.txt', 'COPYING']
        if directory:
            candidates += [directory.rstrip('/') + '/' + filename for filename in candidates.copy()]
        candidates += ['README.md', 'Readme.md', 'readme.md', 'readme.markdown', 'README.markdown']
        for candidate in candidates:
            url = 'https://raw.githubusercontent.com/' + repo + '/' + commit + '/' + candidate
            try:
                data = get_url(url)
            except urllib.error.HTTPError as error:
                if error.code == 404:
                    continue
                raise
            text = data.decode('utf-8-sig')
            if 'readme' in candidate.lower():
                headings = list(re.finditer(r'^(?:#{1,4}\s+(?:MIT\s+)?Licen[cs]e[^\n]*|Licen[cs]e\s*\n[-=]+)\s*$', text, re.M | re.I))
                if not headings:
                    continue
                text = text[headings[-1].start():]
                data = text.encode('utf-8')
            normalized = ' '.join(text.split())
            declared = str(item['license'])
            matches = ('MIT' in declared and 'Permission is hereby granted' in normalized) or ('Apache-2.0' in declared and 'Apache License' in normalized) or ('BSD-2-Clause' in declared and 'Redistribution and use' in normalized) or ('CC0-1.0' in declared and 'CC0' in normalized)
            if not matches:
                continue
            digest = hashlib.sha256(data).hexdigest()
            filename = 'notice-' + digest[:20] + '.txt'
            (output / filename).write_bytes(data)
            return {**result, 'source': url, 'file': filename, 'sha256': digest}
        return {**result, 'unresolved': 'No matching complete notice found at the immutable source ref'}
    except Exception as error:
        return {**result, 'unresolved': type(error).__name__ + ': ' + str(error)}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--inventory', type=Path, action='append', required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    missing = {}
    for inventory in args.inventory:
        for item in json.loads(inventory.read_text())['missing']:
            missing[item['name']] = item
    # The old core is deliberately excluded: its replacement is built from the
    # separately captured FFmpeg source closure, not covered by an MIT notice.
    missing.pop('@ffmpeg/core@0.12.10', None)
    cached = {}
    previous = args.output / 'provenance.json'
    if previous.exists():
        for record in json.loads(previous.read_text()):
            if 'file' in record and hashlib.sha256((args.output / record['file']).read_bytes()).hexdigest() == record['sha256']:
                cached[record['package']] = record
    with ThreadPoolExecutor(max_workers=4) as pool:
        records = list(pool.map(lambda item: cached.get(item['name']) or resolve_notice(item, args.output), missing.values()))
    (args.output / 'provenance.json').write_text(json.dumps(records, indent=2) + '\n')
    unresolved = [record for record in records if 'unresolved' in record]
    print(json.dumps({'resolved': len(records) - len(unresolved), 'unresolved': unresolved}))
    if unresolved:
        raise SystemExit(1)


if __name__ == '__main__':
    main()
