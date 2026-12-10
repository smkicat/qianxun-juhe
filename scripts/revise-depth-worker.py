"""Create an immutable CUDA worker revision from the signed dependency archive."""
import base64
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import zipfile

root = Path(sys.argv[1])
root.mkdir(parents=True, exist_ok=False)
old = json.loads(base64.b64decode(json.loads(Path('release/depth-runtime-manifest.v2.json').read_bytes())['payload']))
artifact = old['runtimes']['windows-amd64/cuda']
archive = root / 'base.zip'
whole = hashlib.sha256()
with archive.open('wb') as output:
    for index, part in enumerate(artifact['parts']):
        url = part['urls'][0]
        if not url.startswith('https://github.com/smkicat/qianxun-juhe/releases/download/depth-runtime-v1/'):
            raise ValueError('unexpected dependency source')
        file = root / f'base-{index}.part'
        subprocess.run(['curl', '-fL', '--retry', '3', url, '-o', str(file)], check=True)
        if file.stat().st_size != part['size'] or hashlib.file_digest(file.open('rb'), 'sha256').hexdigest() != part['sha256']:
            raise ValueError('dependency part mismatch')
        with file.open('rb') as source:
            for chunk in iter(lambda: source.read(1024 * 1024), b''):
                output.write(chunk)
                whole.update(chunk)
        file.unlink()
if archive.stat().st_size != artifact['size'] or whole.hexdigest() != artifact['sha256']:
    raise ValueError('dependency archive mismatch')
worker = Path('tools/depth-capture')
sources = {f'worker/{p.relative_to(worker).as_posix()}': p for p in (worker / 'depth_capture').glob('*.py')}
name = 'QianxunDepth-v1.1-windows-amd64-cuda.zip'
revised = root / name
replaced = set()
with zipfile.ZipFile(archive) as original, zipfile.ZipFile(revised, 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as target:
    for info in original.infolist():
        if info.filename in sources:
            target.writestr(info, sources[info.filename].read_bytes())
            replaced.add(info.filename)
        else:
            with original.open(info) as source, target.open(info, 'w', force_zip64=True) as output:
                shutil.copyfileobj(source, output, 1024 * 1024)
    if replaced != set(sources):
        raise ValueError('worker inventory changed; review the archive layout')
with zipfile.ZipFile(revised) as result:
    entries = result.infolist()
    expanded = sum(x.file_size for x in entries)
    if len(entries) > 50000 or expanded > 12 << 30:
        raise ValueError('revised runtime exceeds installer limits')
base = 'https://github.com/smkicat/qianxun-juhe/releases/download/depth-runtime-v1.1/'
parts = []
with revised.open('rb') as source:
    index = 0
    while block := source.read(1536 * 1024 * 1024):
        index += 1
        part_name = f'{name}.part-{index:03d}'
        (root / part_name).write_bytes(block)
        parts.append({'urls': [base + part_name], 'size': len(block), 'sha256': hashlib.sha256(block).hexdigest()})
old['runtimes']['windows-amd64/cuda'] = {'urls': [], 'parts': parts, 'size': revised.stat().st_size,
    'sha256': hashlib.file_digest(revised.open('rb'), 'sha256').hexdigest(), 'files': len(entries), 'expandedSize': expanded}
(root / 'depth-runtime-payload.json').write_text(json.dumps(old, separators=(',', ':')))
provenance = {'sourceCommit': os.environ.get('GITHUB_SHA'), 'baseArchiveSHA256': artifact['sha256'],
    'dependencyFilesUnchanged': True, 'workerFiles': {name: hashlib.sha256(p.read_bytes()).hexdigest() for name, p in sources.items()}}
(root / 'runtime-source-provenance.json').write_text(json.dumps(provenance, indent=2))
print(json.dumps({'result': 'revised', 'parts': len(parts), 'bytes': revised.stat().st_size, 'expanded': expanded}))
