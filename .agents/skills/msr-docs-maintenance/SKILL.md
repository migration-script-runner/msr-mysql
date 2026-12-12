---
name: msr-docs-maintenance
description: Maintain verified user and contributor documentation for the MSR MySQL adapter.
---

# MSR MySQL documentation maintenance

Follow the repository's `AGENTS.md` and the current documentation issue. Verify every documented API, command, database version, and support statement against this checkout.

## Current documentation and planned work

- `README.md` is the current user-facing overview and describes the implemented package and support limits.
- `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, and `SUPPORT-MATRIX.md` document contributor workflow, security reporting, community expectations, and verified support decisions.
- This repository currently has no `docs/` tree, documentation site, docs build command, generated API reference, or automated link checker. Do not use Jekyll, Bundler, RTDB pages, or Firebase-specific paths and commands.
- Issue [#10](https://github.com/migration-script-runner/msr-mysql/issues/10) owns the v1.0.0 user documentation and changelog work. Coordinate with its scope; add a docs site or migration guide only if that issue's decisions justify it.

## Choose what to update

First identify the user or maintainer action that changed, then update the existing page or the page authorized by the relevant issue. Examples:

- Connection or credential changes: update the applicable README or Getting Started guidance using the current MySQL configuration and `mysql2` behavior.
- CLI or public API changes: verify actual package exports, scripts, and types before updating the README or planned guide.
- Migration behavior changes: document MySQL transaction and history behavior, preserving the distinction between transactional DML and statements that cause implicit DDL commits.
- Workflow changes: update `CONTRIBUTING.md` when contributor instructions change; do not invent a docs-site CI guide.
- Release preparation: reconcile the README and changelog with merged, verified changes. A version in `package.json` does not mean the package or release has been published.

Do not update every document by default. Keep MySQL 8.4 as the support target; MariaDB compatibility remains unverified unless the support matrix changes with evidence.

## Check documentation

- Verify examples against `package.json`, the exported types, source, and available integration harness.
- Check every changed relative path and Markdown link against the current repository. There is no automated link checker or documentation build configured at present.
- Run `git diff --check`. Run the repository's relevant tests only when the task changes code or test behavior, or asks for them.
- When issue #10 introduces a docs structure or build tool, update this skill to match the verified implementation and link checks.
