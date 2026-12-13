# MySQL support matrix

**Verified:** 2026-12-13. This matrix describes the current adapter target and the exact evidence available in this repository. `package.json` reports version `1.0.0`; the package has not been published and no v1.0.0 release/tag exists yet.

## Database and runtime matrix

| Component | v1.0.0 position | Evidence and limit |
| --- | --- | --- |
| MySQL 8.4 LTS | Required release support target. | CI and the isolated adapter integration suite use the official MySQL `8.4.13` image pinned by digest `sha256:32e5836cf9530d670b55a27114f647c7d6bca27efacb87b47f83b41e7362c378`. This proves the tested patch and test paths; it is not a claim that every 8.4 patch has been tested. |
| MySQL 9.7 LTS | Research focus only; not part of the v1.0.0 support claim. | The repository has no 9.7 adapter integration result. |
| MariaDB | Desired compatibility goal; unverified and unsupported as a release claim. | CI and integration tests use MySQL. mysql2's Promise API alone does not establish MariaDB server compatibility. |
| Node.js | Package engine floor `>=22.0.0`; CI tests 22.x, 24.x, and 26.x. | The floor follows the current MSR Core dependency. See [CI](.github/workflows/ci.yml). Reassess the floor before release if Core's requirement or supported Node lifecycle changes. |
| MSR Core | Package range `^1.0.0`; lockfile resolves Core 1.0.0. | The adapter implements the Core 1.0 runner and schema-history contracts. |
| Driver | `mysql2` 3.x Promise API; package range `^3.26.4`, lockfile resolves `3.26.4`. | The tested driver version is fixed by `package-lock.json`; this is not a promise for every future 3.x release. |

The database target is MySQL 8.4 LTS. The concrete automated server evidence in this repository is MySQL 8.4.13. Do not extend that evidence to MySQL 9.7, MariaDB, or every server patch without adding and passing the corresponding adapter tests.

## Connection and credentials

`MySqlConfig` accepts `host`, `port`, `database`, `user`, and `password`; defaults are host `127.0.0.1` and port `3306`. Credentials are required. Keep passwords in the host application's secret manager or environment, never source control or command history. The CLI reads `MYSQL_PASSWORD`; it has no password flag. CLI flags override the `MYSQL_HOST`, `MYSQL_DATABASE`, and `MYSQL_USER` environment fallbacks.

TLS is optional. Supply mysql2's TLS options through `MySqlConfig.ssl` when needed. When the host is non-loopback and TLS is unset, the adapter emits a non-blocking warning through the configured MSR logger; it does not log credentials or the full connection string. The warning does not verify server identity or force encryption. Configure trusted certificate verification and/or require encrypted connections on the server according to the deployment's security policy.

## Migration history and SQL behavior

- Core discovers migration filenames with a 12-digit numeric timestamp, such as `V202612130001_create_widgets.up.sql`. The timestamp is the migration identity and determines ascending execution order. Duplicate timestamps are rejected by the adapter's default configuration.
- The adapter creates an InnoDB `schema_version` table (or the configured table name) with Core metadata columns: `timestamp`, `name`, `username`, `started_at`, `finished_at`, `result`, and optional `checksum`. Numeric timestamps are stored as `BIGINT UNSIGNED`; checksums use `CHAR(64)`.
- `PER_MIGRATION` is the only accepted transaction mode. Migration queries and the history write share a pinned connection. One commit attempt is configured; the migration body is not automatically replayed.
- A failed migration's transactional DML can roll back on InnoDB when it contains no statement that implicitly commits. MySQL DDL statements can implicitly commit. A DDL or mixed DDL/DML migration is not atomic as a whole, and schema changes may remain without a corresponding history row. Inspect and repair database state before retrying.
- `RollbackStrategy.NONE` means automatic failure handling does not call migration `down()` or restore a backup. The CLI's explicit `down <targetVersion>` command is a separate manual operation and requires the relevant migrations to define reversible `down()` behavior (SQL migrations use matching `.down.sql` files). Core executes these `down()` scripts without the adapter's per-migration transaction wrapper; treat this as operator-controlled SQL, not a substitute for a tested backup or an atomic DDL rollback.
- No adapter-managed backup/restore or distributed migration lock is implemented. Run one migration process per database at a time. Lock renewal is a future Core goal and is not an adapter v1.0.0 blocker.

## Test evidence

The isolated integration harness runs the MySQL 8.4.13 container with a per-run project, network, volume, random test-only credentials, and a host port bound to loopback. It exercises connection checking, migration data/history, repeat-run idempotency, and failed transactional DML rollback. It rejects ambient database settings and does not fall back to an external server. Run it with `npm run test:integration`; Docker Engine and Docker Compose are required. See [contributing and local test setup](CONTRIBUTING.md#isolated-mysql-integration-environment).

## References

- [MySQL 8.4 release model](https://dev.mysql.com/doc/refman/8.4/en/mysql-releases.html)
- [MySQL implicit commits](https://dev.mysql.com/doc/refman/8.4/en/implicit-commit.html)
- [InnoDB commit and rollback](https://dev.mysql.com/doc/refman/8.4/en/innodb-autocommit-commit-rollback.html)
- [MySQL encrypted connections](https://dev.mysql.com/doc/refman/8.4/en/using-encrypted-connections.html)
- [MySQL nontransactional table rollback limits](https://dev.mysql.com/doc/refman/8.4/en/nontransactional-tables.html)
- [Node.js release schedule](https://github.com/nodejs/Release)
- [mysql2 Promise API documentation](https://sidorares.github.io/node-mysql2/docs/documentation)
- [MSR Core package metadata](https://github.com/migration-script-runner/msr-core/blob/master/package.json)
