import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import mysql from 'mysql2/promise';
import { SilentLogger, SilentRenderStrategy } from '@migration-script-runner/core';
import { MySqlConfig, MySqlRunner } from '../../dist/index.js';

const databaseName = 'msr_mysql_integration_test';
let connection;
let testPort;
let testPassword;

before(async () => {
  for (const name of [
    'MYSQL_HOST',
    'MYSQL_URL',
    'MYSQL_PASSWORD',
    'MYSQL_ROOT_PASSWORD',
    'MYSQL_DATABASE',
    'MYSQL_USER',
    'DATABASE_URL',
  ]) {
    assert.equal(process.env[name], undefined, `ambient ${name} must not be used by the test process`);
  }

  const port = Number(process.env.MSR_MYSQL_TEST_PORT);
  const password = process.env.MSR_MYSQL_TEST_PASSWORD;
  assert.ok(Number.isInteger(port) && port > 0 && port < 65536, 'the harness must supply its loopback port');
  assert.match(password ?? '', /^[a-f0-9]{64}$/, 'the harness must supply a fresh test-only password');
  testPort = port;
  testPassword = password;

  connection = await mysql.createConnection({
    host: '127.0.0.1',
    port,
    user: databaseName,
    password,
    database: databaseName,
    connectTimeout: 5000,
    multipleStatements: false,
    // Safe only for this loopback-only service and one-use random test password.
    allowPublicKeyRetrieval: true,
  });

  const [versionRows] = await connection.query('SELECT VERSION() AS version');
  assert.match(String(versionRows[0].version), /^8\.4\.13(?:-|$)/, 'the harness must connect to MySQL 8.4.13');
  process.stdout.write(`Connected to MySQL ${versionRows[0].version} on the disposable loopback service.\n`);

});

beforeEach(async () => {
  const schema = readFileSync(new URL('./fixtures/schema.sql', import.meta.url), 'utf8');
  const seed = readFileSync(new URL('./fixtures/seed.sql', import.meta.url), 'utf8');
  await connection.query(schema);
  await connection.query(seed);
});

afterEach(async () => {
  if (!connection) {
    return;
  }

  await connection.query('DROP TABLE IF EXISTS integration_probe');
  const [remainingTables] = await connection.query(
    'SELECT COUNT(*) AS table_count FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?',
    ['integration_probe'],
  );
  assert.equal(Number(remainingTables[0].table_count), 0, 'fixture table cleanup must complete');
});

after(async () => {
  if (connection) {
    await connection.end();
  }
});

test('uses the disposable MySQL database and applies its integration fixture', async () => {
  const [databaseRows] = await connection.query('SELECT DATABASE() AS database_name');
  assert.equal(databaseRows[0].database_name, databaseName);

  const [migrationRows] = await connection.query(
    'SELECT migration_name FROM integration_probe ORDER BY migration_name',
  );
  assert.deepEqual(migrationRows.map((row) => row.migration_name), [
    '001-create-integration-probe',
    '002-seed-integration-probe',
  ]);
});

