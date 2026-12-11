import type { ITransactionalDB } from '@migration-script-runner/core';
import type { FieldPacket, QueryResult, QueryValues, RowDataPacket } from 'mysql2/promise';

/** MySQL-specific database operations exposed to migration scripts. */
export interface MySqlDB extends ITransactionalDB {
  /**
   * Execute a SQL statement through mysql2's Promise API.
   *
   * Parameters are bound by mysql2. Migration files are trusted application code;
   * applications must not build SQL from untrusted input.
   *
   * @param sql - SQL statement to execute.
   * @param values - Optional values bound to placeholders.
   * @returns Driver result packet and field metadata.
   */
  query<T extends QueryResult = RowDataPacket[]>(sql: string, values?: QueryValues): Promise<[T, FieldPacket[]]>;

  /** Close the adapter's connection pool. */
  close(): Promise<void>;
}
