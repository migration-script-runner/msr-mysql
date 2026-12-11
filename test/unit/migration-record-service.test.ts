import { BackupMode, RollbackStrategy, TransactionMode } from '@migration-script-runner/core';
import { expect } from 'chai';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'mocha';
import type { FieldPacket, QueryResult, QueryValues, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { MigrationRecordService, MySqlConfig } from '../../dist/index.js';
import type { MySqlDB } from '../../src/interface/MySqlDB.js';
import { MySqlConfigLoader } from '../../dist/service/MySqlConfigLoader.js';

interface StubCall {
  sql: string;
  values?: QueryValues;
}

interface TableCountRow extends RowDataPacket {
  table_count: number;
}

interface ColumnRow extends RowDataPacket {
  column_name: string;
  data_type: string;
  column_key: string;
}

interface MigrationRow extends RowDataPacket {
  timestamp: number | string;
  name: string;
  username: string;
  started_at: number | string;
  finished_at: number | string;
  result: string | null;
  checksum: string | null;
}

class StubDatabase implements MySqlDB {
  [property: string]: unknown;
  readonly calls: StubCall[] = [];
  tableCount = 0;
  emptyTableRows = false;
  columns: ColumnRow[] = [];
  records: MigrationRow[] = [];

  async query<T extends QueryResult = RowDataPacket[]>(sql: string, values?: QueryValues): Promise<[T, FieldPacket[]]> {
    this.calls.push({ sql, values });

    if (sql.includes('information_schema.tables')) {
      const rows: RowDataPacket[] = this.emptyTableRows ? [] : [{ table_count: this.tableCount } as TableCountRow];
      return [rows as T, []];
    }
    if (sql.includes('information_schema.columns')) {
      return [this.columns as unknown as T, []];
    }
    if (sql.includes('SELECT timestamp, name')) {
      return [this.records as unknown as T, []];
    }
    const result: QueryResult = { affectedRows: 1 } as ResultSetHeader;
    return [result as T, []];
  }

  async checkConnection(): Promise<boolean> {
    return true;
  }

  async beginTransaction(): Promise<void> {}

  async commit(): Promise<void> {}

  async rollback(): Promise<void> {}

  async close(): Promise<void> {}
}

function getArrayValues(call: StubCall | undefined): unknown[] {
  if (Array.isArray(call?.values)) {
    return call.values;
  }
  throw new TypeError('Expected array query values.');
}

async function expectRejects(promise: Promise<unknown>, errorType: ErrorConstructor, message: string | RegExp): Promise<void> {
  let rejection: unknown;
  try {
    await promise;
  } catch (error) {
    rejection = error;
  }
  expect(rejection).to.be.instanceOf(errorType);
  if (typeof message === 'string') {
    expect(rejection).to.have.property('message', message);
  } else {
    expect(rejection).to.have.property('message').that.matches(message);
  }
}

describe('MySQL configuration and migration record service', () => {
  it('applies the selected per-migration safety defaults', () => {
    const config = new MySqlConfig();

    expect(config.transaction.mode).to.equal(TransactionMode.PER_MIGRATION);
    expect(config.transaction.retries).to.equal(1);
    expect(config.rollbackStrategy).to.equal(RollbackStrategy.NONE);
    expect(config.backupMode).to.equal(BackupMode.MANUAL);
    expect(config.locking.enabled).to.equal(false);
    expect(config.duplicateTimestampMode).to.equal('error');
    expect(() => config.validateAdapterOptions()).not.to.throw();
  });

  it('applies file values over the MySQL safety defaults', () => {
    const directory = mkdtempSync(join(tmpdir(), 'msr-mysql-config-'));
    const configFile = join(directory, 'mysql.config.json');
    writeFileSync(configFile, JSON.stringify({ host: 'db.example.test' }));

    try {
      const loaded = new MySqlConfigLoader().load({}, { configFile });

      expect(loaded.host).to.equal('db.example.test');
      expect(loaded.transaction.mode).to.equal('PER_MIGRATION');
      expect(loaded.transaction.retries).to.equal(1);
      expect(loaded.rollbackStrategy).to.equal('none');
      expect(loaded.backupMode).to.equal(BackupMode.MANUAL);
      expect(loaded.locking.enabled).to.equal(false);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('preserves explicitly unsupported Core modes for fail-fast validation', () => {
    const directory = mkdtempSync(join(tmpdir(), 'msr-mysql-config-'));
    const configFile = join(directory, 'mysql.config.json');
    writeFileSync(configFile, JSON.stringify({
      transaction: { mode: TransactionMode.PER_BATCH },
      backupMode: BackupMode.FULL,
      locking: { enabled: true },
    }));

    try {
      const loaded = new MySqlConfigLoader().load({}, { configFile });

      expect(loaded.transaction.mode).to.equal(TransactionMode.PER_BATCH);
      expect(loaded.backupMode).to.equal(BackupMode.FULL);
      expect(loaded.locking.enabled).to.equal(true);
      expect(() => loaded.validateAdapterOptions()).to.throw(Error, 'MySQL supports only PER_MIGRATION transaction mode.');
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('rejects unsupported retry, locking, backup, and rollback settings', () => {
    const config = new MySqlConfig();
    config.transaction.retries = 2;
    expect(() => config.validateAdapterOptions()).to.throw(RangeError, 'MySQL migration retries must be set to 1.');

    config.transaction.retries = 1;
    config.locking.enabled = true;
    expect(() => config.validateAdapterOptions()).to.throw(Error, 'MySQL migration locking is not implemented by this adapter.');

    config.locking.enabled = false;
    config.backupMode = BackupMode.FULL;
    expect(() => config.validateAdapterOptions()).to.throw(Error, 'MySQL backup and restore are not implemented by this adapter.');

    config.backupMode = BackupMode.MANUAL;
    config.rollbackStrategy = RollbackStrategy.BACKUP;
    expect(() => config.validateAdapterOptions()).to.throw(Error, 'MySQL backup and restore are not implemented by this adapter.');
  });

  it('creates a validated InnoDB history table and reports existing tables', async () => {
    const db = new StubDatabase();
    const service = new MigrationRecordService(db, new MySqlConfig());

    expect(await service.isInitialized('schema_version')).to.equal(false);
    expect(await service.createTable('schema_version')).to.equal(true);
    expect(db.calls.at(-1)?.sql).to.match(/ENGINE=InnoDB/);
    expect(db.calls.at(-1)?.sql).to.match(/started_at BIGINT UNSIGNED/);

    db.tableCount = 1;
    expect(await service.createTable('schema_version')).to.equal(false);

    db.emptyTableRows = true;
    expect(await service.isInitialized('schema_version')).to.equal(false);
  });

  it('validates all Core history columns and the timestamp primary key', async () => {
    const db = new StubDatabase();
    db.columns = [
      { column_name: 'timestamp', data_type: 'bigint', column_key: 'PRI' } as ColumnRow,
      { column_name: 'name', data_type: 'varchar', column_key: '' } as ColumnRow,
      { column_name: 'username', data_type: 'varchar', column_key: '' } as ColumnRow,
      { column_name: 'started_at', data_type: 'bigint', column_key: '' } as ColumnRow,
      { column_name: 'finished_at', data_type: 'bigint', column_key: '' } as ColumnRow,
      { column_name: 'result', data_type: 'text', column_key: '' } as ColumnRow,
      { column_name: 'checksum', data_type: 'char', column_key: '' } as ColumnRow,
    ];
    const service = new MigrationRecordService(db, new MySqlConfig());

    expect(await service.validateTable('schema_version')).to.equal(true);
    db.columns[0].column_key = '';
    expect(await service.validateTable('schema_version')).to.equal(false);
    db.columns[0].column_key = 'PRI';
    db.columns.pop();
    expect(await service.validateTable('schema_version')).to.equal(false);
  });

  it('rejects unsafe identifiers and maps history records in order', async () => {
    const db = new StubDatabase();
    db.records = [
      {
        timestamp: '202612110001', name: 'V202612110001_initial.js', username: 'tester',
        started_at: '1765411200000', finished_at: '1765411200025', result: 'done', checksum: 'a'.repeat(64),
      } as MigrationRow,
      {
        timestamp: '202612110002', name: 'V202612110002_no_optional_metadata.js', username: 'tester',
        started_at: '1765411200030', finished_at: '1765411200040', result: null, checksum: null,
      } as MigrationRow,
    ];
    const service = new MigrationRecordService(db, new MySqlConfig());

    await expectRejects(
      service.createTable('schema_version; DROP TABLE users'),
      TypeError,
      'MySQL table names must be 1-64 letters, digits, or underscores and start with a letter or underscore.',
    );

    const migrations = await service.migrationRecords.getAllExecuted();
    const [migration] = migrations;
    expect(migration.timestamp).to.equal(202612110001);
    expect(migration.username).to.equal('tester');
    expect(migration.startedAt).to.equal(1765411200000);
    expect(migration.result).to.equal('done');
    expect(migration.checksum).to.equal('a'.repeat(64));
    expect(migrations[1].result).to.equal(undefined);
    expect(migrations[1].checksum).to.equal(undefined);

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
    expect(db.calls.at(-1)?.values).to.deep.equal([
      details.timestamp, details.name, details.username, details.startedAt,
      details.finishedAt, details.result, details.checksum,
    ]);

    await service.migrationRecords.save({
      timestamp: 202612110005,
      name: 'V202612110005_missing_optional_metadata.js',
      username: '',
      startedAt: 1765411200050,
      finishedAt: 1765411200060,
    });
    expect(getArrayValues(db.calls.at(-1))[5]).to.equal(null);
    expect(getArrayValues(db.calls.at(-1))[6]).to.equal(null);

    await service.migrationRecords.remove(details.timestamp);
    expect(db.calls.at(-1)?.sql).to.match(/DELETE FROM `schema_version` WHERE timestamp = \?/);
  });

  it('fills the username when the Core runner omits it at runtime', async () => {
    const db = new StubDatabase();
    const service = new MigrationRecordService(db, new MySqlConfig());

    await service.migrationRecords.save({
      timestamp: 202612110003,
      name: 'V202612110003_missing_username.js',
      username: '',
      startedAt: 1765411200030,
      finishedAt: 1765411200040,
    });

    expect(getArrayValues(db.calls.at(-1))[2]).to.be.a('string').and.not.equal('');
  });

  it('uses an explicit fallback when both usernames are empty', async () => {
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

    expect(getArrayValues(db.calls.at(-1))[2]).to.equal('unknown');
  });
});
