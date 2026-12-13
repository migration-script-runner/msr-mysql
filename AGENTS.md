# Agent Guidance

These instructions apply to this repository. Treat the checked-out files as the source of truth. Verify the current repository contents before describing implementation, APIs, package metadata, commands, tests, CI, or documentation.

## Project scope and current state

MSR MySQL is an MSR adapter for MySQL. MariaDB compatibility is an unverified goal, not a current compatibility claim.

The package is `@migration-script-runner/mysql@1.0.0` and remains unpublished. Public exports include `MySqlRunnerOptions`, `MySqlConfig`, `MySqlDB`, `MySqlRunner`, `MySqlHandler`, `MySqlDatabase`, and `MigrationRecordService`. The runner implements Core's asynchronous factory and CLI entry point using mysql2's Promise API. It targets MySQL 8.4; MariaDB and MySQL 9.7 are not support claims. The disposable MySQL 8.4.13 harness tests connection and fixture smoke behavior plus migration success, history, listing, validation, failed DML rollback, and invalid credentials. CI workflows test Node.js 22, 24, and 26. There is no documentation site. Support decisions and transaction limits are recorded in `SUPPORT-MATRIX.md`.

Recheck the repository as it evolves; do not infer features or tooling from another MSR adapter.

## Change guidance

- Keep changes focused on the requested work.
- Before changing or documenting behavior, inspect the implementation and configuration that exist in this checkout.
- Do not claim that an adapter feature, API, installation method, command, test suite, CI check, database compatibility, or documentation site exists unless the corresponding files and behavior are present and verified.
- When implementation and its tooling are added, use the repository's actual test and documentation setup. Adapter unit and integration suites are TypeScript with Mocha 12/Chai 4; JavaScript repository-script and package smoke tests use Node's built-in test runner. `npm test` includes build, lint, typecheck, script checks, unit and isolated MySQL integration suites, public API type tests, and package smoke tests. `npm run test:integration` requires the isolated Docker service. `npm run test:coverage` uses nyc 18, runs those checks, and writes `coverage/lcov.info` without a percentage gate; `npm run test:coverage:strict` enforces 100% lines, statements, functions, and branches. The pre-commit hook runs the strict command and therefore requires Docker. GitHub Actions runs `npm run test:coverage` without enforcing a coverage percentage. Do not assume commands or thresholds from another repository.
- Update documentation when verified user-facing behavior changes. Avoid adding examples that depend on APIs or commands not present here.
- Avoid editing generated files when build tooling is introduced; verify their generated status from the repository configuration first.

## Skills

Skills under `.agents/skills/` are maintained for this MySQL repository. Apply only the skill relevant to the task and verify its commands against the current files and package scripts.

- `msr-commit-workflow` documents the actual strict pre-commit gate and separate authorization for stage, commit, and push.
- `msr-github-pr` uses `.agents/skills/msr-github-pr/scripts/manage-pr.mjs`; the helper validates `package.json`, `origin`, and GitHub repository identity, checks the repository root before every `gh` invocation, and creates new PRs as drafts.
- `msr-docs-maintenance` and `msr-release-changelog` describe the root README, `docs/` user guides, support matrix, and changelog. Documentation is Markdown only; there is no docs site, docs build, or automated link checker configured.
- `msr-sonar-report` is conditional: no SonarCloud project key or workflow is declared in this checkout. Verify project and organization identifiers before use; the report helper has no repository-specific defaults.
- `msr-github-release-notes` applies only to an explicitly authorized release task and must be grounded in merged MySQL work and the actual publication state.

Firebase repositories may be consulted as structural examples, but their paths, services, project identifiers, commands, and release issues are not MySQL configuration.

## GitHub and Git workflow

- Run every `gh` command only from this repository's root. Before each invocation, confirm `pwd` equals `git rev-parse --show-toplevel`; do not run `gh` from another checkout or directory.
- Work in this repository checkout.
- Do not stage, commit, or push changes unless the user explicitly asks for that specific operation.
- Keep unrelated changes untouched and inspect the worktree before making changes.
