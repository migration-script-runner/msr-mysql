import { BlockList, isIP } from 'node:net';
import { ConsoleLogger, LevelAwareLogger, type IDatabaseMigrationHandler, type ILogger } from '@migration-script-runner/core';
import type { MySqlDB } from '../interface/MySqlDB';
import type { MySqlConfig } from '../model/MySqlConfig';
import { MigrationRecordService } from './MigrationRecordService';
import { MySqlDatabase } from './MySqlDatabase';
import { getPackageVersion } from '../util/packageVersion';

const LOOPBACK_ADDRESSES = new BlockList();
LOOPBACK_ADDRESSES.addSubnet('127.0.0.0', 8, 'ipv4');
LOOPBACK_ADDRESSES.addAddress('::1', 'ipv6');

const REMOTE_TLS_WARNING =
  'MySQL TLS is not configured for a non-loopback host; network traffic may be unencrypted. Configure MySqlConfig.ssl or require encrypted connections on the server.';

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
   * @param logger - Optional logger used for connection security warnings.
   * @returns A handler ready for Core runner construction.
   * @throws Error when required connection settings are missing or MySQL is unreachable.
   */
  static async connect(config: MySqlConfig, baseLogger?: ILogger): Promise<MySqlHandler> {
    config.validateAdapterOptions();
    validateConnectionConfig(config);
    warnIfRemoteTlsIsUnset(config, new LevelAwareLogger(baseLogger ?? new ConsoleLogger(), config.logLevel));
    const db = new MySqlDatabase(config);

    if (await db.checkConnection()) {
      return new MySqlHandler(db, config);
    }

    await db.close();
    throw new Error(`Could not connect to MySQL at ${config.host}:${config.port}/${config.database}.`);
  }

  /** Return the adapter's display name. */
  getName(): string {
    return 'MSR MySQL Runner';
  }

  /** Return the adapter package version. */
  getVersion(): string {
    return getPackageVersion();
  }
}

function warnIfRemoteTlsIsUnset(config: MySqlConfig, logger: ILogger): void {
  if (!config.ssl && !isLoopbackHost(config.host)) {
    logger.warn(REMOTE_TLS_WARNING);
  }
}

function isLoopbackHost(host: string): boolean {
  const normalizedHost = host.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');

  if (normalizedHost === 'localhost' || normalizedHost.endsWith('.localhost')) {
    return true;
  }

  const addressFamily = isIP(normalizedHost);
  if (addressFamily === 4) {
    return LOOPBACK_ADDRESSES.check(normalizedHost, 'ipv4');
  }
  if (addressFamily === 6) {
    return LOOPBACK_ADDRESSES.check(normalizedHost, 'ipv6');
  }

  return false;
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
