# Contributing to MSR MySQL

Thanks for your interest in contributing. Use GitHub issues and pull requests for project work. Do not include private contact details or secrets in public contributions.

## Current development setup

The package currently exposes a Core-compatible TypeScript options type; it does not yet connect to a MySQL server or run migrations. Use Node.js 22.13 or newer for development and install dependencies from the lockfile:

```sh
npm ci
npm test
```

`npm test` performs a clean TypeScript build, lint, type checking, public API type tests, and package smoke tests. The individual commands are also available as `npm run build`, `npm run lint`, `npm run typecheck`, `npm run test:types`, and `npm run test:package`.

These checks do not need a database server or database credentials. The repository does not yet have MySQL integration tests, a disposable database test environment, a documentation site, CI workflows, or a pre-commit hook. Follow the integration-test instructions added with that infrastructure when they become available; never point future tests at production or use production credentials. MySQL 8.4 is the planned v1.0 test target. MySQL 9.7 is a research focus, and MariaDB compatibility remains unverified; see [SUPPORT-MATRIX.md](SUPPORT-MATRIX.md).

## Issues and pull requests

- Search existing issues before opening a new one. Describe the expected behavior and relevant context without posting credentials or other sensitive information.
- Keep each pull request focused. Include relevant tests and documentation updates, and summarize the changes and validation in the pull request description.
- Use a pull request title in the format `#<issue number>: <imperative title>` and link the issue through GitHub's Development relationship.
- Use commit messages in the format `#<issue number>: <imperative title>`, followed by a short body explaining what changed and why.
- Do not include personal email addresses or `Co-Authored-By` attribution in project commits or documentation.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). For security concerns, follow [SECURITY.md](SECURITY.md); do not disclose vulnerability details publicly.
