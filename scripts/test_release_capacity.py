import json
import base64
import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey


class ReleaseCapacityTest(unittest.TestCase):
    def make_release_stage(self, directory):
        base = Path(directory)
        root, stage = base / 'public', base / 'private'
        (root / 'versions').mkdir(parents=True)
        (stage / 'files').mkdir(parents=True)
        (root / 'catalog.json').write_text(json.dumps({'schema': 1, 'product': 'qianxun-juhe', 'releases': []}))
        (root / 'retention-policy.json').write_text(json.dumps({'maxBytes': 5 * 1024**3, 'maxVersions': 3}))
        version, commit = 'v0.2.1', 'a' * 40
        artifacts = []
        for platform, suffixes in [('windows-amd64', ['-setup.exe', '.zip']), ('darwin-arm64', ['.dmg', '.zip']), ('darwin-amd64', ['.dmg', '.zip']), ('source', ['.tar.gz'])]:
            for suffix in suffixes:
                name = 'QianxunJuhe-' + version + '-' + platform + suffix
                data = ('fixture payload for ' + name).encode()
                (stage / 'files' / name).write_bytes(data)
                artifacts.append({'filename': name, 'size': len(data), 'sha256': hashlib.sha256(data).hexdigest(),
                                  'url': 'https://video-b.qianxunjuhe.com/software/qianxun-juhe/versions/' + version + '/' + name,
                                  'githubUrl': 'https://github.com/smkicat/qianxun-juhe/releases/download/' + version + '/' + name})
        (stage / 'download-receipt.json').write_text(json.dumps({'schema': 1, 'version': version, 'commit': commit, 'artifacts': artifacts}))
        private = Ed25519PrivateKey.generate()
        public = private.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw)
        (base / 'public-key.txt').write_text(base64.b64encode(public).decode())
        for platform in ['windows-amd64', 'darwin-arm64', 'darwin-amd64']:
            item = next(item for item in artifacts if item['filename'].endswith('-' + platform + '.zip'))
            body = {'schema': 1, 'version': version, 'commit': commit, 'platforms': {platform: {
                'url': item['url'], 'mirrors': [item['githubUrl']], 'sha256': item['sha256'], 'size': item['size']}}}
            payload = json.dumps(body).encode()
            channel = 'stable' if platform == 'windows-amd64' else 'preview'
            (stage / ('desktop-update-' + platform + '-' + channel + '.json')).write_text(json.dumps({
                'payload': base64.b64encode(payload).decode(), 'signature': base64.b64encode(private.sign(payload)).decode()}))
        (base / 'notes.txt').write_text('- Independently built media runtime\n')
        command = [sys.executable, str(Path(__file__).with_name('activate-desktop-mirror.py')), '--root', str(root),
                   '--staging', str(stage), '--capacity-check', str(Path(__file__).with_name('check-mirror-capacity.py')),
                   '--public-key', str(base / 'public-key.txt'), '--notes', str(base / 'notes.txt')]
        return root, stage, private, command

    def test_feed_tampering_and_platform_replay_do_not_activate_files(self):
        for mutation in ['signature', 'platform', 'archive']:
            with self.subTest(mutation=mutation), tempfile.TemporaryDirectory() as directory:
                root, stage, private, command = self.make_release_stage(directory)
                feed = stage / 'desktop-update-windows-amd64-stable.json'
                envelope = json.loads(feed.read_text())
                if mutation == 'signature':
                    envelope['signature'] = base64.b64encode(bytes(64)).decode()
                elif mutation == 'platform':
                    payload = json.loads(base64.b64decode(envelope['payload']))
                    payload['platforms']['darwin-arm64'] = payload['platforms'].pop('windows-amd64')
                    data = json.dumps(payload).encode()
                    envelope = {'payload': base64.b64encode(data).decode(), 'signature': base64.b64encode(private.sign(data)).decode()}
                else:
                    (stage / 'files/QianxunJuhe-v0.2.1-windows-amd64.zip').write_bytes(b'corrupt archive')
                feed.write_text(json.dumps(envelope))
                result = subprocess.run(command, capture_output=True, text=True)
                self.assertNotEqual(result.returncode, 0)
                self.assertFalse((root / 'versions/v0.2.1').exists())
                self.assertFalse((root / 'channels').exists())
                self.assertEqual(json.loads((root / 'catalog.json').read_text())['releases'], [])

    def test_verified_stage_activates_all_platforms_and_keeps_previous_catalog(self):
        with tempfile.TemporaryDirectory() as directory:
            root, stage, _, command = self.make_release_stage(directory)
            checked = subprocess.run([*command, '--check-only'], capture_output=True, text=True)
            self.assertEqual(checked.returncode, 0, checked.stderr)
            self.assertFalse((root / 'versions/v0.2.1').exists())
            result = subprocess.run(command, capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(len(list((root / 'versions/v0.2.1').iterdir())), 7)
            entry = json.loads((root / 'catalog.json').read_text())['releases'][0]
            self.assertEqual(entry['version'], 'v0.2.1')
            self.assertEqual(len(entry['artifacts']), 3)
            self.assertEqual(entry['notes'], ['Independently built media runtime'])
            self.assertTrue((root / 'channels/stable/windows-amd64.json').is_file())
            self.assertTrue((root / 'channels/preview/darwin-arm64.json').is_file())
            self.assertTrue((root / 'channels/preview/darwin-amd64.json').is_file())
            self.assertEqual(json.loads((stage / 'previous-pointers/catalog.json').read_text())['releases'], [])
            before = (root / 'catalog.json').read_bytes()
            self.assertNotEqual(subprocess.run(command, capture_output=True).returncode, 0)
            self.assertEqual((root / 'catalog.json').read_bytes(), before)

    def test_limits_and_immutable_versions_never_delete_existing_files(self):
        script = Path(__file__).with_name('check-mirror-capacity.py')
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            versions = root / 'versions'
            versions.mkdir()
            (root / 'retention-policy.json').write_text(json.dumps({'maxBytes': 5 * 1024**3, 'maxVersions': 3}))
            original = versions / 'v0.1.0'
            original.mkdir()
            media = original / 'preserved.zip'
            media.write_bytes(b'preserved release contents')
            result = subprocess.run([sys.executable, str(script), '--root', str(root)], capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            for version, size, message in [('v0.1.0', 1, 'immutable'), ('v0.2.0', 5 * 1024**3, 'capacity')]:
                result = subprocess.run([sys.executable, str(script), '--root', str(root), '--version', version,
                                         '--incoming-bytes', str(size)], capture_output=True, text=True)
                self.assertEqual(result.returncode, 2)
                self.assertIn(message, result.stderr)
            for name in ['v0.2.0', 'v0.3.0']:
                (versions / name).mkdir()
            result = subprocess.run([sys.executable, str(script), '--root', str(root), '--version', 'v0.4.0',
                                     '--incoming-bytes', '1'], capture_output=True, text=True)
            self.assertEqual(result.returncode, 2)
            self.assertIn('retention limit', result.stderr)
            self.assertEqual(media.read_bytes(), b'preserved release contents')
            self.assertEqual(sorted(item.name for item in versions.iterdir()), ['v0.1.0', 'v0.2.0', 'v0.3.0'])


if __name__ == '__main__':
    unittest.main()
