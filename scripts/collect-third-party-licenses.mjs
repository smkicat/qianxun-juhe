import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const noticePattern = /^(licen[cs]e|copying|notice|copyright|ofl)([._-]|$)/i;

function noticeFiles(directory, root = directory) {
  const result = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (['node_modules', '.git', '.cache', '__pycache__'].includes(entry.name)) continue;
    const filename = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) result.push(...noticeFiles(filename, root));
    if (entry.isFile() && noticePattern.test(entry.name) && statSync(filename).size < 2 * 1024 ** 2) {
      result.push({ filename, relative: path.relative(root, filename) });
    }
  }
  return result;
}

function copyNotices(files, identity, output) {
  const id = identity.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120);
  return files.map(({ filename, relative }) => {
    const bytes = readFileSync(filename);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const target = `${id}-${sha256.slice(0, 16)}.txt`;
    const destination = path.join(output, target);
    if (existsSync(destination)) {
      if (createHash('sha256').update(readFileSync(destination)).digest('hex') !== sha256) throw new Error('Conflicting notice contents');
    } else {
      copyFileSync(filename, destination);
    }
    return { sourceFile: relative.replaceAll('\\', '/'), file: target, sha256 };
  });
}

export function collectNpmNotices(project, output, overrides = {}) {
  mkdirSync(output, { recursive: true });
  const projectMeta = JSON.parse(readFileSync(path.join(project, 'package.json'), 'utf8'));
  const queue = [{ directory: project, dependencies: projectMeta.dependencies || {}, optional: projectMeta.optionalDependencies || {} }];
  const visited = new Set();
  const packages = [];
  const missing = [];
  while (queue.length) {
    const parent = queue.shift();
    const require = createRequire(path.join(parent.directory, 'package.json'));
    const searchPaths = require.resolve.paths('__qianxun_license_lookup__') || [];
    for (const name of Object.keys({ ...parent.dependencies, ...parent.optional })) {
      const candidate = searchPaths.map((directory) => path.join(directory, name, 'package.json')).find(existsSync);
      if (!candidate) {
        if (!(name in parent.optional)) throw new Error(`Installed dependency is missing: ${name}`);
        continue;
      }
      const directory = realpathSync(path.dirname(candidate));
      if (visited.has(directory)) continue;
      visited.add(directory);
      const metadata = JSON.parse(readFileSync(candidate, 'utf8'));
      const identity = `${metadata.name}@${metadata.version}`;
      const license = metadata.license || metadata.licenses || 'UNSPECIFIED';
      const override = overrides[identity];
      let files = noticeFiles(directory);
      if (!files.length && override) {
        if (JSON.stringify(license) !== JSON.stringify(override.declaredLicense)) throw new Error(`Notice override license declaration changed: ${identity}`);
        const filename = path.resolve(repoRoot, override.file);
        if (!filename.startsWith(path.join(repoRoot, 'licenses') + path.sep) || lstatSync(filename).isSymbolicLink()) throw new Error('Invalid notice override');
        if (createHash('sha256').update(readFileSync(filename)).digest('hex') !== override.sha256) throw new Error('Notice override checksum mismatch');
        files = [{ filename, relative: override.source }];
      }
      const notices = copyNotices(files, identity, output);
      packages.push({ name: metadata.name, version: metadata.version, license, notices });
      if (!notices.length) missing.push({ name: identity, license });
      queue.push({ directory, dependencies: metadata.dependencies || {}, optional: metadata.optionalDependencies || {} });
    }
  }
  packages.sort((a, b) => `${a.name}@${a.version}`.localeCompare(`${b.name}@${b.version}`));
  writeFileSync(path.join(output, 'npm-notices.json'), JSON.stringify({ packages, missing }, null, 2) + '\n');
  return { packages, missing };
}

export function collectGoNotices(backend, output, targets = ['./cmd/desktop', './cmd/beeftv']) {
  mkdirSync(output, { recursive: true });
  const result = spawnSync('go', ['list', '-deps', '-f', '{{if .Module}}{{.Module.Path}}\t{{.Module.Version}}\t{{.Module.Dir}}{{end}}', ...targets], { cwd: backend, encoding: 'utf8', maxBuffer: 16 * 1024 ** 2 });
  if (result.status !== 0) throw new Error(result.stderr || 'Go dependency inventory failed');
  const modules = new Map();
  const missing = [];
  for (const line of result.stdout.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const [name, version, directory] = line.split('\t');
    if (name === 'infinite-canvas/backend' || name === 'infinite-canvas/backend/cmd/desktoplab' || modules.has(name)) continue;
    const notices = copyNotices(noticeFiles(directory), `${name}@${version}`, output);
    modules.set(name, { name, version, notices });
    if (!notices.length) missing.push({ name, version });
  }
  const goroot = spawnSync('go', ['env', 'GOROOT'], { encoding: 'utf8' }).stdout.trim();
  const standardLibrary = copyNotices([{ filename: path.join(goroot, 'LICENSE'), relative: 'Go/LICENSE' }], 'Go-standard-library', output);
  const report = { modules: [...modules.values()].sort((a, b) => a.name.localeCompare(b.name)), standardLibrary, missing };
  writeFileSync(path.join(output, 'go-notices.json'), JSON.stringify(report, null, 2) + '\n');
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [kind, project, destination] = process.argv.slice(2);
  if (!['npm', 'go'].includes(kind) || !project || !destination) throw new Error('Usage: collect-third-party-licenses.mjs npm|go project output');
  const overridesPath = path.join(repoRoot, 'release/license-overrides.json');
  const overrides = existsSync(overridesPath) ? JSON.parse(readFileSync(overridesPath, 'utf8')) : {};
  const report = kind === 'npm' ? collectNpmNotices(path.resolve(project), path.resolve(destination), overrides) : collectGoNotices(path.resolve(project), path.resolve(destination));
  console.log(JSON.stringify({ kind, packages: (report.packages || report.modules).length, missing: report.missing }));
  if (report.missing.length) process.exitCode = 1;
}
