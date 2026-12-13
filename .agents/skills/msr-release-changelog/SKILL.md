---
name: msr-release-changelog
description: Maintain the MSR MySQL changelog and any justified migration guidance.
---

# MSR MySQL changelog and migration guidance

Follow `AGENTS.md` and the scope of [issue #10](https://github.com/migration-script-runner/msr-mysql/issues/10), which owns the v1.0.0 user documentation and changelog work.

## Scope and accuracy

- Before editing, verify the current package version, merged changes, tags, and whether the package or release has actually been published.
- Summarize only traceable changes. Do not invent dates, breaking changes, compatibility claims, or issue links.
- Keep the root `CHANGELOG.md` as release history if it is added by the approved documentation work. Do not describe an unpublished package version as released.
- Issue #10 asks for a migration guide only if pre-release APIs or existing users create a real upgrade path. Do not create one by default.
- The user-guide navigation lives in `docs/README.md`; there is no docs site, generated migration-guide tree, or Jekyll route. Do not refer to `docs/version-migration/`, Jekyll routes, or Firebase paths unless approved work creates and verifies them.

## Maintain migration guidance

- If a migration guide is justified, explain the verified old and new MySQL adapter behavior, package requirements, and actual upgrade steps.
- Add navigation only when a docs structure exists; check each relative link and route against the files created by that work.
- Verify examples against the current public exports, CLI, package metadata, and MySQL integration harness.
- Preserve historical accuracy; do not rewrite prior release text to match later API names.

## Verify

Run `git diff --check`. There is currently no docs build or automated link checker. Verify changed links and examples against repository files. Do not stage, commit, or push unless the user explicitly authorizes those operations.