test('runs a Core migration, records history, lists it, and validates it', async () => {
  const migrationFolder = mkdtempSync(join(tmpdir(), 'msr-mysql-migration-'));
  const suffix = randomBytes(4).toString('hex');
  const probeTable = `runner_probe_${suffix}`;
  const historyTable = `schema_version_${suffix}`;
  const migrationPath = join(migrationFolder, 'V202612110001_create_runner_probe.js');
  const source = `Object.defineProperty(exports, '__esModule', { value: true });
  exports.default = class CreateRunnerProbe {
    async up(db) {
      await db.query('CREATE TABLE ${probeTable} (id INT PRIMARY KEY, value VARCHAR(32)) ENGINE=InnoDB');
      await db.query('INSERT INTO ${probeTable} (id, value) VALUES (?, ?)', [1, 'applied']);
      return 'runner migration applied';
    }
  };`;
  writeFileSync(migrationPath, source);
  const config = createConfig(migrationFolder, historyTable, testPort, testPassword);
  const runner = await MySqlRunner.getInstance({
    config,
    logger: new SilentLogger(),
    renderStrategy: new SilentRenderStrategy(),
  });

  try {
    assert.equal(await runner.getHandler().db.checkConnection(), true);

    const result = await runner.migrate();
    if (!result.success) {
      const [schemaColumns] = await connection.query(
        'SELECT column_name, data_type, column_key FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ?',
        [historyTable],
      );
      assert.fail(`${result.errors?.map((error) => String(error)).join('\n')}\n${JSON.stringify(schemaColumns)}`);
    }
    assert.equal(result.executed.length, 1);
    assert.equal(result.executed[0].name, 'V202612110001_create_runner_probe.js');

    const [dataRows] = await connection.query(`SELECT value FROM ${probeTable} WHERE id = 1`);
    assert.equal(dataRows[0].value, 'applied');

    const [historyRows] = await connection.query(
      `SELECT timestamp, name, username, started_at, finished_at, result, checksum FROM ${historyTable}`,
    );
    assert.equal(historyRows.length, 1);
    assert.equal(Number(historyRows[0].timestamp), 202612110001);
    assert.equal(historyRows[0].name, 'V202612110001_create_runner_probe.js');
    assert.equal(typeof historyRows[0].username, 'string');
    assert.notEqual(historyRows[0].username, '');
    assert.ok(Number(historyRows[0].started_at) > 0);
    assert.ok(Number(historyRows[0].finished_at) >= Number(historyRows[0].started_at));
    assert.equal(historyRows[0].result, 'runner migration applied');
    assert.match(historyRows[0].checksum, /^[a-f0-9]{64}$/);
    const [historyColumns] = await connection.query(
      'SELECT COLUMN_NAME AS column_name, DATA_TYPE AS data_type, COLUMN_KEY AS column_key FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? ORDER BY ordinal_position',
      [historyTable],
    );
    assert.deepEqual(historyColumns.map((column) => column.column_name), [
      'timestamp',
      'name',
      'username',
      'started_at',
      'finished_at',
      'result',
      'checksum',
    ]);
    assert.equal(historyColumns[0].data_type, 'bigint');
    assert.equal(historyColumns[0].column_key, 'PRI');

    const firstRunHistory = normalizeHistoryRows(historyRows);
    const repeatedResult = await runner.migrate();
    assert.equal(repeatedResult.success, true);
    assert.deepEqual(repeatedResult.executed, []);

    const [repeatedDataRows] = await connection.query(
      `SELECT id, value FROM ${probeTable} ORDER BY id`,
    );
    assert.deepEqual(repeatedDataRows.map(({ id, value }) => ({ id, value })), [
      { id: 1, value: 'applied' },
    ]);
    const [repeatedHistoryRows] = await connection.query(
      `SELECT timestamp, name, username, started_at, finished_at, result, checksum FROM ${historyTable}`,
    );
    assert.deepEqual(normalizeHistoryRows(repeatedHistoryRows), firstRunHistory);

    const validation = await runner.validate();
    assert.deepEqual(validation.pending, []);
    assert.deepEqual(validation.migrated, []);
    await runner.list();
  } finally {
    await runner.close();
    await connection.query(`DROP TABLE IF EXISTS ${probeTable}`);
    await connection.query(`DROP TABLE IF EXISTS ${historyTable}`);
    rmSync(migrationFolder, { recursive: true, force: true });
  }
});

