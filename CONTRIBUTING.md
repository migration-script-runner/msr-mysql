# Contributing to MSR MySQL

Thanks for your interest in contributing. Use GitHub issues and pull requests for project work. Do not include private contact details or secrets in public contributions.

## Current development setup

The package implements its initial MySQL runner, schema-history service, and Core CLI. Use Node.js 22 or newer for development and install dependencies from the lockfile:

```sh
npm ci
npm test
```

Unit and adapter integration tests are TypeScript suites using Mocha 12 and Chai 4. Repository-script checks and package smoke tests remain JavaScript tests on Node's built-in test runner. `npm test` performs a clean TypeScript build, lint, type checking, repository-script checks, unit tests, the isolated MySQL integration suite, public API type tests, and package smoke tests. Individual commands are available as `npm run build`, `npm run lint`, `npm run typecheck`, `npm run test:scripts`, `npm run test:unit`, `npm run test:integration`, `npm run test:types`, and `npm run test:package`.

`npm run test:coverage` runs the TypeScript unit and isolated integration suites under nyc 18 and writes `coverage/lcov.info`; it also performs the build, lint, type checks, repository-script checks, public API type tests, and package smoke tests. The report command does not enforce a percentage threshold. Coverage counts compiled runtime JavaScript from `dist/`, excluding tests and type-only code. `npm run test:coverage:strict` applies the local 100% lines, statements, functions, and branches gate. The pre-commit hook runs that strict script, including build, typecheck, lint, unit tests, and isolated MySQL integration tests.

## Isolated MySQL integration environment

The integration harness uses the [official `mysql:8.4.13` image](https://hub.docker.com/_/mysql), pinned by digest `sha256:32e5836cf9530d670b55a27114f647c7d6bca27efacb87b47f83b41e7362c378`, with a per-run Compose project, isolated network and volume, and a randomly assigned host port bound only to `127.0.0.1`. It generates fresh random database and root passwords; the test process receives only the port and test-user password it needs. It ignores ambient `MYSQL_*`/`DATABASE_URL` settings, rejects non-local Docker contexts, and never falls back to a configured server. The test client permits MySQL's default public-key retrieval only for this loopback connection with its one-use random password; do not copy that setting into remote or production configuration. Each automated run removes its container, network, volume, and temporary credential file after successful teardown. If teardown fails, it keeps the temporary credentials and prints the Compose project, directory, and recovery command. Parallel `npm run test:integration` runs use separate project names, ports, credentials, and volumes.

Run the automated MySQL adapter integration tests with Docker Engine and Docker Compose that supports [`docker compose up --wait`](https://docs.docker.com/reference/cli/docker/compose/up/):

```sh
npm run test:integration
```

To inspect the disposable database manually, start it and then stop it when finished:

```sh
npm run integration:up
npm run integration:down
```

The manual environment permits one active stack per checkout. The generated `.msr-mysql-integration.env` file contains only one-use test passwords, is ignored by Git, and is removed by the down command after successful cleanup. If you need to connect a local MySQL client, use the loopback port printed by `integration:up` and the generated values in that file; do not reuse or share them. Each test starts with a freshly applied fixture and drops its table afterward; the automated command also removes the isolated volume. The integration suite checks MySQL 8.4.13 through the adapter runner and its connection-check path, verifies real migration data and schema-history fields, proves that a second run is a no-op, and checks rollback of failed transactional DML. CLI/config tests and connection-failure coverage remain in the suite. It does not claim that MySQL DDL is rolled back or establish MariaDB compatibility.

## Adapter behavior and limits

`MySqlConfig` defaults to Core's per-migration transaction mode, one commit attempt, no Core rollback strategy, duplicate-timestamp errors, and disabled locking. `MySqlDatabase` pins one pool connection from transaction start through migration queries and schema-history writes, then releases it after commit or rollback. This allows transactional DML and the corresponding history row to roll back together on InnoDB. MySQL DDL statements can implicitly commit; failed DDL or history writes after DDL can therefore leave schema changes without a history row. Inspect and repair that state before retrying.

The adapter does not provide backup/restore or locking. Its CLI omits the corresponding Core commands and options. Run only one migration runner against a database at a time; concurrent processes are not coordinated. MariaDB compatibility and MySQL 9.7 support are not claimed. Keep credentials in host environment/secret management. `MYSQL_PASSWORD` is read by the CLI, while host, database, and user can come from `MYSQL_HOST`, `MYSQL_DATABASE`, and `MYSQL_USER` or their CLI flags. Prefer CLI flags only for non-secret values.

## Continuous integration and publishing

The [CI workflow](.github/workflows/ci.yml) runs `npm ci` and `npm run test:coverage` on pull requests and pushes to `main`, using Node.js 22, 24, and 26. It runs the isolated MySQL integration suite and generates `coverage/lcov.info` without a percentage gate. CI uploads the LCOV file as a seven-day artifact and attempts Coveralls reporting with the built-in GitHub token; reporting errors do not fail the test job. The [security workflow](.github/workflows/security.yml) audits production dependencies on these events and weekly. The [PR validation workflow](.github/workflows/pr-validation.yml) requires titles in the `#<issue number>: <imperative title>` format. Workflows use read-only repository permissions for validation; integration credentials are generated locally for each disposable test run.

There is no documentation site or docs build/link-check tool in this repository yet, so no docs workflow is configured. The [npm publishing workflow](.github/workflows/npm-publish.yml) is tag-triggered, accepts only a `v<package version>` tag on a commit reachable from `main`, runs the release test matrix, and publishes with npm trusted publishing/provenance. Before publishing, a maintainer must configure the npm trusted publisher for this repository and workflow filename. No long-lived npm token is used.

## Issues and pull requests

- Search existing issues before opening a new one. Describe the expected behavior and relevant context without posting credentials or other sensitive information.
- Keep each pull request focused. Include relevant tests and documentation updates, and summarize the changes and validation in the pull request description.
- Use a pull request title in the format `#<issue number>: <imperative title>` and link the issue through GitHub's Development relationship.
- Use commit messages in the format `#<issue number>: <imperative title>`, followed by a short body explaining what changed and why.
- Do not include personal email addresses or `Co-Authored-By` attribution in project commits or documentation.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). For security concerns, follow [SECURITY.md](SECURITY.md); do not disclose vulnerability details publicly.
