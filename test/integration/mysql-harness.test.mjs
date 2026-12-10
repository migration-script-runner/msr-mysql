import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, afterEach, before, beforeEach, test } from 'node:test';
import process from 'node:process';
import { URL } from 'node:url';
import mysql from 'mysql2/promise';

const databaseName = 'msr_mysql_integration_test';
let connection;

before(async () => {
  for (const name of [
    'MYSQL_HOST',
    'MYSQL_URL',
    'MYSQL_PASSWORD',
    'MYSQL_ROOT_PASSWORD',
    'MYSQL_DATABASE',
    'MYSQL_USER',
    'DATABASE_URL',
  ]) {
    assert.equal(process.env[name], undefined, `ambient ${name} must not be used by the test process`);
  }

  const port = Number(process.env.MSR_MYSQL_TEST_PORT);
  const password = process.env.MSR_MYSQL_TEST_PASSWORD;
  assert.ok(Number.isInteger(port) && port > 0 && port < 65536, 'the harness must supply its loopback port');
  assert.match(password ?? '', /^[a-f0-9]{64}$/, 'the harness must supply a fresh test-only password');

  connection = await mysql.createConnection({
    host: '127.0.0.1',
    port,
    user: databaseName,
    password,
    database: databaseName,
    connectTimeout: 5000,
    multipleStatements: false,
    // Safe only for this loopback-only service and one-use random test password.
    allowPublicKeyRetrieval: true,
  });

  const [versionRows] = await connection.query('SELECT VERSION() AS version');
  assert.match(String(versionRows[0].version), /^8\.4\.13(?:-|$)/, 'the harness must connect to MySQL 8.4.13');
  process.stdout.write(`Connected to MySQL ${versionRows[0].version} on the disposable loopback service.\n`);

});

beforeEach(async () => {
  const schema = readFileSync(new URL('./fixtures/schema.sql', import.meta.url), 'utf8');
  const seed = readFileSync(new URL('./fixtures/seed.sql', import.meta.url), 'utf8');
  await connection.query(schema);
  await connection.query(seed);
});

afterEach(async () => {
  if (!connection) {
    return;
  }

  await connection.query('DROP TABLE IF EXISTS integration_probe');
  const [remainingTables] = await connection.query(
    'SELECT COUNT(*) AS table_count FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = ?',
    ['integration_probe'],
  );
  assert.equal(Number(remainingTables[0].table_count), 0, 'fixture table cleanup must complete');
});

after(async () => {
  if (connection) {
    await connection.end();
  }
});

test('uses the disposable MySQL database and applies its integration fixture', async () => {
  const [databaseRows] = await connection.query('SELECT DATABASE() AS database_name');
  assert.equal(databaseRows[0].database_name, databaseName);

  const [migrationRows] = await connection.query(
    'SELECT migration_name FROM integration_probe ORDER BY migration_name',
  );
  assert.deepEqual(migrationRows.map((row) => row.migration_name), [
    '001-create-integration-probe',
    '002-seed-integration-probe',
  ]);
});
