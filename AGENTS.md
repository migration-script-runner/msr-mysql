# Agent Guidance

These instructions apply to this repository. Treat the checked-out files as the source of truth. Verify the current repository contents before describing implementation, APIs, package metadata, commands, tests, CI, or documentation.

## Project scope and current state

MSR MySQL is intended to become an MSR adapter for MySQL. MariaDB compatibility is an unverified goal, not a current compatibility claim.

The initial checkout contains `README.md`, `LICENSE`, this file, and `.agents/skills/`. It does not currently contain a package manifest, adapter source code, tests, a documentation site, or CI workflows. Recheck the repository as it evolves; do not infer features or tooling from another MSR adapter.

## Change guidance

- Keep changes focused on the requested work.
- Before changing or documenting behavior, inspect the implementation and configuration that exist in this checkout.
- Do not claim that an adapter feature, API, installation method, command, test suite, CI check, database compatibility, or documentation site exists unless the corresponding files and behavior are present and verified.
- When implementation and its tooling are added, use the repository's actual test and documentation setup. Do not assume commands or coverage thresholds from another repository.
- Update documentation when verified user-facing behavior changes. Avoid adding examples that depend on APIs or commands not present here.
- Avoid editing generated files when build tooling is introduced; verify their generated status from the repository configuration first.

## Skills

Skills currently present under `.agents/skills/` were copied from the MSR Firebase repository. Inspect a skill before using it and apply it only where its procedure fits this repository. Firebase-specific paths, commands, services, emulator instructions, and release details in those files are not facts about MSR MySQL.

## GitHub and Git workflow

- Run every `gh` command only from this repository's root. Before each invocation, confirm `pwd` equals `git rev-parse --show-toplevel`; do not run `gh` from another checkout or directory.
- Work in this repository checkout.
- Do not stage, commit, or push changes unless the user explicitly asks for that specific operation.
- Keep unrelated changes untouched and inspect the worktree before making changes.
