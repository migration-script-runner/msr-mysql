import { expect } from 'chai';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { after, afterEach, before, beforeEach, describe, it } from 'mocha';
import mysql, { type Connection, type RowDataPacket } from 'mysql2/promise';
import { SilentLogger, SilentRenderStrategy } from '@migration-script-runner/core';
import { MySqlConfig, MySqlRunner } from '../../dist/index.js';

interface VersionRow extends RowDataPacket {
  version: string;
}

interface DatabaseNameRow extends RowDataPacket {
  database_name: string;
}

interface MigrationNameRow extends RowDataPacket {
  migration_name: string;
}

interface ValueRow extends RowDataPacket {
  id?: number;
  value: string;
}

interface HistoryRow extends RowDataPacket {
  timestamp: number | string;
  name: string;
  username: string;
  started_at: number | string;
  finished_at: number | string;
  result: string | null;
  checksum: string | null;
}

interface TableCountRow extends RowDataPacket {
  table_count: number;
}

interface HistoryCountRow extends RowDataPacket {
  row_count: number;
}

interface TimestampRow extends RowDataPacket {
  timestamp: number | string;
}

interface HistoryNameRow extends RowDataPacket {
  name: string;
}

interface HistoryColumnRow extends RowDataPacket {
  column_name: string;
  data_type: string;
  column_key: string;
}

interface MigrationCase {
  name: string;
  endpointArgs: string[];
  endpointEnv: Record<string, string>;
  config?: { password?: string; host?: string; port?: number; database?: string; user?: string };
}

interface NormalizedHistoryRow {
  timestamp: number;
  name: string;
  username: string;
  startedAt: number;
  finishedAt: number;
  result: string | null;
  checksum: string | null;
}

const databaseName = 'msr_mysql_integration_test';
let connection: Connection;
let testPort = 0;
let testPassword = '';

