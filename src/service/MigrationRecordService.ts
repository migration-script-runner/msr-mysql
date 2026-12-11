import type { IMigrationInfo, IMigrationScript, ISchemaVersion } from '@migration-script-runner/core';
import { MigrationScript } from '@migration-script-runner/core';
import { userInfo } from 'node:os';
import type { RowDataPacket } from 'mysql2/promise';
import type { MySqlDB } from '../interface/MySqlDB';
import type { MySqlConfig } from '../model/MySqlConfig';

interface MigrationRecordRow extends RowDataPacket {
  timestamp: number | string;
  name: string;
  username: string;
  started_at: number | string;
  finished_at: number | string;
  result: string | null;
  checksum: string | null;
}

const REQUIRED_COLUMNS = new Map<string, string>([
  ['timestamp', 'bigint'],
  ['name', 'varchar'],
  ['username', 'varchar'],
  ['started_at', 'bigint'],
  ['finished_at', 'bigint'],
  ['result', 'text'],
  ['checksum', 'char'],
]);

/** MySQL schema-history operations implementing Core's schema and migration-record contracts. */
export class MigrationRecordService implements ISchemaVersion<MySqlDB> {
  readonly migrationRecords: IMigrationScript<MySqlDB>;

  private readonly tableName: string;

  /**
   * Create schema-history and record operations for one configured history table.
   * @param db - MySQL database connection implementation.
   * @param config - Adapter configuration that names the history table.
   */
  constructor(private readonly db: MySqlDB, config: MySqlConfig) {
    this.tableName = config.tableName;
    this.migrationRecords = {
      getAllExecuted: () => this.getAllExecuted(),
      save: (details) => this.save(details),
      remove: (timestamp) => this.remove(timestamp),
    };
  }

  /** Check whether a history table exists in the configured database. */
  async isInitialized(tableName: string): Promise<boolean> {
    const [rows] = await this.db.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS table_count FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?',
      [tableName],
    );
    return Number(rows[0]?.table_count ?? 0) > 0;
  }

  /** Create the history table when missing. */
  async createTable(tableName: string): Promise<boolean> {
    const existing = await this.isInitialized(tableName);

    if (existing) {
      return false;
    }

    const identifier = quoteIdentifier(tableName);
    await this.db.query(`
      CREATE TABLE IF NOT EXISTS ${identifier} (
        timestamp BIGINT UNSIGNED NOT NULL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        username VARCHAR(255) NOT NULL,
        started_at BIGINT UNSIGNED NOT NULL,
        finished_at BIGINT UNSIGNED NOT NULL,
        result TEXT NULL,
        checksum CHAR(64) NULL
      ) ENGINE=InnoDB
    `);
    return true;
  }

  /** Validate the required Core metadata columns and their MySQL types. */
  async validateTable(tableName: string): Promise<boolean> {
    const [rows] = await this.db.query<RowDataPacket[]>(
      'SELECT COLUMN_NAME AS column_name, DATA_TYPE AS data_type, COLUMN_KEY AS column_key FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ?',
      [tableName],
    );
    const columns = new Map(rows.map((row) => [String(row.column_name), String(row.data_type).toLowerCase()]));

    for (const [columnName, expectedType] of REQUIRED_COLUMNS) {
      if (columns.get(columnName) !== expectedType) {
        return false;
      }
    }

    const timestampColumn = rows.find((row) => row.column_name === 'timestamp');
    return timestampColumn?.column_key === 'PRI';
  }

  private async getAllExecuted(): Promise<MigrationScript<MySqlDB>[]> {
    const [rows] = await this.db.query<MigrationRecordRow[]>(`
      SELECT timestamp, name, username, started_at, finished_at, result, checksum
      FROM ${quoteIdentifier(this.tableName)}
      ORDER BY timestamp ASC
    `);
    return rows.map((row) => mapMigration(row));
  }

  private async save(details: IMigrationInfo): Promise<void> {
    const username = this.resolveUsername(details.username);
    await this.db.query(
      `INSERT INTO ${quoteIdentifier(this.tableName)} (timestamp, name, username, started_at, finished_at, result, checksum) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        details.timestamp,
        details.name,
        username,
        details.startedAt,
        details.finishedAt,
        details.result ?? null,
        details.checksum ?? null,
      ],
    );
  }

  private resolveUsername(username?: string): string {
    if (username) {
      return username;
    }

    const currentUsername = this.getCurrentUsername();
    return currentUsername || 'unknown';
  }

  private getCurrentUsername(): string {
    return userInfo().username;
  }

  private async remove(timestamp: number): Promise<void> {
    await this.db.query(`DELETE FROM ${quoteIdentifier(this.tableName)} WHERE timestamp = ?`, [timestamp]);
  }
}

function mapMigration(row: MigrationRecordRow): MigrationScript<MySqlDB> {
  const migration = new MigrationScript<MySqlDB>(row.name, '', Number(row.timestamp));
  migration.username = row.username;
  migration.startedAt = Number(row.started_at);
  migration.finishedAt = Number(row.finished_at);
  migration.result = row.result ?? undefined;
  migration.checksum = row.checksum ?? undefined;
  return migration;
}

function quoteIdentifier(identifier: string): string {
  if (identifier.length === 0 || identifier.length > 64 || !/^[A-Za-z_][A-Za-z0-9_]*$/.test(identifier)) {
    throw new TypeError('MySQL table names must be 1-64 letters, digits, or underscores and start with a letter or underscore.');
  }

  return `\`${identifier}\``;
}
