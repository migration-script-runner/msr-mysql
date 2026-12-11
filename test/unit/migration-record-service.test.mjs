import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { BackupMode, RollbackStrategy, TransactionMode } from '@migration-script-runner/core';
import { MigrationRecordService, MySqlConfig } from '../../dist/index.js';
import { MySqlConfigLoader } from '../../dist/service/MySqlConfigLoader.js';

class StubDatabase {
  calls = [];
  tableCount = 0;
  emptyTableRows = false;
  columns = [];
  records = [];

  async query(sql, values) {
    this.calls.push({ sql, values });

    if (sql.includes('information_schema.tables')) {
      if (this.emptyTableRows) return [[], []];
      return [[{ table_count: this.tableCount }], []];
    }
    if (sql.includes('information_schema.columns')) {
      return [this.columns, []];
    }
    if (sql.includes('SELECT timestamp, name')) {
      return [this.records, []];
    }
    return [{ affectedRows: 1 }, []];
  }
}

test('MySqlConfig applies the selected per-migration safety defaults', () => {
  const config = new MySqlConfig();

  assert.equal(config.transaction.mode, TransactionMode.PER_MIGRATION);
  assert.equal(config.transaction.retries, 1);
  assert.equal(config.rollbackStrategy, RollbackStrategy.NONE);
  assert.equal(config.backupMode, BackupMode.MANUAL);
  assert.equal(config.locking.enabled, false);
  assert.equal(config.duplicateTimestampMode, 'error');
  assert.doesNotThrow(() => config.validateAdapterOptions());
});

