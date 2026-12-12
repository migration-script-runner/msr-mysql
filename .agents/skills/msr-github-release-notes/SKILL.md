---
name: msr-github-release-notes
description: Draft accurate GitHub Release notes for verified MSR MySQL changes.
---

# MSR MySQL GitHub Release notes

Use this skill only for an explicitly authorized GitHub Release task. Follow `AGENTS.md` and the current release plan.

## Establish the release scope

- Review the selected milestone, its issues and merged PRs, relevant tags, `package.json`, and the actual release state.
- Include only merged and verified changes. Link user-visible changes to their MySQL issues.
- Verify behavior, compatibility statements, and upgrade steps against the MySQL code, tests, support matrix, and user documentation.
- Coordinate the README and changelog with [issue #10](https://github.com/migration-script-runner/msr-mysql/issues/10), which owns the current v1.0.0 documentation and changelog scope.
- The current package is `@migration-script-runner/mysql`; its manifest version alone does not establish that npm or GitHub releases are published.

## Write the notes

- Use a descriptive version title and a concise overview of user-visible changes.
- Group features, fixes, and breaking changes by user-facing area; explain practical impact and include only verified examples.
- Do not claim MariaDB or MySQL 9.7 compatibility unless the support matrix has been updated with test evidence.
- Do not provide npm installation instructions until publication is confirmed.
- Keep internal repository maintenance secondary to user-facing changes.

Drafting notes does not authorize creating or pushing tags, publishing a package, or publishing a GitHub Release. Those actions require explicit authorization.
