# Getting started

MSR MySQL is the MySQL adapter for [Migration Script Runner Core](https://github.com/migration-script-runner/msr-core). The adapter's v1.0.0 database target is MySQL 8.4 LTS; the automated service test uses MySQL 8.4.13. MySQL 9.7 remains a research focus and MariaDB compatibility is unverified. See the [support matrix](../SUPPORT-MATRIX.md).

## Requirements

- Node.js `>=22.0.0`.
- MySQL 8.4 for the stated v1.0.0 target.
- A MySQL account with privileges limited to the schema changes the application's migrations need.

The package currently has version `1.0.0` in its manifest but is not published to npm. Once it is published, install it with:

```sh
npm install @migration-script-runner/mysql
```

For local development in this repository, use `npm ci`; the full isolated integration suite additionally needs Docker Engine and Docker Compose. See [contributing](../CONTRIBUTING.md).

## Create a runner

Keep credentials in environment variables or a secret manager. This example uses the library API and closes the pool even if migration execution fails:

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
    throw new Error('One or more migrations failed');
  }
} finally {
  await runner.close();
}
```

The default migration history table is `schema_version`. The adapter creates it when needed. A connection requires host, database, user, and password. TLS is optional. For a non-loopback host without TLS, the adapter writes a non-blocking warning through the configured Core logger; configure `MySqlConfig.ssl` and trusted certificate settings when encrypted transport is required. The warning does not block the connection. Details are in the [API reference](api-reference.md#mysqlconfig) and [support matrix](../SUPPORT-MATRIX.md#connection-and-credentials).

## Run with the CLI

After installing the published package, provide secrets through your deployment's environment/secret mechanism and run:

```sh
msr-mysql --host "$MYSQL_HOST" --database "$MYSQL_DATABASE" --user "$MYSQL_USER" migrate
```

The CLI reads `MYSQL_PASSWORD` from the environment and intentionally has no password flag. It also supports `MYSQL_HOST`, `MYSQL_DATABASE`, and `MYSQL_USER` as environment fallbacks. See the [CLI reference](cli.md).

## Transaction and recovery expectations

The adapter runs each migration in `PER_MIGRATION` mode with one commit attempt. Transactional DML on InnoDB can roll back if the migration fails before an implicit-commit statement. MySQL DDL may implicitly commit, so DDL or mixed DDL/DML work is not atomic as a whole. After a failure involving DDL, inspect and repair the database and history table before retrying. The adapter has no backup/restore service and does not coordinate concurrent runner processes. Read [writing migrations](writing-migrations.md#transactions-and-recovery) before production use.