describe('isolated MySQL adapter integration', () => {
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
      expect(process.env[name], `ambient ${name} must not be used by the test process`).to.equal(undefined);
    }

    const port = Number(process.env.MSR_MYSQL_TEST_PORT);
    const password = process.env.MSR_MYSQL_TEST_PASSWORD;
    expect(Number.isInteger(port) && port > 0 && port < 65536, 'the harness must supply its loopback port').to.equal(true);
    expect(password ?? '', 'the harness must supply a fresh test-only password').to.match(/^[a-f0-9]{64}$/);
    testPort = port;
    testPassword = password ?? '';

    connection = await mysql.createConnection({
      host: '127.0.0.1',
      port,
      user: databaseName,
      password: testPassword,
      database: databaseName,
      connectTimeout: 5000,
      multipleStatements: false,
      // Safe only for this loopback-only service and one-use random test password.
      allowPublicKeyRetrieval: true,
    });

    const [versionRows] = await connection.query<VersionRow[]>('SELECT VERSION() AS version');
    expect(versionRows[0].version, 'the harness must connect to MySQL 8.4.13').to.match(/^8\.4\.13(?:-|$)/);
    process.stdout.write(`Connected to MySQL ${versionRows[0].version} on the disposable loopback service.\n`);
  });

  beforeEach(async () => {
    const schema = readFileSync(join(process.cwd(), 'test/integration/fixtures/schema.sql'), 'utf8');
    const seed = readFileSync(join(process.cwd(), 'test/integration/fixtures/seed.sql'), 'utf8');
    await connection.query(schema);
    await connection.query(seed);
  });

  afterEach(async () => {
    await connection.query('DROP TABLE IF EXISTS integration_probe');
    const [remainingTables] = await connection.query<TableCountRow[]>(
      'SELECT COUNT(*) AS table_count FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?',
      ['integration_probe'],
    );
    expect(Number(remainingTables[0].table_count), 'fixture table cleanup must complete').to.equal(0);
  });

  after(async () => {
    await connection.end();
  });

  it('uses the disposable MySQL database and applies its integration fixture', async () => {
    const [databaseRows] = await connection.query<DatabaseNameRow[]>('SELECT DATABASE() AS database_name');
    expect(databaseRows[0].database_name).to.equal(databaseName);

    const [migrationRows] = await connection.query<MigrationNameRow[]>(
      'SELECT migration_name FROM integration_probe ORDER BY migration_name',
    );
    expect(migrationRows.map(({ migration_name }) => migration_name)).to.deep.equal([
      '001-create-integration-probe',
      '002-seed-integration-probe',
    ]);
  });

  it('runs a Core migration, records history, lists it, and validates it', async () => {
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
    const runner = await MySqlRunner.getInstance({
      config: createConfig(migrationFolder, historyTable, testPort, testPassword),
      logger: new SilentLogger(),
      renderStrategy: new SilentRenderStrategy(),
    });

    try {
      expect(await runner.getHandler().db.checkConnection()).to.equal(true);

      const result = await runner.migrate();
      expect(result.success, result.errors?.map((error) => String(error)).join('\n')).to.equal(true);
      expect(result.executed).to.have.lengthOf(1);
      expect(result.executed[0].name).to.equal('V202612110001_create_runner_probe.js');

      const [dataRows] = await connection.query<ValueRow[]>(`SELECT value FROM ${probeTable} WHERE id = 1`);
      expect(dataRows[0].value).to.equal('applied');

      const [historyRows] = await connection.query<HistoryRow[]>(
        `SELECT timestamp, name, username, started_at, finished_at, result, checksum FROM ${historyTable}`,
      );
      expect(historyRows).to.have.lengthOf(1);
      expect(Number(historyRows[0].timestamp)).to.equal(202612110001);
      expect(historyRows[0].name).to.equal('V202612110001_create_runner_probe.js');
      expect(historyRows[0].username).to.be.a('string').and.not.equal('');
      expect(Number(historyRows[0].started_at)).to.be.greaterThan(0);
      expect(Number(historyRows[0].finished_at)).to.be.at.least(Number(historyRows[0].started_at));
      expect(historyRows[0].result).to.equal('runner migration applied');
      expect(historyRows[0].checksum).to.match(/^[a-f0-9]{64}$/);

      const [historyColumns] = await connection.query<HistoryColumnRow[]>(
        'SELECT COLUMN_NAME AS column_name, DATA_TYPE AS data_type, COLUMN_KEY AS column_key FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? ORDER BY ordinal_position',
        [historyTable],
      );
      expect(historyColumns.map(({ column_name }) => column_name)).to.deep.equal([
        'timestamp', 'name', 'username', 'started_at', 'finished_at', 'result', 'checksum',
      ]);
      expect(historyColumns[0].data_type).to.equal('bigint');
      expect(historyColumns[0].column_key).to.equal('PRI');

      const firstRunHistory = normalizeHistoryRows(historyRows);
      const repeatedResult = await runner.migrate();
      expect(repeatedResult.success).to.equal(true);
      expect(repeatedResult.executed).to.deep.equal([]);

      const [repeatedDataRows] = await connection.query<ValueRow[]>(`SELECT id, value FROM ${probeTable} ORDER BY id`);
      expect(repeatedDataRows.map(({ id, value }) => ({ id, value }))).to.deep.equal([{ id: 1, value: 'applied' }]);
      const [repeatedHistoryRows] = await connection.query<HistoryRow[]>(
        `SELECT timestamp, name, username, started_at, finished_at, result, checksum FROM ${historyTable}`,
      );
      expect(normalizeHistoryRows(repeatedHistoryRows)).to.deep.equal(firstRunHistory);

      const validation = await runner.validate();
      expect(validation.pending).to.deep.equal([]);
      expect(validation.migrated).to.deep.equal([]);
      await runner.list();
    } finally {
      await runner.close();
      await connection.query(`DROP TABLE IF EXISTS ${probeTable}`);
      await connection.query(`DROP TABLE IF EXISTS ${historyTable}`);
      rmSync(migrationFolder, { recursive: true, force: true });
    }
  });

  it('rolls back failed migration DML and does not write its history row', async () => {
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
      let result: Awaited<ReturnType<typeof runner.migrate>> | undefined;
      let migrationError: unknown;
      try {
        result = await runner.migrate();
      } catch (error) {
        migrationError = error;
      }
      expect(Boolean(migrationError) || result?.success === false, 'the migration failure must be surfaced').to.equal(true);
      if (migrationError) {
        expect(String(migrationError)).to.match(/intentional migration failure/);
      } else {
        expect(result?.errors?.map((error) => String(error)).join('\n') ?? '').to.match(/intentional migration failure/);
      }

      const [dataRows] = await connection.query<HistoryCountRow[]>(`SELECT COUNT(*) AS row_count FROM ${probeTable}`);
      expect(Number(dataRows[0].row_count)).to.equal(0);
      const [historyRows] = await connection.query<HistoryCountRow[]>(
        `SELECT COUNT(*) AS row_count FROM ${historyTable} WHERE timestamp = ?`,
        [202612110002],
      );
      expect(Number(historyRows[0].row_count)).to.equal(0);
    } finally {
      await runner.close();
      await connection.query(`DROP TABLE IF EXISTS ${probeTable}`);
      await connection.query(`DROP TABLE IF EXISTS ${historyTable}`);
      rmSync(migrationFolder, { recursive: true, force: true });
    }
  });

  it('executes a multi-statement Core SQL migration using the pinned connection', async () => {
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
      expect(result.success, result.errors?.map((error) => String(error)).join('\n')).to.equal(true);
      const [rows] = await connection.query<ValueRow[]>(`SELECT value FROM ${probeTable} WHERE id = 1`);
      expect(rows[0].value).to.equal('sql applied');
      const [historyRows] = await connection.query<TimestampRow[]>(`SELECT timestamp FROM ${historyTable}`);
      expect(Number(historyRows[0].timestamp)).to.equal(202612110004);
    } finally {
      await runner.close();
      await connection.query(`DROP TABLE IF EXISTS ${probeTable}`);
      await connection.query(`DROP TABLE IF EXISTS ${historyTable}`);
      rmSync(migrationFolder, { recursive: true, force: true });
    }
  });

  it('runs migrations through the CLI with explicit flags and MySQL environment settings', async () => {
    const migrationCases: MigrationCase[] = [
      {
        name: 'flags',
        endpointArgs: ['--host', '127.0.0.1', '--port', String(testPort), '--database', databaseName, '--user', databaseName],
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
        config: { port: testPort },
      },
      {
        name: 'config-file-endpoint',
        endpointArgs: [],
        endpointEnv: {},
        config: {
          host: '127.0.0.1', port: testPort, database: databaseName, user: databaseName, password: testPassword,
        },
      },
      {
        name: 'config-file-password',
        endpointArgs: ['--host', '127.0.0.1', '--port', String(testPort), '--database', databaseName, '--user', databaseName],
        endpointEnv: { MYSQL_PASSWORD: '' },
        config: { password: testPassword },
      },
    ];

    for (const migrationCase of migrationCases) {
      await runCliMigration(migrationCase);
    }
  });

  it('rejects a missing CLI password before attempting a database connection', () => {
    const result = spawnSync(process.execPath, [
      join(process.cwd(), 'dist/cli.js'),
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
    });

    expect(result.status).to.equal(3);
    expect(result.stderr).to.match(/MySQL host, database, user, and password are required/);
  });

  it('fails runner initialization for invalid credentials on the disposable MySQL service', async () => {
    const config = createConfig(
      process.cwd(),
      `schema_version_bad_${randomBytes(3).toString('hex')}`,
      testPort,
      'wrong-password',
    );
    await expectRejects(MySqlRunner.getInstance({ config }), /Could not connect to MySQL/);
  });
});

