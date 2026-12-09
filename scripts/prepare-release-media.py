#!/usr/bin/env python3
"""Install checksum-pinned public media components before a desktop build."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import tempfile
import urllib.parse
import urllib.request
import zipfile


def prepare(repo, kinds):
    manifest = json.loads((repo / 'release/media-runtime.json').read_text())
    cache = repo / '.local/downloads'
    cache.mkdir(parents=True, exist_ok=True)
    for kind in kinds:
        component = manifest['artifacts'][kind]
        filename = component['filename']
        if Path(filename).name != filename or not filename.endswith('.zip'):
            raise ValueError('Invalid component filename')
        archive = cache / filename
        valid = archive.is_file() and hashlib.file_digest(archive.open('rb'), 'sha256').hexdigest() == component['sha256']
        if not valid:
            errors = []
            for url in component['urls']:
                parsed = urllib.parse.urlsplit(url)
                if parsed.scheme != 'https' or parsed.username or parsed.password or parsed.fragment:
                    raise ValueError('Component downloads require plain HTTPS URLs')
                try:
                    with tempfile.TemporaryFile() as downloaded:
                        with urllib.request.urlopen(url, timeout=120) as response:
                            shutil.copyfileobj(response, downloaded)
                        downloaded.seek(0)
                        if hashlib.file_digest(downloaded, 'sha256').hexdigest() != component['sha256']:
                            raise ValueError('Media archive checksum mismatch')
                        downloaded.seek(0)
                        with archive.open('wb') as target:
                            shutil.copyfileobj(downloaded, target)
                    break
                except Exception as error:
                    errors.append(str(error))
            else:
                raise ValueError('No verified media download: ' + '; '.join(errors))
        if archive.stat().st_size != component['size']:
            raise ValueError('Media archive size mismatch')
        if kind == 'wasm':
            destination = repo / 'web/public/qianxun-media' / manifest['version']
            destination.mkdir(parents=True, exist_ok=True)
            with zipfile.ZipFile(archive) as package:
                for name, expected in component['files'].items():
                    if Path(name).name != name:
                        raise ValueError('Invalid media member name')
                    data = package.read(name)
                    if hashlib.sha256(data).hexdigest() != expected:
                        raise ValueError('Media member checksum mismatch: ' + name)
                    (destination / name).write_bytes(data)
        print(f'Verified {kind}: {archive}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--kind', choices=['wasm', 'windows-amd64'], action='append')
    args = parser.parse_args()
    prepare(Path(__file__).resolve().parents[1], args.kind or ['wasm'])
