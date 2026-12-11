import { DuplicateTimestampMode, RollbackStrategy, TransactionMode } from '@migration-script-runner/core';
import { Config } from '@migration-script-runner/core';
import type { PoolOptions } from 'mysql2/promise';

/**
 * MySQL connection and migration configuration.
 *
 * Credentials should be supplied by the host application or its secret manager.
 * The defaults intentionally disable Core locking and backup rollback because
 * this adapter does not provide either service yet.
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
    this.locking.enabled = false;
    this.duplicateTimestampMode = DuplicateTimestampMode.ERROR;
  }
}