async function runCliMigration({ name: caseName, endpointArgs, endpointEnv, config }: MigrationCase): Promise<void> {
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
      join(process.cwd(), 'dist/cli.js'),
      '--folder', migrationFolder,
      '--table-name', historyTable,
      '--logger', 'silent',
      ...(config ? ['--config-file', configPath] : []),
      ...endpointArgs,
      'migrate',
    ], {
      env: { ...process.env, ...endpointEnv, MYSQL_PASSWORD: testPassword },
      encoding: 'utf8',
      timeout: 30_000,
    });

    const [rows] = await connection.query<ValueRow[]>(`SELECT value FROM ${probeTable} WHERE id = 1`);
    expect(rows[0]?.value).to.equal(caseName);
    const [historyRows] = await connection.query<HistoryNameRow[]>(`SELECT name FROM ${historyTable}`);
    expect(historyRows[0]?.name).to.equal('V202612110005_cli_probe.js');
  } finally {
    await connection.query(`DROP TABLE IF EXISTS ${probeTable}`);
    await connection.query(`DROP TABLE IF EXISTS ${historyTable}`);
    rmSync(migrationFolder, { recursive: true, force: true });
  }
}

async function expectRejects(promise: Promise<unknown>, message: RegExp, errorType: ErrorConstructor = Error): Promise<void> {
  let rejection: unknown;
  try {
    await promise;
  } catch (error) {
    rejection = error;
  }
  expect(rejection).to.be.instanceOf(errorType);
  expect(rejection).to.have.property('message').that.matches(message);
}

function normalizeHistoryRows(rows: HistoryRow[]): NormalizedHistoryRow[] {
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

function createConfig(folder: string, tableName: string, mysqlPort: number, mysqlPassword: string): MySqlConfig {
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
