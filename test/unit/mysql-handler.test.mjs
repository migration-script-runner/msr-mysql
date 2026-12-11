import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { URL } from 'node:url';
import { BackupMode, TransactionMode } from '@migration-script-runner/core';
import { MySqlHandler, MySqlRunner } from '../../dist/index.js';
import { MySqlConfigLoader } from '../../dist/service/MySqlConfigLoader.js';
import { getPackageVersion } from '../../dist/util/packageVersion.js';

const packageMetadata = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

test('handler version follows package.json', async () => {
  assert.equal(getPackageVersion(), packageMetadata.version);
  assert.equal(MySqlHandler.prototype.getVersion.call({}), packageMetadata.version);
});

test('runner rejects unsupported loaded Core settings before attempting MySQL connection', async () => {
  const configLoader = new MySqlConfigLoader();
  const originalLoad = configLoader.load.bind(configLoader);
  configLoader.load = (...args) => {
    const config = originalLoad(...args);
    config.transaction.mode = TransactionMode.NONE;
    config.backupMode = BackupMode.FULL;
    return config;
  };

  await assert.rejects(
    MySqlRunner.getInstance({ configLoader }),
    (error) => error instanceof Error
      && error.message === 'MySQL supports only PER_MIGRATION transaction mode.'
  );
});
