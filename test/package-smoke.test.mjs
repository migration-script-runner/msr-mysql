import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { URL } from 'node:url';

const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

test('package metadata exposes the intended CommonJS package entry points', () => {
  assert.equal(packageJson.type, 'commonjs');
  assert.equal(packageJson.exports['./package.json'], './package.json');
  assert.deepEqual(packageJson.files, ['dist', 'LICENSE', 'README.md']);
  assert.deepEqual(packageJson.publishConfig, { access: 'public', provenance: true });
});

test('npm pack includes build output and package documentation', () => {
  const npmTemp = mkdtempSync(join(tmpdir(), 'msr-mysql-package-smoke-'));

  try {
    const output = execFileSync('npm', ['pack', '--dry-run', '--json', '--cache', npmTemp], { encoding: 'utf8' });
    const [pack] = JSON.parse(output);
    const packedPaths = new Set(pack.files.map(({ path }) => path));

    assert.ok(packedPaths.has('package.json'));
    assert.ok(packedPaths.has('LICENSE'));
    assert.ok(packedPaths.has('README.md'));
    assert.ok(packedPaths.has('dist/index.js'));
    assert.ok(packedPaths.has('dist/index.d.ts'));
  } finally {
    rmSync(npmTemp, { recursive: true, force: true });
  }
});
