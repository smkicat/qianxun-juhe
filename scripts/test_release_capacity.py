import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


class ReleaseCapacityTest(unittest.TestCase):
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
