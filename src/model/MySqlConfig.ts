import {
  BackupMode,
  DuplicateTimestampMode,
  RollbackStrategy,
  TransactionMode,
} from '@migration-script-runner/core';
import { Config } from '@migration-script-runner/core';
import type { PoolOptions } from 'mysql2/promise';

/**
 * MySQL connection and migration configuration.
 *
 * Credentials should be supplied by the host application or its secret manager.
 * The defaults select the adapter's supported transaction behavior and disable
 * Core backup and locking services that this adapter does not implement.
 */
export class MySqlConfig extends Config {
  /** MySQL server host. */
  host = '127.0.0.1';

  /** MySQL server port. */
  port = 3306;

  /** Database to migrate. */
  database = '';

  /** MySQL account used for migrations. */
  user = '';

  /** Password for the MySQL account. */
  password = '';

  /** Maximum number of pooled connections. */
  connectionLimit = 10;

  /** Timeout, in milliseconds, for opening a MySQL connection. */
  connectTimeout = 5000;

  /** Optional mysql2 TLS configuration. */
  ssl?: PoolOptions['ssl'];

  /** Apply safe MySQL defaults for transaction and unsupported Core services. */
  constructor() {
    super();
    this.transaction.mode = TransactionMode.PER_MIGRATION;
    this.transaction.retries = 1;
    this.rollbackStrategy = RollbackStrategy.NONE;
    this.backupMode = BackupMode.MANUAL;
    this.locking.enabled = false;
    this.duplicateTimestampMode = DuplicateTimestampMode.ERROR;
  }

  /**
   * Validate the Core options implemented by this adapter.
   * @returns Completes synchronously when all selected options are supported.
   * @throws {Error} If unsupported transaction, backup, or locking behavior is requested.
   * @throws {RangeError} If transaction retries differ from the single-attempt policy.
   * @example `config.validateAdapterOptions();`
   */
  validateAdapterOptions(): void {
    if (this.transaction.mode !== TransactionMode.PER_MIGRATION) {
      throw new Error('MySQL supports only PER_MIGRATION transaction mode.');
    }
    if (this.transaction.retries !== 1) {
      throw new RangeError('MySQL migration retries must be set to 1.');
    }
    if (this.locking.enabled) {
      throw new Error('MySQL migration locking is not implemented by this adapter.');
    }
    if (this.rollbackStrategy !== RollbackStrategy.NONE || this.backupMode !== BackupMode.MANUAL) {
      throw new Error('MySQL backup and restore are not implemented by this adapter.');
    }
  }
}
