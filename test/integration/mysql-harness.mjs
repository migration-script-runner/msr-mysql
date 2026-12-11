import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');
const composeFile = join(repositoryRoot, 'docker-compose.integration.yml');
const manualEnvFile = join(repositoryRoot, '.msr-mysql-integration.env');
const manualProjectName = 'msr-mysql-integration-manual';

function dockerEnvironment() {
  const environment = {};

  for (const name of ['PATH', 'HOME', 'DOCKER_CONFIG']) {
    if (process.env[name]) {
      environment[name] = process.env[name];
    }
  }

  return environment;
}

function run(command, args, { capture = false } = {}) {
  const result = spawnSync(command, args, {
    cwd: repositoryRoot,
    encoding: 'utf8',
    env: dockerEnvironment(),
    stdio: capture ? 'pipe' : 'inherit',
  });

  if (result.error) {
    throw new Error(`${command} could not run: ${result.error.message}`);
  }

  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(' ')} failed with exit code ${result.status}`);
  }

  return result.stdout?.trim() ?? '';
}

function verifyLocalDockerContext() {
  const context = run('docker', ['context', 'show'], { capture: true });
  const endpoint = run('docker', ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}', context], {
    capture: true,
  });

  if (!endpoint.startsWith('unix://')) {
    throw new Error(`Refusing non-local Docker endpoint: ${endpoint}`);
  }
}

function createCredentials(envFile) {
  const password = randomBytes(32).toString('hex');
  const rootPassword = randomBytes(32).toString('hex');
  const contents = [
    'MYSQL_DATABASE=msr_mysql_integration_test',
    'MYSQL_USER=msr_mysql_integration_test',
    `MYSQL_PASSWORD=${password}`,
    `MYSQL_ROOT_PASSWORD=${rootPassword}`,
    '',
  ].join('\n');

  writeFileSync(envFile, contents, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
  return { password };
}

function compose(projectName, envFile, args, { capture = false } = {}) {
  return run(
    'docker',
    ['compose', '--project-name', projectName, '--file', composeFile, '--env-file', envFile, ...args],
    { capture },
  );
}

function databasePort(projectName, envFile) {
  const endpoint = compose(projectName, envFile, ['port', 'mysql', '3306'], { capture: true });
  const match = /^127\.0\.0\.1:(\d+)$/.exec(endpoint);

  if (!match) {
    throw new Error(`Expected a loopback-only MySQL port mapping, received: ${endpoint}`);
  }

  return Number(match[1]);
}

function shellArgument(value) {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function recoveryCommand(projectName, envFile, temporaryDirectory) {
  return [
    'docker compose',
    `--project-name ${shellArgument(projectName)}`,
    `--file ${shellArgument(composeFile)}`,
    `--env-file ${shellArgument(envFile)}`,
    'down --volumes --remove-orphans',
    `&& rm -rf -- ${shellArgument(temporaryDirectory)}`,
  ].join(' ');
}

function runIntegrationTest(port, password) {
  const mochaPath = join(repositoryRoot, 'node_modules', 'mocha', 'bin', 'mocha.js');
  const coverageEnabled = process.env.MSR_MYSQL_INTEGRATION_COVERAGE === '1';
  const commandArgs = coverageEnabled
    ? [
      join(repositoryRoot, 'node_modules', 'nyc', 'bin', 'nyc.js'),
      '--no-clean',
      process.execPath,
      mochaPath,
      '--config',
      '.mocharc.integration.json',
    ]
    : [mochaPath, '--config', '.mocharc.integration.json'];
  const result = spawnSync(process.execPath, commandArgs, {
    cwd: repositoryRoot,
    encoding: 'utf8',
    env: {
      PATH: `${join(repositoryRoot, 'node_modules', '.bin')}${delimiter}${process.env.PATH ?? ''}`,
      TS_NODE_PROJECT: 'tsconfig.test.json',
      MSR_MYSQL_TEST_PORT: String(port),
      MSR_MYSQL_TEST_PASSWORD: password,
    },
    stdio: 'inherit',
  });

  if (result.error) {
    throw new Error(`Integration test process could not run: ${result.error.message}`);
  }

  if (result.status !== 0) {
    throw new Error(`Integration tests failed with exit code ${result.status}`);
  }
}

function startManualEnvironment() {
  if (existsSync(manualEnvFile)) {
    throw new Error('A manual integration environment already exists; run npm run integration:down first.');
  }

  verifyLocalDockerContext();
  let startAttempted = false;

  try {
    createCredentials(manualEnvFile);
    startAttempted = true;
    compose(manualProjectName, manualEnvFile, ['up', '--detach', '--wait', '--wait-timeout', '120']);
    const port = databasePort(manualProjectName, manualEnvFile);
    process.stdout.write(`Disposable MySQL 8.4 integration service is ready on 127.0.0.1:${port}.\n`);
  } catch (error) {
    if (startAttempted) {
      try {
        compose(manualProjectName, manualEnvFile, ['down', '--volumes', '--remove-orphans']);
        rmSync(manualEnvFile, { force: true });
      } catch {
        process.stderr.write('The service may need manual cleanup with npm run integration:down.\n');
      }
    }
    throw error;
  }
}

function stopManualEnvironment() {
  if (!existsSync(manualEnvFile)) {
    throw new Error('No manual integration environment found; run npm run integration:up first.');
  }

  verifyLocalDockerContext();
  compose(manualProjectName, manualEnvFile, ['down', '--volumes', '--remove-orphans']);
  rmSync(manualEnvFile, { force: true });
}

function runDisposableIntegrationTest() {
  verifyLocalDockerContext();
  const temporaryDirectory = mkdtempSync(join(tmpdir(), 'msr-mysql-it-'));
  const envFile = join(temporaryDirectory, '.env');
  const projectName = `msr-mysql-it-${randomBytes(6).toString('hex')}`;
  let credentials;
  let startAttempted = false;
  let teardownFailed = false;
  let failure;

  try {
    credentials = createCredentials(envFile);
    startAttempted = true;
    compose(projectName, envFile, ['up', '--detach', '--wait', '--wait-timeout', '120']);
    runIntegrationTest(databasePort(projectName, envFile), credentials.password);
  } catch (error) {
    failure = error;
  } finally {
    try {
      if (startAttempted) {
        compose(projectName, envFile, ['down', '--volumes', '--remove-orphans']);
      }
    } catch (error) {
      failure ??= error;
      teardownFailed = true;
      process.stderr.write(`MySQL integration teardown failed; Compose project ${projectName} may remain.\n`);
      process.stderr.write(`Credential directory kept at: ${temporaryDirectory}\n`);
      process.stderr.write(`Recover with: ${recoveryCommand(projectName, envFile, temporaryDirectory)}\n`);
    } finally {
      if (teardownFailed === false) {
        rmSync(temporaryDirectory, { recursive: true, force: true });
      }
    }
  }

  if (failure) {
    throw failure;
  }
}

const action = process.argv[2];

try {
  if (action === 'up') {
    startManualEnvironment();
  } else if (action === 'down') {
    stopManualEnvironment();
  } else if (action === 'test') {
    runDisposableIntegrationTest();
  } else {
    throw new Error('Use one of: up, down, test.');
  }
} catch (error) {
  process.stderr.write(`MySQL integration harness stopped safely: ${error.message}\n`);
  process.exitCode = 1;
}
