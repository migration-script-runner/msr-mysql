---
name: msr-commit-workflow
description: Prepare and create scoped commits in the MSR MySQL repository.
---

# MSR MySQL commit workflow

Follow the current `AGENTS.md` and `.husky/pre-commit`. Git stage, commit, and push operations each require explicit user authorization; authorizing one does not authorize the others, PR creation, publication, or issue closure.

## Before staging

- Confirm the checkout and task branch. Review `git status`, staged and unstaged diffs, and recent commit messages.
- Check `git config user.name` and `git config user.email`; compare them with the intended GitHub identity and recent repository commits. If they are unclear or mismatched, stop rather than changing Git configuration.
- Stage only files within the authorized scope. Preserve unrelated work and inspect the staged diff.
- Use the issue number supplied by the task. Do not guess it.

## Commit message

Use the repository format:

```text
#<issue number>: <concise imperative title>

<what changed and why>
```

Do not add AI attribution or `Co-Authored-By` lines.

## Validate and finish

- Run `git diff --cached --check` and inspect the staged file list.
- Read `.husky/pre-commit` and let it run. It invokes `npm run test:coverage:strict`, which runs the build, lint, typecheck, repository-script checks, public API type tests, package smoke tests, unit tests, and isolated MySQL integration coverage. Docker Engine and Compose must be available. The strict local gate requires 100% lines, statements, functions, and branches over compiled runtime JavaScript.
- GitHub Actions runs `npm run test:coverage` and does not enforce the local percentage threshold. Do not claim a test or check passed unless it ran successfully.
- After an authorized commit, verify its subject, author, hash, and worktree state. Push only when separately authorized; do not amend or force-push unless explicitly requested.
