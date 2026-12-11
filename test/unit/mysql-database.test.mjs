import assert from 'node:assert/strict';
import test from 'node:test';
import { MySqlConfig } from '../../dist/index.js';
import { MySqlDatabase } from '../../dist/service/MySqlDatabase.js';

test('pins one connection for isolation, transactional queries, and commit', async () => {
  const { database, events } = createDatabase();

  await database.setIsolationLevel('read_committed');
  await database.beginTransaction();
  await database.query('SELECT 1');
  await database.commit();

  assert.deepEqual(events.filter(({ operation }) => operation === 'getConnection').length, 1);
  assert.deepEqual(events.filter(({ operation }) => operation === 'connection.query').map(({ sql }) => sql), [
    'SET TRANSACTION ISOLATION LEVEL READ COMMITTED',
    'SELECT 1',
  ]);
  assert.equal(events.some(({ operation }) => operation === 'pool.query'), false);
  assert.equal(events.filter(({ operation }) => operation === 'release').length, 1);
});

test('rejects unsupported isolation before acquiring a connection', async () => {
  const { database, events } = createDatabase();

  await assert.rejects(
    database.setIsolationLevel('READ_COMMITTED_UNSAFE'),
    (error) => error instanceof RangeError
      && error.message === 'Unsupported MySQL transaction isolation level: READ_COMMITTED_UNSAFE'
  );
  assert.equal(events.some(({ operation }) => operation === 'getConnection'), false);
});

test('releases the connection when starting a transaction fails', async () => {
  const beginError = new Error('begin failed');
  const { database, events } = createDatabase({ beginError });

  await assert.rejects(database.beginTransaction(), beginError);
  assert.equal(events.filter(({ operation }) => operation === 'release').length, 1);
  await assert.rejects(database.commit(), /No MySQL transaction is active/);
});

test('keeps a failed-commit connection pinned for rollback and releases it afterward', async () => {
  const commitError = new Error('commit failed');
  const { database, events } = createDatabase({ commitError });
  await database.beginTransaction();

  await assert.rejects(database.commit(), commitError);
  assert.equal(events.filter(({ operation }) => operation === 'release').length, 0);
  await database.rollback();
  assert.equal(events.filter(({ operation }) => operation === 'rollback').length, 1);
  assert.equal(events.filter(({ operation }) => operation === 'release').length, 1);
  await assert.rejects(database.commit(), /No MySQL transaction is active/);
});

test('destroys and clears a connection when rollback fails', async () => {
  const rollbackError = new Error('rollback failed');
  const { database, events } = createDatabase({ rollbackError });
  await database.beginTransaction();

  await assert.rejects(database.rollback(), rollbackError);
  assert.equal(events.filter(({ operation }) => operation === 'destroy').length, 1);
  assert.equal(events.filter(({ operation }) => operation === 'release').length, 0);
  await assert.rejects(database.commit(), /No MySQL transaction is active/);
});

test('close rolls back and releases an active connection before ending the pool', async () => {
  const { database, events } = createDatabase();
  await database.beginTransaction();

  await database.close();

  assert.equal(events.filter(({ operation }) => operation === 'rollback').length, 1);
  assert.equal(events.filter(({ operation }) => operation === 'release').length, 1);
  assert.equal(events.filter(({ operation }) => operation === 'pool.end').length, 1);
});

test('close destroys a connection after rollback failure and still ends the pool', async () => {
  const rollbackError = new Error('shutdown rollback failed');
  const { database, events } = createDatabase({ rollbackError });
  await database.beginTransaction();

  await assert.rejects(database.close(), rollbackError);

  assert.equal(events.filter(({ operation }) => operation === 'destroy').length, 1);
  assert.equal(events.filter(({ operation }) => operation === 'release').length, 0);
  assert.equal(events.filter(({ operation }) => operation === 'pool.end').length, 1);
});

test('close ends an idle pool without acquiring a connection', async () => {
  const { database, events } = createDatabase();

  await database.close();

  assert.equal(events.some(({ operation }) => operation === 'getConnection'), false);
  assert.equal(events.filter(({ operation }) => operation === 'pool.end').length, 1);
});

test('surfaces failure to acquire a transaction connection', async () => {
  const acquireError = new Error('pool unavailable');
  const { database } = createDatabase({ acquireError });

  await assert.rejects(database.beginTransaction(), acquireError);
});

function createDatabase({ acquireError, beginError, commitError, rollbackError } = {}) {
  const events = [];
  const connection = {
    async query(sql) {
      events.push({ operation: 'connection.query', sql });
      return [{}, []];
    },
    async beginTransaction() {
      events.push({ operation: 'begin' });
      if (beginError) throw beginError;
    },
    async commit() {
      events.push({ operation: 'commit' });
      if (commitError) throw commitError;
    },
    async rollback() {
      events.push({ operation: 'rollback' });
      if (rollbackError) throw rollbackError;
    },
    release() {
      events.push({ operation: 'release' });
    },
    destroy() {
      events.push({ operation: 'destroy' });
    },
  };
  const pool = {
    async query(sql) {
      events.push({ operation: 'pool.query', sql });
      return [{}, []];
    },
    async getConnection() {
      events.push({ operation: 'getConnection' });
      if (acquireError) throw acquireError;
      return connection;
    },
    async end() {
      events.push({ operation: 'pool.end' });
    },
  };
  const database = new MySqlDatabase(new MySqlConfig());
  Object.defineProperty(database, 'pool', { value: pool });
  return { database, events };
}
