# MSR MySQL

[![Coverage Status](https://coveralls.io/repos/github/migration-script-runner/msr-mysql/badge.svg?branch=main)](https://coveralls.io/github/migration-script-runner/msr-mysql?branch=main)

MSR MySQL is a MySQL adapter for Migration Script Runner (MSR). MariaDB compatibility is an unverified goal; this repository does not currently establish or demonstrate it.

## Project status

The MySQL runner, Core CLI, schema-history service, and mysql2 Promise API are implemented. The package metadata is version `1.0.0`, but the npm package has not been published. MySQL 8.4 LTS is the v1.0.0 support target; the automated integration suite tests the pinned MySQL 8.4.13 image. MySQL 9.7 is a research focus, not a support claim. MariaDB compatibility remains an unverified goal. See the [support matrix](SUPPORT-MATRIX.md) for the exact tested boundary.

The adapter currently supports one runner per database at a time. It has no adapter-managed backup or distributed migration lock. A per-migration transaction can roll back transactional DML on InnoDB when the migration contains no implicit-commit statement. MySQL DDL can implicitly commit, so DDL and mixed DDL/DML migrations are not atomic as a whole. Inspect and repair the database before retrying a migration that failed after DDL.

The adapter applies `PER_MIGRATION` transactions, one commit attempt, `RollbackStrategy.NONE`, `BackupMode.MANUAL`, and disabled locking by default. These settings are validated before connecting: requesting another transaction mode, retry count, backup/rollback strategy, or enabled locking fails fast because the corresponding behavior is not implemented here.

## Development setup

Use Node.js 22 or newer for local development. The package runtime floor follows MSR Core (`>=22.0.0`); CI tests Node.js 22, 24, and 26.

```sh
npm ci
npm run build
npm run lint
npm run typecheck
npm test
npm run test:coverage
```

`npm test` cleans and builds the package, runs lint and type checks, repository-script checks, TypeScript unit tests with Mocha/Chai, the isolated MySQL integration suite with Mocha/Chai, public API type tests, and package smoke tests. The adapter unit and integration test files are TypeScript; Node's built-in test runner is reserved for JavaScript repository-script checks.

`npm run test:coverage` runs the TypeScript unit and isolated integration suites under nyc 18 and writes LCOV to `coverage/lcov.info`. It also runs the complete build, lint, type checks, repository-script checks, public API type tests, and package smoke tests. The pre-commit hook runs `npm run test:coverage:strict`, so Docker Engine and Compose must be available locally. The strict local gate requires 100% line, statement, function, and branch coverage. Coverage counts compiled runtime JavaScript from `dist/`; test files, declarations, and type-only code are not counted. `MySqlDB` is excluded because it is an interface and emits no runtime code. Coverage artifacts are written to the ignored `coverage/` directory. GitHub Actions runs `npm run test:coverage`, uploads the LCOV report to Coveralls and as a seven-day artifact, and does not enforce a percentage threshold; reporting errors are non-blocking.

The separate `npm run test:integration` command requires Docker Engine and Docker Compose. It starts the pinned MySQL 8.4.13 service with test-only credentials, then runs the TypeScript/Mocha integration suite for connection, schema history, migration success, failed DML rollback, connection failure, listing, and validation before removing the container and volume. See [CONTRIBUTING.md](CONTRIBUTING.md) for manual start and stop commands.

## Using the adapter

The package is not yet published. Once installed from npm, configure a runner and close its pool when finished:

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
  if (!result.success) throw new Error('Migration failed');
} finally {
  await runner.close();
}
```

When TLS is unset for a non-loopback host, the adapter logs a non-blocking warning through the configured Core logger that network traffic may be unencrypted. Loopback hosts do not produce this warning. TLS remains optional; configure `config.ssl` with trusted certificate settings or require encrypted connections on the MySQL server when connecting remotely. The warning does not block the connection.

Migration scripts use Core's `IRunnableScript` contract. Keep migrations trusted, reviewable application code; mysql2 enables multiple statements so Core SQL migration files can execute. Do not build migration SQL from untrusted input. For the CLI, provide `MYSQL_PASSWORD` through the environment or a secret manager and run `msr-mysql migrate --host <host> --database <database> --user <user>`; never put a password in shell history or source control.

The adapter creates the configured schema-history table with Core's required columns. It stores the Core millisecond timestamps as `BIGINT UNSIGNED` to preserve their numeric values and stores the optional SHA-256 or MD5 checksum in a 64-character column.

## Documentation

- [Getting started](docs/getting-started.md)
- [Library usage](docs/library.md)
- [CLI reference](docs/cli.md)
- [API reference](docs/api-reference.md)
- [Writing migrations](docs/writing-migrations.md)
- [MySQL support matrix](SUPPORT-MATRIX.md)
- [Changelog](CHANGELOG.md)

## Goals

- Maintain an MSR adapter for MySQL.
- Investigate MariaDB compatibility; support has not been implemented or verified.

## Repository

[GitHub repository](https://github.com/migration-script-runner/msr-mysql)

## Contributing and community

- [Contributing guide](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)

## License

[MIT License with Commons Clause and Attribution Requirements](LICENSE)
