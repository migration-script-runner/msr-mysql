# MSR MySQL

MSR MySQL is an early-stage project intended to provide a MySQL adapter for Migration Script Runner (MSR). MariaDB compatibility is an unverified goal; this repository does not currently establish or demonstrate it.

## Project status

This repository is an early development scaffold. It now has npm package metadata and build/lint tooling, but no adapter implementation or public adapter API yet. It has no unit or integration tests, documentation site, or CI workflows and is not ready for use.

## Development setup

Use Node.js 22 LTS for local development. The package runtime floor follows MSR Core (`>=22.0.0`); the current lint toolchain requires Node.js `>=22.13.0`.

```sh
npm ci
npm run build
npm run lint
npm run typecheck
```

There are no test scripts until the adapter and its test suites are added.

## Goals

- Develop an MSR adapter for MySQL.
- Investigate MariaDB compatibility; support has not been implemented or verified.

## Repository

[GitHub repository](https://github.com/migration-script-runner/msr-mysql)

## License

[MIT License with Commons Clause and Attribution Requirements](LICENSE)
