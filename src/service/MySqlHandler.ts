import type { IDatabaseMigrationHandler } from '@migration-script-runner/core';
import type { MySqlDB } from '../interface/MySqlDB';
import type { MySqlConfig } from '../model/MySqlConfig';
import { MigrationRecordService } from './MigrationRecordService';
import { MySqlDatabase } from './MySqlDatabase';
import { getPackageVersion } from '../util/packageVersion';

/** Composes MySQL connection and Core schema-history services. */
export class MySqlHandler implements IDatabaseMigrationHandler<MySqlDB> {
  readonly db: MySqlDatabase;
  readonly schemaVersion: MigrationRecordService;

  private constructor(db: MySqlDatabase, config: MySqlConfig) {
    this.db = db;
    this.schemaVersion = new MigrationRecordService(db, config);
  }

  /**
   * Connect to MySQL and return an initialized handler.
   * @param config - MySQL connection and migration settings.
   * @returns A handler ready for Core runner construction.
   * @throws Error when required connection settings are missing or MySQL is unreachable.
   */
  static async connect(config: MySqlConfig): Promise<MySqlHandler> {
    config.validateAdapterOptions();
    validateConnectionConfig(config);
    const db = new MySqlDatabase(config);

    if (await db.checkConnection()) {
      return new MySqlHandler(db, config);
    }

    await db.close();
    throw new Error(`Could not connect to MySQL at ${config.host}:${config.port}/${config.database}.`);
  }

  /** Return the adapter's display name. */
  getName(): string {
    return 'MSR MySQL Handler';
  }

  /** Return the adapter package version. */
  getVersion(): string {
    return getPackageVersion();
  }
}

function validateConnectionConfig(config: MySqlConfig): void {
  if (!config.host.trim() || !config.database.trim() || !config.user.trim() || !config.password) {
    throw new TypeError('MySQL host, database, user, and password are required.');
  }

  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    throw new RangeError('MySQL port must be an integer from 1 to 65535.');
  }

  if (!Number.isInteger(config.connectionLimit) || config.connectionLimit < 1) {
    throw new RangeError('MySQL connectionLimit must be a positive integer.');
  }

  if (!Number.isInteger(config.connectTimeout) || config.connectTimeout < 1) {
    throw new RangeError('MySQL connectTimeout must be a positive integer.');
  }
}
