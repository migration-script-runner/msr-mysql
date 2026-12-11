# MSR MySQL

MSR MySQL is an early-stage project intended to provide a MySQL adapter for Migration Script Runner (MSR). MariaDB compatibility is an unverified goal; this repository does not currently establish or demonstrate it.

## Project status

This repository is an early development scaffold. Its only public TypeScript API is `MySqlRunnerOptions`, a type-only generic alias to Core v1.0 `IRunnerOptions` using Core's generic `IDB` and `Config` types. The package does not yet implement a MySQL connection, configuration, or runner and is not ready for use. It has a compile-time API test and an isolated MySQL 8.4 connection/fixture integration smoke test, but no adapter behavior tests, documentation site, or CI workflows.

## Development setup

Use Node.js 22 LTS for local development. The package runtime floor follows MSR Core (`>=22.0.0`); the current lint toolchain requires Node.js `>=22.13.0`.

```sh
npm ci
npm run build
npm run lint
npm run typecheck
npm test
```

`npm test` cleans and builds the public entry point, runs lint and type checks, compiles a focused compatibility type test through the package export, and checks the package metadata and packed files. Runtime unit and adapter migration tests will be added with the implementation.

The separate `npm run test:integration` command requires Docker Engine and Docker Compose. It starts a disposable MySQL 8.4 service, runs a connection and SQL-fixture smoke test, then removes the container and volume. See [CONTRIBUTING.md](CONTRIBUTING.md) for manual start and stop commands.

## Goals

- Develop an MSR adapter for MySQL.
- Investigate MariaDB compatibility; support has not been implemented or verified.

## Repository

[GitHub repository](https://github.com/migration-script-runner/msr-mysql)

## Contributing and community

- [Contributing guide](CONTRIBUTING.md)
- [Security policy](SECURITY.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)

## License

[MIT License with Commons Clause and Attribution Requirements](LICENSE)