test('rolls back failed migration DML and does not write its history row', async () => {
  const migrationFolder = mkdtempSync(join(tmpdir(), 'msr-mysql-failure-'));
  const suffix = randomBytes(4).toString('hex');
  const probeTable = `runner_failure_${suffix}`;
  const historyTable = `schema_version_${suffix}`;
  const migrationPath = join(migrationFolder, 'V202612110002_fail_after_insert.js');
  const source = `Object.defineProperty(exports, '__esModule', { value: true });
  exports.default = class FailAfterInsert {
    async up(db) {
      await db.query('INSERT INTO ${probeTable} (id, value) VALUES (?, ?)', [1, 'must rollback']);
      throw new Error('intentional migration failure');
    }
  };`;
  writeFileSync(migrationPath, source);
  await connection.query(`CREATE TABLE ${probeTable} (id INT PRIMARY KEY, value VARCHAR(32)) ENGINE=InnoDB`);
  const runner = await MySqlRunner.getInstance({
    config: createConfig(migrationFolder, historyTable, testPort, testPassword),
    logger: new SilentLogger(),
    renderStrategy: new SilentRenderStrategy(),
  });

  try {
    let result;
    let migrationError;
    try {
      result = await runner.migrate();
    } catch (error) {
      migrationError = error;
    }
    assert.ok(migrationError || result?.success === false, 'the migration failure must be surfaced');
    if (migrationError) {
      assert.match(String(migrationError), /intentional migration failure/);
    } else {
      assert.match(result.errors?.map((error) => String(error)).join('\n') ?? '', /intentional migration failure/);
    }

    const [dataRows] = await connection.query(`SELECT COUNT(*) AS row_count FROM ${probeTable}`);
    assert.equal(Number(dataRows[0].row_count), 0);
    const [historyRows] = await connection.query(
      `SELECT COUNT(*) AS row_count FROM ${historyTable} WHERE timestamp = ?`,
      [202612110002],
    );
    assert.equal(Number(historyRows[0].row_count), 0);
  } finally {
    await runner.close();
    await connection.query(`DROP TABLE IF EXISTS ${probeTable}`);
    await connection.query(`DROP TABLE IF EXISTS ${historyTable}`);
    rmSync(migrationFolder, { recursive: true, force: true });
  }
});

function normalizeHistoryRows(rows) {
  return rows.map((row) => ({
    timestamp: Number(row.timestamp),
    name: row.name,
    username: row.username,
    startedAt: Number(row.started_at),
    finishedAt: Number(row.finished_at),
    result: row.result,
    checksum: row.checksum,
  }));
}

test('executes a multi-statement Core SQL migration using the pinned connection', async () => {
  const migrationFolder = mkdtempSync(join(tmpdir(), 'msr-mysql-sql-migration-'));
  const suffix = randomBytes(4).toString('hex');
  const probeTable = `runner_sql_${suffix}`;
  const historyTable = `schema_version_${suffix}`;
  const migrationPath = join(migrationFolder, 'V202612110004_create_sql_probe.up.sql');
  writeFileSync(migrationPath, [
    `CREATE TABLE ${probeTable} (id INT PRIMARY KEY, value VARCHAR(32)) ENGINE=InnoDB;`,
    `INSERT INTO ${probeTable} (id, value) VALUES (1, 'sql applied');`,
  ].join('\n'));
  const runner = await MySqlRunner.getInstance({
    config: createConfig(migrationFolder, historyTable, testPort, testPassword),
    logger: new SilentLogger(),
    renderStrategy: new SilentRenderStrategy(),
  });

  try {
    const result = await runner.migrate();
    assert.equal(result.success, true, result.errors?.map((error) => String(error)).join('\n'));
    const [rows] = await connection.query(`SELECT value FROM ${probeTable} WHERE id = 1`);
    assert.equal(rows[0].value, 'sql applied');
    const [historyRows] = await connection.query(`SELECT timestamp FROM ${historyTable}`);
    assert.equal(Number(historyRows[0].timestamp), 202612110004);
  } finally {
    await runner.close();
    await connection.query(`DROP TABLE IF EXISTS ${probeTable}`);
    await connection.query(`DROP TABLE IF EXISTS ${historyTable}`);
    rmSync(migrationFolder, { recursive: true, force: true });
  }
});

