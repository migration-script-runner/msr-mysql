# Changelog

This changelog follows [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/). Entries describe verified project changes; a version in `package.json` does not mean a release has been published. There is no released v1.0.0 entry yet.

## [Unreleased]

### Added

- MSR Core migration runner for MySQL using mysql2's Promise API, with MySQL connection configuration, schema-history table creation and validation, migration execution, and Core CLI support.
- Per-migration transaction handling that rolls back transactional DML and its history row together on failure when the migration contains no implicit-commit statement.
- Non-blocking logger warning for remote MySQL connections without TLS; TLS configuration remains optional.

### Changed

- Describe the current MySQL compatibility boundary and transaction limits in the [support matrix](SUPPORT-MATRIX.md); see the [user documentation](docs/README.md) for configuration and migration guidance.

See the [support matrix](SUPPORT-MATRIX.md) and [user documentation](docs/README.md) for current behavior and limits.
