import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { URL } from 'node:url';
import { TransactionMode } from '@migration-script-runner/core';
import { MySqlHandler, MySqlRunner } from '../../dist/index.js';
import { MySqlConfigLoader } from '../../dist/service/MySqlConfigLoader.js';
import { getPackageVersion } from '../../dist/util/packageVersion.js';

const packageMetadata = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

test('handler uses the standard adapter name and package version', () => {
  assert.equal(MySqlHandler.prototype.getName.call({}), 'MSR MySQL Runner');
  assert.equal(getPackageVersion(), packageMetadata.version);
  assert.equal(MySqlHandler.prototype.getVersion.call({}), packageMetadata.version);
});

test('runner rejects loaded PER_BATCH mode before credential validation or network access', async () => {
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
  configLoader.load = (overrides, options, defaults) => {
    return originalLoad(overrides, { ...options, configFile }, defaults);
  };

  try {
    await assert.rejects(
      MySqlRunner.getInstance({ configLoader }),
      (error) => error instanceof Error
        && error.message === 'MySQL supports only PER_MIGRATION transaction mode.'
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
