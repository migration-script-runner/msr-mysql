import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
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
      up|down|port) operation=$argument ;;
    esac
  done
  if [ "$operation" = "up" ] && [ -f "$(dirname "$0")/fail-up" ]; then
    exit 17
  fi
  if [ "$operation" = "down" ] && [ -f "$(dirname "$0")/fail-down" ]; then
    exit 18
  fi
  if [ "$operation" = "port" ]; then
    echo 127.0.0.1:3307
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
  writeFileSync(join(temporaryDirectory, 'fail-up'), '');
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

test('automated teardown preserves recovery details and credentials for retry', (context) => {
  const temporaryDirectory = mkdtempSync(join(tmpdir(), 'msr-mysql-auto-cleanup-test-'));
  const dockerExecutable = createFakeDocker(temporaryDirectory);
  const failDownPath = join(temporaryDirectory, 'fail-down');
  writeFileSync(failDownPath, '');
  context.after(() => {
    rmSync(temporaryDirectory, { recursive: true, force: true });
  });

  const failedTest = runHarness('test', dockerExecutable);
  assert.equal(failedTest.status, 1, 'the fake database connection and teardown should fail');
  const projectMatch = /Compose project (msr-mysql-it-[a-f0-9]+) may remain\./.exec(failedTest.stderr);
  const directoryMatch = /Credential directory kept at: (.+)/.exec(failedTest.stderr);
  const recoveryMatch = /Recover with: (.+)/.exec(failedTest.stderr);
  assert.ok(projectMatch, 'failure output should identify the Compose project');
  assert.ok(directoryMatch, 'failure output should identify the preserved credential directory');
  assert.ok(recoveryMatch, 'failure output should include a recovery command');

  const credentialDirectory = directoryMatch[1];
  const envFile = join(credentialDirectory, '.env');
  assert.equal(existsSync(credentialDirectory), true, 'failed automated teardown must retain its temporary directory');
  assert.equal(existsSync(envFile), true, 'failed automated teardown must retain its Compose env file');
  assert.match(recoveryMatch[1], new RegExp(`--project-name '${projectMatch[1]}'`));
  assert.ok(recoveryMatch[1].includes(`--env-file '${envFile}'`));

  rmSync(failDownPath);
  const recovery = spawnSync('/bin/sh', ['-c', recoveryMatch[1]], {
    cwd: repositoryRoot,
    encoding: 'utf8',
    env: {
      PATH: `${dirname(dockerExecutable)}${delimiter}${process.env.PATH ?? ''}`,
      HOME: process.env.HOME ?? tmpdir(),
    },
  });
  assert.equal(recovery.status, 0, `printed recovery command should succeed: ${recovery.stderr}`);
  assert.equal(existsSync(credentialDirectory), false, 'successful retry should remove the retained directory');
});
