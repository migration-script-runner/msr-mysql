import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { test } from 'node:test';
import { fileURLToPath, URL } from 'node:url';

const repositoryRoot = join(fileURLToPath(new URL('.', import.meta.url)), '../..');
const harnessPath = join(repositoryRoot, 'test/integration/mysql-harness.mjs');
const manualEnvPath = join(repositoryRoot, '.msr-mysql-integration.env');

function createFakeDocker(directory) {
  const executable = join(directory, 'docker');
  const contents = `#!/bin/sh
if [ "$1" = "context" ] && [ "$2" = "show" ]; then
  echo default
  exit 0
fi
if [ "$1" = "context" ] && [ "$2" = "inspect" ]; then
  echo unix:///var/run/docker.sock
  exit 0
fi
if [ "$1" = "compose" ]; then
  operation=
  for argument in "$@"; do
    case "$argument" in
      up|down) operation=$argument ;;
    esac
  done
  if [ "$operation" = "up" ]; then
    exit 17
  fi
  if [ "$operation" = "down" ] && [ -f "$(dirname "$0")/fail-down" ]; then
    exit 18
  fi
  exit 0
fi
exit 2
`;

  writeFileSync(executable, contents, { encoding: 'utf8', mode: 0o700 });
  chmodSync(executable, 0o700);
  return executable;
}

function runHarness(action, executable) {
  return spawnSync(process.execPath, [harnessPath, action], {
    cwd: repositoryRoot,
    encoding: 'utf8',
    env: {
      PATH: `${join(executable, '..')}${delimiter}${process.env.PATH ?? ''}`,
      HOME: process.env.HOME ?? tmpdir(),
    },
  });
}

test('manual cleanup retains credentials after failure and removes them after success', (context) => {
  assert.equal(existsSync(manualEnvPath), false, 'cleanup test requires no existing manual integration environment');
  const temporaryDirectory = mkdtempSync(join(tmpdir(), 'msr-mysql-cleanup-test-'));
  const dockerExecutable = createFakeDocker(temporaryDirectory);
  context.after(() => {
    rmSync(manualEnvPath, { force: true });
    rmSync(temporaryDirectory, { recursive: true, force: true });
  });

  const failedStartWithSuccessfulCleanup = runHarness('up', dockerExecutable);
  assert.equal(failedStartWithSuccessfulCleanup.status, 1);
  assert.equal(existsSync(manualEnvPath), false, 'successful startup cleanup removes generated credentials');

  writeFileSync(join(temporaryDirectory, 'fail-down'), '');
  const failedStartWithFailedCleanup = runHarness('up', dockerExecutable);
  assert.equal(failedStartWithFailedCleanup.status, 1);
  assert.match(failedStartWithFailedCleanup.stderr, /npm run integration:down/);
  assert.equal(existsSync(manualEnvPath), true, 'failed startup cleanup preserves credentials for recovery');

  const failedRecovery = runHarness('down', dockerExecutable);
  assert.equal(failedRecovery.status, 1);
  assert.equal(existsSync(manualEnvPath), true, 'failed manual cleanup keeps credentials for another retry');

  rmSync(join(temporaryDirectory, 'fail-down'));
  const successfulRecovery = runHarness('down', dockerExecutable);
  assert.equal(successfulRecovery.status, 0);
  assert.equal(existsSync(manualEnvPath), false, 'successful manual cleanup removes generated credentials');
});