test('CLI config loader applies file values over the MySQL safety defaults', () => {
  const directory = mkdtempSync(join(tmpdir(), 'msr-mysql-config-'));
  const configFile = join(directory, 'mysql.config.json');
  writeFileSync(configFile, JSON.stringify({ host: 'db.example.test' }));

  try {
    const loaded = new MySqlConfigLoader().load({}, { configFile });

    assert.equal(loaded.host, 'db.example.test');
    assert.equal(loaded.transaction.mode, 'PER_MIGRATION');
    assert.equal(loaded.transaction.retries, 1);
    assert.equal(loaded.rollbackStrategy, 'none');
    assert.equal(loaded.backupMode, BackupMode.MANUAL);
    assert.equal(loaded.locking.enabled, false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('MySqlConfigLoader preserves explicitly unsupported Core modes for fail-fast validation', () => {
  const directory = mkdtempSync(join(tmpdir(), 'msr-mysql-config-'));
  const configFile = join(directory, 'mysql.config.json');
  writeFileSync(configFile, JSON.stringify({
    transaction: { mode: TransactionMode.PER_BATCH },
    backupMode: BackupMode.FULL,
    locking: { enabled: true },
  }));

  try {
    const loaded = new MySqlConfigLoader().load({}, { configFile });

    assert.equal(loaded.transaction.mode, TransactionMode.PER_BATCH);
    assert.equal(loaded.backupMode, BackupMode.FULL);
    assert.equal(loaded.locking.enabled, true);
    assert.throws(() => loaded.validateAdapterOptions(), Error, 'MySQL supports only PER_MIGRATION transaction mode.');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('MySqlConfig rejects unsupported retry, locking, backup, and rollback settings', () => {
  const config = new MySqlConfig();
  config.transaction.retries = 2;
  assert.throws(() => config.validateAdapterOptions(), RangeError, 'MySQL migration retries must be set to 1.');

  config.transaction.retries = 1;
  config.locking.enabled = true;
  assert.throws(() => config.validateAdapterOptions(), Error, 'MySQL migration locking is not implemented by this adapter.');

  config.locking.enabled = false;
  config.backupMode = BackupMode.FULL;
  assert.throws(() => config.validateAdapterOptions(), Error, 'MySQL backup and restore are not implemented by this adapter.');

  config.backupMode = BackupMode.MANUAL;
  config.rollbackStrategy = RollbackStrategy.BACKUP;
  assert.throws(() => config.validateAdapterOptions(), Error, 'MySQL backup and restore are not implemented by this adapter.');
});

test('schema history creates a validated InnoDB table and reports existing tables', async () => {
  const db = new StubDatabase();
  const service = new MigrationRecordService(db, new MySqlConfig());

  assert.equal(await service.isInitialized('schema_version'), false);
  assert.equal(await service.createTable('schema_version'), true);
  assert.match(db.calls.at(-1).sql, /ENGINE=InnoDB/);
  assert.match(db.calls.at(-1).sql, /started_at BIGINT UNSIGNED/);

  db.tableCount = 1;
  assert.equal(await service.createTable('schema_version'), false);

  db.emptyTableRows = true;
  assert.equal(await service.isInitialized('schema_version'), false);
});

test('schema history validates all Core columns and timestamp primary key', async () => {
  const db = new StubDatabase();
  db.columns = [
    { column_name: 'timestamp', data_type: 'bigint', column_key: 'PRI' },
    { column_name: 'name', data_type: 'varchar' },
    { column_name: 'username', data_type: 'varchar' },
    { column_name: 'started_at', data_type: 'bigint' },
    { column_name: 'finished_at', data_type: 'bigint' },
    { column_name: 'result', data_type: 'text' },
    { column_name: 'checksum', data_type: 'char' },
  ];
  const service = new MigrationRecordService(db, new MySqlConfig());

  assert.equal(await service.validateTable('schema_version'), true);
  db.columns[0].column_key = '';
  assert.equal(await service.validateTable('schema_version'), false);
  db.columns[0].column_key = 'PRI';
  db.columns.pop();
  assert.equal(await service.validateTable('schema_version'), false);
});

test('schema history rejects unsafe identifiers and maps history records in order', async () => {
  const db = new StubDatabase();
  db.records = [
    {
      timestamp: '202612110001',
      name: 'V202612110001_initial.js',
      username: 'tester',
      started_at: '1765411200000',
      finished_at: '1765411200025',
      result: 'done',
      checksum: 'a'.repeat(64),
    },
    {
      timestamp: '202612110002',
      name: 'V202612110002_no_optional_metadata.js',
      username: 'tester',
      started_at: '1765411200030',
      finished_at: '1765411200040',
      result: null,
      checksum: null,
    },
  ];
  const config = new MySqlConfig();
  const service = new MigrationRecordService(db, config);

  await assert.rejects(service.createTable('schema_version; DROP TABLE users'), TypeError);

  const migrations = await service.migrationRecords.getAllExecuted();
  const [migration] = migrations;
  assert.equal(migration.timestamp, 202612110001);
  assert.equal(migration.username, 'tester');
  assert.equal(migration.startedAt, 1765411200000);
  assert.equal(migration.result, 'done');
  assert.equal(migration.checksum, 'a'.repeat(64));
  const migrationWithoutOptionalMetadata = migrations[1];
  assert.equal(migrationWithoutOptionalMetadata.result, undefined);
  assert.equal(migrationWithoutOptionalMetadata.checksum, undefined);

  const details = {
    timestamp: 202612110002,
    name: 'V202612110002_add_column.js',
    username: 'tester',
    startedAt: 1765411200030,
    finishedAt: 1765411200040,
    result: 'column added',
    checksum: 'b'.repeat(64),
  };
  await service.migrationRecords.save(details);
  assert.deepEqual(db.calls.at(-1).values, [
    details.timestamp,
    details.name,
    details.username,
    details.startedAt,
    details.finishedAt,
    details.result,
    details.checksum,
  ]);

  await service.migrationRecords.save({
    timestamp: 202612110005,
    name: 'V202612110005_missing_optional_metadata.js',
    startedAt: 1765411200050,
    finishedAt: 1765411200060,
  });
  assert.equal(db.calls.at(-1).values[5], null);
  assert.equal(db.calls.at(-1).values[6], null);

  await service.migrationRecords.remove(details.timestamp);
  assert.match(db.calls.at(-1).sql, /DELETE FROM `schema_version` WHERE timestamp = \?/);
});

test('schema history fills the username when the Core runner omits it at runtime', async () => {
  const db = new StubDatabase();
  const service = new MigrationRecordService(db, new MySqlConfig());

  await service.migrationRecords.save({
    timestamp: 202612110003,
    name: 'V202612110003_missing_username.js',
    startedAt: 1765411200030,
    finishedAt: 1765411200040,
  });

  assert.equal(typeof db.calls.at(-1).values[2], 'string');
  assert.notEqual(db.calls.at(-1).values[2], '');
});

test('schema history uses an explicit fallback when both usernames are empty', async () => {
  const db = new StubDatabase();
  const service = new MigrationRecordService(db, new MySqlConfig());
  Object.defineProperty(service, 'getCurrentUsername', { value: () => '' });

  await service.migrationRecords.save({
    timestamp: 202612110004,
    name: 'V202612110004_unknown_username.js',
    username: '',
    startedAt: 1765411200040,
    finishedAt: 1765411200050,
  });

  assert.equal(db.calls.at(-1).values[2], 'unknown');
});
