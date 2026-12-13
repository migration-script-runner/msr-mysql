import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import test from 'node:test';
import { URL } from 'node:url';

const packageJson = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

test('package metadata exposes the intended CommonJS package entry points', () => {
  assert.equal(packageJson.type, 'commonjs');
  assert.deepEqual(packageJson.bin, { 'msr-mysql': './dist/cli.js' });
  assert.equal(packageJson.exports['./package.json'], './package.json');
  assert.deepEqual(packageJson.files, ['dist', 'LICENSE', 'README.md', 'docs', 'SUPPORT-MATRIX.md', 'CHANGELOG.md']);
  assert.deepEqual(packageJson.publishConfig, { access: 'public', provenance: true });
});

test('npm pack includes build output and package documentation', () => {
  const npmTemp = mkdtempSync(join(tmpdir(), 'msr-mysql-package-smoke-'));

  try {
    const output = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts', '--cache', npmTemp], { encoding: 'utf8' });
    const [pack] = JSON.parse(output);
    const packedPaths = new Set(pack.files.map(({ path }) => path));

    assert.ok(packedPaths.has('package.json'));
    assert.ok(packedPaths.has('LICENSE'));
    assert.ok(packedPaths.has('README.md'));
    assert.ok(packedPaths.has('docs/README.md'));
    assert.ok(packedPaths.has('docs/getting-started.md'));
    assert.ok(packedPaths.has('docs/library.md'));
    assert.ok(packedPaths.has('docs/cli.md'));
    assert.ok(packedPaths.has('docs/api-reference.md'));
    assert.ok(packedPaths.has('docs/writing-migrations.md'));
    assert.ok(packedPaths.has('SUPPORT-MATRIX.md'));
    assert.ok(packedPaths.has('CHANGELOG.md'));
    assert.ok(packedPaths.has('dist/index.js'));
    assert.ok(packedPaths.has('dist/index.d.ts'));
    assert.ok(packedPaths.has('dist/cli.js'));
  } finally {
    rmSync(npmTemp, { recursive: true, force: true });
  }
});

test('compiled CLI exposes Core migration commands without connecting to MySQL', () => {
  const help = execFileSync(process.execPath, ['dist/cli.js', '--help'], { encoding: 'utf8' });

  assert.match(help, /Usage: msr-mysql/);
  assert.match(help, /migrate/);
  assert.match(help, /--host <host>/);
  assert.doesNotMatch(help, /--password/);
  assert.doesNotMatch(help, /backup|lock:status|lock:release|--backup-mode|--no-lock/);
});

test('compiled CLI version matches package.json', () => {
  const version = execFileSync(process.execPath, ['dist/cli.js', '--version'], { encoding: 'utf8' }).trim();

  assert.equal(version, packageJson.version);
});
