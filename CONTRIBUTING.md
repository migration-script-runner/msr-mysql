# Contributing to MSR MySQL

Thanks for your interest in contributing. Use GitHub issues and pull requests for project work. Do not include private contact details or secrets in public contributions.

## Current development setup

The package currently exposes a Core-compatible TypeScript options type; it does not yet provide an adapter connection or runner. Use Node.js 22.13 or newer for development and install dependencies from the lockfile:

```sh
npm ci
npm test
```

`npm test` performs a clean TypeScript build, lint, type checking, public API type tests, and package smoke tests. The individual commands are also available as `npm run build`, `npm run lint`, `npm run typecheck`, `npm run test:types`, and `npm run test:package`.

## Isolated MySQL integration environment

The integration harness uses the [official `mysql:8.4.13` image](https://hub.docker.com/_/mysql), pinned by digest `sha256:32e5836cf9530d670b55a27114f647c7d6bca27efacb87b47f83b41e7362c378`, with a per-run Compose project, isolated network and volume, and a randomly assigned host port bound only to `127.0.0.1`. It generates fresh random database and root passwords; the test process receives only the port and test-user password it needs. It ignores ambient `MYSQL_*`/`DATABASE_URL` settings, rejects non-local Docker contexts, and never falls back to a configured server. The test client permits MySQL's default public-key retrieval only for this loopback connection with its one-use random password; do not copy that setting into remote or production configuration. Each automated run removes its container, network, volume, and temporary credential file after successful teardown. If teardown fails, it keeps the temporary credentials and prints the Compose project, directory, and recovery command. Parallel `npm run test:integration` runs use separate project names, ports, credentials, and volumes.

Run the automated connection/fixture smoke test with Docker Engine and Docker Compose that supports [`docker compose up --wait`](https://docs.docker.com/reference/cli/docker/compose/up/):

```sh
npm run test:integration
```

To inspect the disposable database manually, start it and then stop it when finished:

```sh
npm run integration:up
npm run integration:down
```

The manual environment permits one active stack per checkout. The generated `.msr-mysql-integration.env` file contains only one-use test passwords, is ignored by Git, and is removed by the down command. If you need to connect a local MySQL client, use the loopback port printed by `integration:up` and the generated values in that file; do not reuse or share them. Each test starts with a freshly applied fixture and drops its table afterward; the automated command also removes the isolated volume. The smoke test checks MySQL 8.4 and fixture execution, but does not exercise MSR migration-runner behavior; adapter behavior tests belong with the implementation in issue #7. MariaDB remains an unverified compatibility goal. The repository still has no CI workflows, documentation site, or pre-commit hook; CI configuration is tracked separately in issue #6.

## Issues and pull requests

- Search existing issues before opening a new one. Describe the expected behavior and relevant context without posting credentials or other sensitive information.
- Keep each pull request focused. Include relevant tests and documentation updates, and summarize the changes and validation in the pull request description.
- Use a pull request title in the format `#<issue number>: <imperative title>` and link the issue through GitHub's Development relationship.
- Use commit messages in the format `#<issue number>: <imperative title>`, followed by a short body explaining what changed and why.
- Do not include personal email addresses or `Co-Authored-By` attribution in project commits or documentation.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). For security concerns, follow [SECURITY.md](SECURITY.md); do not disclose vulnerability details publicly.
