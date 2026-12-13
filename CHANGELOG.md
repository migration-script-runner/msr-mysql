# Changelog

Changes are recorded here as they are prepared. A package version in `package.json` does not mean it has been published or released. There is no released v1.0.0 entry yet.

## Unreleased

- Add the initial MSR Core migration runner for MySQL using mysql2's Promise API.
- Add MySQL connection configuration, schema-history table creation and validation, migration execution, migration listing/validation, and explicit rollback through migration `down()` scripts.
- Add an isolated MySQL 8.4.13 integration harness covering connection checks, migration data and history, repeat-run idempotency, and transactional DML rollback.
- Define MySQL 8.4 LTS as the v1.0.0 database target. Keep MySQL 9.7 as research and MariaDB compatibility unverified.
- Add a warning for non-loopback MySQL connections without configured TLS; TLS remains optional.
- Add CI coverage reporting, production dependency auditing, PR title validation, and tag-triggered npm provenance publishing automation. No package has been published by this work.

See the [support matrix](SUPPORT-MATRIX.md) and [user documentation](docs/README.md) for current behavior and limits.
