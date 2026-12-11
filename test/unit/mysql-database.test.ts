import { expect } from 'chai';
import { describe, it } from 'mocha';
import { MySqlConfig, MySqlDatabase as PublicMySqlDatabase } from '../../dist/index.js';
import { MySqlDatabase } from '../../dist/service/MySqlDatabase.js';

interface DatabaseEvent {
  operation: string;
  sql?: string;
}

interface DatabaseOptions {
  acquireError?: Error;
  beginError?: Error;
  commitError?: Error;
  rollbackError?: Error;
}

async function expectRejects(promise: Promise<unknown>, message: string | RegExp, errorType: ErrorConstructor = Error): Promise<void> {
  let rejection: unknown;
  try {
    await promise;
  } catch (error) {
    rejection = error;
  }
  expect(rejection).to.be.instanceOf(errorType);
  if (typeof message === 'string') {
    expect(rejection).to.have.property('message', message);
  } else {
    expect(rejection).to.have.property('message').that.matches(message);
  }
}

describe('MySqlDatabase transaction lifecycle', () => {
  it('exposes the database implementation from the public entrypoint', () => {
    expect(PublicMySqlDatabase).to.equal(MySqlDatabase);
  });

  it('pins one connection for isolation, transactional queries, and commit', async () => {
    const { database, events } = createDatabase();

    await database.setIsolationLevel('read_committed');
    await database.beginTransaction();
    await database.query('SELECT 1');
    await database.commit();

    expect(events.filter(({ operation }) => operation === 'getConnection')).to.have.lengthOf(1);
    expect(events.filter(({ operation }) => operation === 'connection.query').map(({ sql }) => sql)).to.deep.equal([
      'SET TRANSACTION ISOLATION LEVEL READ COMMITTED',
      'SELECT 1',
    ]);
    expect(events.some(({ operation }) => operation === 'pool.query')).to.equal(false);
    expect(events.filter(({ operation }) => operation === 'release')).to.have.lengthOf(1);
  });

  it('rejects unsupported isolation before acquiring a connection', async () => {
    const { database, events } = createDatabase();

    await expectRejects(
      database.setIsolationLevel('READ_COMMITTED_UNSAFE'),
      'Unsupported MySQL transaction isolation level: READ_COMMITTED_UNSAFE',
      RangeError,
    );
    expect(events.some(({ operation }) => operation === 'getConnection')).to.equal(false);
  });

  it('releases the connection when starting a transaction fails', async () => {
    const beginError = new Error('begin failed');
    const { database, events } = createDatabase({ beginError });

    await expectRejects(database.beginTransaction(), 'begin failed');
    expect(events.filter(({ operation }) => operation === 'release')).to.have.lengthOf(1);
    await expectRejects(database.commit(), /No MySQL transaction is active/);
  });

  it('keeps a failed-commit connection pinned for rollback and releases it afterward', async () => {
    const { database, events } = createDatabase({ commitError: new Error('commit failed') });
    await database.beginTransaction();

    await expectRejects(database.commit(), 'commit failed');
    expect(events.filter(({ operation }) => operation === 'release')).to.have.lengthOf(0);
    await database.rollback();
    expect(events.filter(({ operation }) => operation === 'rollback')).to.have.lengthOf(1);
    expect(events.filter(({ operation }) => operation === 'release')).to.have.lengthOf(1);
    await expectRejects(database.commit(), /No MySQL transaction is active/);
  });

  it('destroys and clears a connection when rollback fails', async () => {
    const { database, events } = createDatabase({ rollbackError: new Error('rollback failed') });
    await database.beginTransaction();

    await expectRejects(database.rollback(), 'rollback failed');
    expect(events.filter(({ operation }) => operation === 'destroy')).to.have.lengthOf(1);
    expect(events.filter(({ operation }) => operation === 'release')).to.have.lengthOf(0);
    await expectRejects(database.commit(), /No MySQL transaction is active/);
  });

  it('rolls back and releases an active connection before ending the pool', async () => {
    const { database, events } = createDatabase();
    await database.beginTransaction();

    await database.close();

    expect(events.filter(({ operation }) => operation === 'rollback')).to.have.lengthOf(1);
    expect(events.filter(({ operation }) => operation === 'release')).to.have.lengthOf(1);
    expect(events.filter(({ operation }) => operation === 'pool.end')).to.have.lengthOf(1);
  });

  it('destroys a connection after rollback failure and still ends the pool', async () => {
    const rollbackError = new Error('shutdown rollback failed');
    const { database, events } = createDatabase({ rollbackError });
    await database.beginTransaction();

    await expectRejects(database.close(), 'shutdown rollback failed');

    expect(events.filter(({ operation }) => operation === 'destroy')).to.have.lengthOf(1);
    expect(events.filter(({ operation }) => operation === 'release')).to.have.lengthOf(0);
    expect(events.filter(({ operation }) => operation === 'pool.end')).to.have.lengthOf(1);
  });

  it('ends an idle pool without acquiring a connection', async () => {
    const { database, events } = createDatabase();

    await database.close();

    expect(events.some(({ operation }) => operation === 'getConnection')).to.equal(false);
    expect(events.filter(({ operation }) => operation === 'pool.end')).to.have.lengthOf(1);
  });

  it('surfaces failure to acquire a transaction connection', async () => {
    const { database } = createDatabase({ acquireError: new Error('pool unavailable') });

    await expectRejects(database.beginTransaction(), 'pool unavailable');
  });
});

function createDatabase(options: DatabaseOptions = {}): { database: MySqlDatabase; events: DatabaseEvent[] } {
  const events: DatabaseEvent[] = [];
  const connection = {
    async query(sql: string) {
      events.push({ operation: 'connection.query', sql });
      return [{}, []] as const;
    },
    async beginTransaction() {
      events.push({ operation: 'begin' });
      if (options.beginError) throw options.beginError;
    },
    async commit() {
      events.push({ operation: 'commit' });
      if (options.commitError) throw options.commitError;
    },
    async rollback() {
      events.push({ operation: 'rollback' });
      if (options.rollbackError) throw options.rollbackError;
    },
    release() {
      events.push({ operation: 'release' });
    },
    destroy() {
      events.push({ operation: 'destroy' });
    },
  };
  const pool = {
    async query(sql: string) {
      events.push({ operation: 'pool.query', sql });
      return [{}, []] as const;
    },
    async getConnection() {
      events.push({ operation: 'getConnection' });
      if (options.acquireError) throw options.acquireError;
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
