import { BackupMode, RollbackStrategy, TransactionMode, type ILogger } from '@migration-script-runner/core';
import { expect } from 'chai';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'mocha';
import { MySqlConfig, MySqlHandler, MySqlRunner } from '../../dist/index.js';
import { MySqlConfigLoader } from '../../dist/service/MySqlConfigLoader.js';
import { getPackageVersion } from '../../dist/util/packageVersion.js';

const packageMetadata = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as { version: string };

async function expectRejects(promise: Promise<unknown>, errorType: ErrorConstructor, message: string): Promise<void> {
  let rejection: unknown;
  try {
    await promise;
  } catch (error) {
    rejection = error;
  }
  expect(rejection).to.be.instanceOf(errorType);
  expect(rejection).to.have.property('message', message);
}

describe('MySqlHandler and MySqlRunner', () => {
  it('uses the standard adapter name and package version', () => {
    expect(MySqlHandler.prototype.getName.call({})).to.equal('MSR MySQL Runner');
    expect(getPackageVersion()).to.equal(packageMetadata.version);
    expect(MySqlHandler.prototype.getVersion.call({})).to.equal(packageMetadata.version);
  });

  it('rejects a loaded PER_BATCH mode before credential validation or network access', async () => {
    const directory = mkdtempSync(join(tmpdir(), 'msr-mysql-runner-config-'));
    const configFile = join(directory, 'mysql.config.json');
    writeFileSync(configFile, JSON.stringify({
      host: '',
      database: '',
      user: '',
      password: '',
      transaction: { mode: TransactionMode.PER_BATCH },
    }));

    const configLoader = new MySqlConfigLoader();
    const originalLoad = configLoader.load.bind(configLoader);
    configLoader.load = (overrides, options, defaults) => originalLoad(overrides, { ...options, configFile }, defaults);

    try {
      await expectRejects(
        MySqlRunner.getInstance({ configLoader }),
        Error,
        'MySQL supports only PER_MIGRATION transaction mode.',
      );
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it('warns through the configured logger for a remote host without TLS and excludes connection details', async () => {
    const logger = new CapturingLogger();

    for (const host of ['db.example.invalid', '192.0.2.123', '2001:db8::1']) {
      const config = createConnectionConfig();
      config.host = host;
      config.port = 1;
      config.connectTimeout = 5;

      await expectRejects(
        MySqlRunner.getInstance({ config, logger }),
        Error,
        `Could not connect to MySQL at ${host}:1/test_database.`,
      );
    }

    expect(logger.warnings).to.have.lengthOf(3);
    expect(logger.warnings[0]).to.include('network traffic may be unencrypted');
    for (const warning of logger.warnings) {
      expect(warning).not.to.include('db.example.invalid');
      expect(warning).not.to.include('192.0.2.123');
      expect(warning).not.to.include('2001:db8::1');
      expect(warning).not.to.include('test_database');
      expect(warning).not.to.include('test_user');
      expect(warning).not.to.include('test_password');
    }
  });

  it('does not warn for a remote host when TLS is configured', async () => {
    const config = createConnectionConfig();
    config.host = 'db.example.invalid';
    config.port = 1;
    config.connectTimeout = 5;
    config.ssl = {};
    const logger = new CapturingLogger();

    await expectRejects(
      MySqlHandler.connect(config, logger),
      Error,
      'Could not connect to MySQL at db.example.invalid:1/test_database.',
    );

    expect(logger.warnings).to.deep.equal([]);
  });

  it('does not warn for localhost or IPv4 and IPv6 loopback hosts', async () => {
    for (const host of ['localhost', 'mysql.localhost', '127.2.3.4', '::1']) {
      const config = createConnectionConfig();
      config.host = host;
      config.port = 1;
      config.connectTimeout = 5;
      const logger = new CapturingLogger();

      await expectRejects(
        MySqlHandler.connect(config, logger),
        Error,
        `Could not connect to MySQL at ${host}:1/test_database.`,
      );

      expect(logger.warnings, host).to.deep.equal([]);
    }
  });

  it('rejects malformed connection settings before opening a MySQL pool', async () => {
    const missingCredentials = new MySqlConfig();
    await expectRejects(
      MySqlHandler.connect(missingCredentials),
      TypeError,
      'MySQL host, database, user, and password are required.',
    );

    const invalidPort = createConnectionConfig();
    invalidPort.port = 65536;
    await expectRejects(
      MySqlHandler.connect(invalidPort),
      RangeError,
      'MySQL port must be an integer from 1 to 65535.',
    );

    const invalidConnectionLimit = createConnectionConfig();
    invalidConnectionLimit.connectionLimit = 0;
    await expectRejects(
      MySqlHandler.connect(invalidConnectionLimit),
      RangeError,
      'MySQL connectionLimit must be a positive integer.',
    );

    const invalidTimeout = createConnectionConfig();
    invalidTimeout.connectTimeout = 0;
    await expectRejects(
      MySqlHandler.connect(invalidTimeout),
      RangeError,
      'MySQL connectTimeout must be a positive integer.',
    );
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
});

function createConnectionConfig(): MySqlConfig {
  const config = new MySqlConfig();
  Object.assign(config, {
    database: 'test_database',
    user: 'test_user',
    password: 'test_password',
  });
  return config;
}

class CapturingLogger implements ILogger {
  readonly warnings: string[] = [];

  info(): void {}

  warn(message: string): void {
    this.warnings.push(message);
  }

  error(): void {}

  debug(): void {}

  log(): void {}
}
