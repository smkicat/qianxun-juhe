import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { collectNpmNotices } from './collect-third-party-licenses.mjs';

test('collects a buffer polyfill and duplicate readonly notices, rejects invalid overrides', () => {
  const project = mkdtempSync(path.join(os.tmpdir(), 'qianxun-notices-'));
  const dependency = path.join(project, 'node_modules/buffer');
  const output = path.join(project, 'notices');
  try {
    mkdirSync(dependency, { recursive: true });
    writeFileSync(path.join(project, 'package.json'), JSON.stringify({ dependencies: { buffer: '1.0.0' } }));
    writeFileSync(path.join(dependency, 'package.json'), JSON.stringify({ name: 'buffer', version: '1.0.0', license: 'MIT' }));
    const first = collectNpmNotices(project, output);
    assert.deepEqual(first.missing, [{ name: 'buffer@1.0.0', license: 'MIT' }]);
    const invalid = { file: 'licenses/npm/not-present.txt', sha256: '0'.repeat(64), source: 'https://example.test/LICENSE', declaredLicense: 'Apache-2.0' };
    assert.throws(() => collectNpmNotices(project, output, { 'buffer@1.0.0': invalid }), /declaration changed/);
    writeFileSync(path.join(dependency, 'LICENSE'), 'Copyright fixture author\nPermission fixture\n');
    writeFileSync(path.join(dependency, 'NOTICE'), readFileSync(path.join(dependency, 'LICENSE')));
    chmodSync(path.join(dependency, 'LICENSE'), 0o444);
    const result = collectNpmNotices(project, output);
    assert.deepEqual(result.missing, []);
    assert.equal(result.packages[0].name, 'buffer');
    assert.equal(result.packages[0].notices.length, 2);
    assert.equal(result.packages[0].notices[0].sha256, result.packages[0].notices[1].sha256);
    assert.equal(readFileSync(path.join(output, result.packages[0].notices[0].file), 'utf8'), 'Copyright fixture author\nPermission fixture\n');
    assert.deepEqual(collectNpmNotices(project, output).missing, []);
  } finally {
    if (readFileSync(path.join(dependency, 'package.json'))) chmodSync(path.join(dependency, 'LICENSE'), 0o666);
    rmSync(project, { recursive: true, force: true });
  }
});
