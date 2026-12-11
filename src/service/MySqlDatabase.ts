import type { ITransactionalDB, IsolationLevel } from '@migration-script-runner/core';
import type { FieldPacket, PoolConnection, QueryResult, QueryValues, RowDataPacket } from 'mysql2/promise';
import { createPool, type Pool } from 'mysql2/promise';
import type { MySqlConfig } from '../model/MySqlConfig';
import type { MySqlDB } from '../interface/MySqlDB';

const ISOLATION_LEVELS = new Set<string>([
  'READ UNCOMMITTED',
  'READ COMMITTED',
  'REPEATABLE READ',
  'SERIALIZABLE',
]);

/** mysql2-backed connection pool with a pinned connection during Core transactions. */
export class MySqlDatabase implements MySqlDB, ITransactionalDB {
  [key: string]: unknown;

  private readonly pool: Pool;
  private transactionConnection?: PoolConnection;

  /**
   * Create the mysql2 pool using the resolved adapter configuration.
   * @param config - MySQL endpoint, credentials, TLS, and pool settings.
   */
  constructor(config: MySqlConfig) {
    this.pool = createPool({
      host: config.host,
      port: config.port,
      database: config.database,
      user: config.user,
      password: config.password,
      connectionLimit: config.connectionLimit,
      connectTimeout: config.connectTimeout,
      ssl: config.ssl,
      multipleStatements: true,
      waitForConnections: true,
    });
  }

  /**
   * Check database reachability without exposing connection errors as a health result.
   * @returns True when a simple query succeeds.
   */
  async checkConnection(): Promise<boolean> {
    try {
      await this.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  /** Execute a SQL statement using the transaction's pinned connection when present. */
  async query<T extends QueryResult = RowDataPacket[]>(sql: string, values?: QueryValues): Promise<[T, FieldPacket[]]> {
    if (this.transactionConnection) {
      return this.transactionConnection.query<T>(sql, values);
    }

    return this.pool.query<T>(sql, values);
  }

  /** Set the transaction isolation level on the connection held for the next transaction. */
  async setIsolationLevel(level: IsolationLevel | string): Promise<void> {
    const normalizedLevel = String(level).toUpperCase().replaceAll('_', ' ');

    if (!ISOLATION_LEVELS.has(normalizedLevel)) {
      throw new RangeError(`Unsupported MySQL transaction isolation level: ${level}`);
    }

    const connection = await this.getTransactionConnection();
    await connection.query(`SET TRANSACTION ISOLATION LEVEL ${normalizedLevel}`);
  }

  /** Begin a transaction and keep its pool connection until commit or rollback. */
  async beginTransaction(): Promise<void> {
    const connection = await this.getTransactionConnection();

    try {
      await connection.beginTransaction();
    } catch (error) {
      this.releaseTransactionConnection();
      throw error;
    }
  }

  /** Commit and release the pinned connection after a successful commit. */
  async commit(): Promise<void> {
    const connection = this.requireTransactionConnection();
    await connection.commit();
    this.releaseTransactionConnection();
  }

  /** Roll back and release the pinned connection, including after a failed commit. */
  async rollback(): Promise<void> {
    const connection = this.requireTransactionConnection();

    try {
      await connection.rollback();
      this.releaseTransactionConnection();
    } catch (error) {
      connection.destroy();
      this.transactionConnection = undefined;
      throw error;
    }
  }

  /** Close the underlying mysql2 pool. */
  async close(): Promise<void> {
    const connection = this.transactionConnection;

    try {
      if (connection) {
        await connection.rollback();
      }
    } catch (error) {
      connection?.destroy();
      this.transactionConnection = undefined;
      throw error;
    } finally {
      this.releaseTransactionConnection();
      await this.pool.end();
    }
  }

  private async getTransactionConnection(): Promise<PoolConnection> {
    if (this.transactionConnection) {
      return this.transactionConnection;
    }

    this.transactionConnection = await this.pool.getConnection();
    return this.transactionConnection;
  }

  private requireTransactionConnection(): PoolConnection {
    if (this.transactionConnection) {
      return this.transactionConnection;
    }

    throw new Error('No MySQL transaction is active.');
  }

  private releaseTransactionConnection(): void {
    this.transactionConnection?.release();
    this.transactionConnection = undefined;
  }
}
