# API reference

The package is CommonJS and exports its public API from `@migration-script-runner/mysql`. TypeScript declarations ship with the package.

## Exports

| Export | Kind | Purpose |
| --- | --- | --- |
| `MySqlRunner` | Class | Core migration runner, async `getInstance(options)` factory, and `close()` method. |
| `MySqlRunnerOptions` | Type | Alias of Core `IRunnerOptions<MySqlDB, MySqlConfig>`. |
| `MySqlConfig` | Class | Core configuration plus MySQL endpoint, credentials, pool, TLS, and adapter defaults. |
| `MySqlDB` | Type | Migration-facing MySQL query and transaction database contract. |
| `MySqlHandler` | Class | Adapter's Core handler implementation. |
| `MySqlDatabase` | Class | mysql2-backed pool and transaction operations. |
| `MigrationRecordService` | Class | MySQL schema-history table and record operations. |

## `MySqlConfig`

| Property | Default | Notes |
| --- | --- | --- |
| `host` | `127.0.0.1` | MySQL server host. |
| `port` | `3306` | Integer from 1 through 65535. |
| `database` | empty | Required before connecting. |
| `user` | empty | Required before connecting. |
| `password` | empty | Required before connecting; keep it in a secret store. |
| `connectionLimit` | `10` | Positive integer for the mysql2 pool. |
| `connectTimeout` | `5000` | Positive integer milliseconds. |
| `ssl` | unset | Optional `mysql2/promise` pool TLS settings. |
| `folder` | Core default (`./migrations`) | Directory scanned for migration files. |
| `tableName` | `schema_version` | History table created by the adapter. |
| `transaction.mode` | `PER_MIGRATION` | The only accepted mode. |
| `transaction.retries` | `1` | One commit attempt; migration bodies are not replayed. |
| `rollbackStrategy` | `NONE` | No automatic `down()` or backup restore after `up()` failure. |
| `backupMode` | `MANUAL` | No adapter-managed backup/restore exists. |
| `locking.enabled` | `false` | No distributed migration lock is implemented. |
| `duplicateTimestampMode` | `ERROR` | Reject duplicate migration timestamps. |

The adapter validates unsupported transaction, retry, rollback, backup, or locking settings before opening a database connection. Do not change these values to request unimplemented behavior.

### TLS and remote connections

TLS is optional. Set `config.ssl` to mysql2 TLS options when you want the client to use TLS. If a non-loopback host has no TLS configured, the adapter emits a non-blocking warning through the Core logger. Loopback hosts do not emit this warning. The warning does not imply that the server requires TLS or that the client verified a certificate. Choose trusted certificate validation and server-side encryption requirements for your deployment.

## `MySqlRunner`

```ts
const runner = await MySqlRunner.getInstance({ config });
try {
  const result = await runner.migrate();
} finally {
  await runner.close();
}
```

The factory resolves Core config and connects before returning. `migrate(targetVersion?)` applies pending migrations; inherited Core methods include `list()`, `validate()`, and `down(targetVersion)`. The manual `down()` path executes migration-authored reverse scripts without the adapter's per-migration transaction wrapper. See the [CLI reference](cli.md) for command equivalents and the [migration guide](writing-migrations.md) for recovery limits.

## `MySqlDB`

`MySqlDB.query<T>(sql, values?)` returns a mysql2 Promise tuple `[result, fields]`. Optional `values` are bound to placeholders. The interface also exposes Core transaction methods and `close()`. Keep SQL migration code trusted; parameter binding is not a reason to construct SQL identifiers from untrusted input.

## Schema history

The adapter creates an InnoDB table with Core's required columns (`timestamp`, `name`, `username`, `started_at`, `finished_at`, `result`) and an optional 64-character checksum. `timestamp` is a unique primary key and preserves Core's numeric identity. For DDL commit limits and operational recovery, read [writing migrations](writing-migrations.md#transactions-and-recovery).