test('runs a migration through the CLI using explicit flags and MySQL environment settings', async () => {
  const migrationCases = [
    {
      name: 'flags',
      endpointArgs: ['--host', '127.0.0.1', '--database', databaseName, '--user', databaseName],
      endpointEnv: {},
    },
    {
      name: 'environment',
      endpointArgs: [],
      endpointEnv: {
        MYSQL_HOST: '127.0.0.1',
        MYSQL_DATABASE: databaseName,
        MYSQL_USER: databaseName,
      },
    },
    {
      name: 'config-file-password',
      endpointArgs: ['--host', '127.0.0.1', '--database', databaseName, '--user', databaseName],
      endpointEnv: { MYSQL_PASSWORD: '' },
      config: { password: testPassword },
    },
  ];

  for (const migrationCase of migrationCases) {
    await runCliMigration(migrationCase);
  }
});

test('CLI rejects a missing password before attempting a database connection', () => {
  assert.throws(
    () => execFileSync(process.execPath, [
      fileURLToPath(new URL('../../dist/cli.js', import.meta.url)),
      '--host', '127.0.0.1',
      '--port', String(testPort),
      '--database', databaseName,
      '--user', databaseName,
      '--logger', 'silent',
      'migrate',
    ], {
      env: { ...process.env, MYSQL_PASSWORD: '' },
      encoding: 'utf8',
      timeout: 30_000,
    }),
    (error) => {
      assert.equal(error.status, 3);
      assert.match(error.stderr, /MySQL host, database, user, and password are required/);
      return true;
    },
  );
});

test('fails runner initialization for invalid credentials on the disposable MySQL service', async () => {
  const config = createConfig(process.cwd(), `schema_version_bad_${randomBytes(3).toString('hex')}`, testPort, 'wrong-password');

  await assert.rejects(MySqlRunner.getInstance({ config }), /Could not connect to MySQL/);
});

async function runCliMigration({ name: caseName, endpointArgs, endpointEnv, config }) {
  const migrationFolder = mkdtempSync(join(tmpdir(), `msr-mysql-cli-${caseName}-`));
  const suffix = randomBytes(4).toString('hex');
  const probeTable = `cli_probe_${suffix}`;
  const historyTable = `cli_history_${suffix}`;
  const migrationPath = join(migrationFolder, 'V202612110005_cli_probe.js');
  const configPath = join(migrationFolder, 'mysql-config.json');
  const source = `Object.defineProperty(exports, '__esModule', { value: true });
  exports.default = class CliProbe {
    async up(db) {
      await db.query('CREATE TABLE ${probeTable} (id INT PRIMARY KEY, value VARCHAR(32)) ENGINE=InnoDB');
      await db.query('INSERT INTO ${probeTable} (id, value) VALUES (?, ?)', [1, '${caseName}']);
      return 'CLI migration applied';
    }
  };`;
  writeFileSync(migrationPath, source);
  if (config) writeFileSync(configPath, JSON.stringify(config));

  try {
    execFileSync(process.execPath, [
      fileURLToPath(new URL('../../dist/cli.js', import.meta.url)),
      '--port', String(testPort),
      '--folder', migrationFolder,
      '--table-name', historyTable,
      '--logger', 'silent',
      ...(config ? ['--config-file', configPath] : []),
      ...endpointArgs,
      'migrate',
    ], {
      env: {
        ...process.env,
        ...endpointEnv,
        MYSQL_PASSWORD: testPassword,
      },
      encoding: 'utf8',
      timeout: 30_000,
    });

    const [rows] = await connection.query(`SELECT value FROM ${probeTable} WHERE id = 1`);
    assert.equal(rows[0]?.value, caseName);
    const [historyRows] = await connection.query(`SELECT name FROM ${historyTable}`);
    assert.equal(historyRows[0]?.name, 'V202612110005_cli_probe.js');
  } finally {
    await connection.query(`DROP TABLE IF EXISTS ${probeTable}`);
    await connection.query(`DROP TABLE IF EXISTS ${historyTable}`);
    rmSync(migrationFolder, { recursive: true, force: true });
  }
}

function createConfig(folder, tableName, mysqlPort, mysqlPassword) {
  const config = new MySqlConfig();
  Object.assign(config, {
    host: '127.0.0.1',
    port: mysqlPort,
    database: databaseName,
    user: databaseName,
    password: mysqlPassword,
    folder,
    tableName,
  });
  return config;
}
