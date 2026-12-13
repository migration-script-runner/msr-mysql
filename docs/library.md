# Library usage

`MySqlRunner` is the package's MSR Core runner. Its asynchronous factory reads the supplied configuration and establishes the connection before it returns. Always close the runner to end its mysql2 pool.

```ts
import { MySqlConfig, MySqlRunner } from '@migration-script-runner/mysql';

const config = new MySqlConfig();
config.host = process.env.MYSQL_HOST ?? config.host;
config.database = process.env.MYSQL_DATABASE ?? '';
config.user = process.env.MYSQL_USER ?? '';
config.password = process.env.MYSQL_PASSWORD ?? '';
config.folder = './migrations';

const runner = await MySqlRunner.getInstance({ config });
try {
  const result = await runner.migrate();
  if (!result.success) {
    throw new Error('Migration execution reported a failure');
  }
} finally {
  await runner.close();
}
```

`MySqlRunnerOptions` is the exported type for runner options. Core options such as logging and hooks can be supplied through that type; use the installed Core declarations for the exact Core option surface. `MySqlConfig` extends Core's `Config` and adds the MySQL connection and pool settings described in the [API reference](api-reference.md#mysqlconfig).

## Pass a logger

The adapter uses the logger supplied to the Core runner for its remote-without-TLS warning. The message is fixed and does not include credentials or a full connection string. If no logger is supplied, the adapter falls back to Core's console logger, wrapped with the configured log level. TLS is optional; see [connection security](api-reference.md#tls-and-remote-connections).

## Keep runner lifetimes bounded

Create the runner at a point where the application can await initialization and ensure `close()` runs during shutdown. The adapter supports one migration runner per database at a time; it does not provide a distributed lock. Do not run migration tasks concurrently against the same database.

The adapter applies one transaction per migration. Its automatic failure rollback strategy is `NONE`, and it provides no backup/restore service. This does not remove transactional DML rollback on InnoDB; it means Core will not automatically invoke `down()` or restore a backup after a failed `up()`. MySQL DDL implicit commits limit transaction rollback. See [writing migrations](writing-migrations.md#transactions-and-recovery).
