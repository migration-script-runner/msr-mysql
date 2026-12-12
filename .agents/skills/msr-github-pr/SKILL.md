---
name: msr-github-pr
description: Create or update an MSR MySQL task pull request with verified repository metadata and issue linkage.
---

# MSR MySQL GitHub pull request workflow

Follow the repository's `AGENTS.md` and the task's approved branch target.

## Before creating or updating a PR

1. Read the issue and comments, state, labels, assignee, milestone, dependencies, and linked PRs.
2. Confirm the target branch from the issue and current release plan. A versioned milestone alone does not select a release branch.
3. Run every `gh` command from this checkout's root. Before each invocation, check `pwd` against `git rev-parse --show-toplevel`; never use `gh` from another checkout or directory.
4. Ensure the task branch is pushed, tracked files are clean, and `HEAD` matches its remote head. Leave unrelated untracked files untouched; the helper neither stages nor includes them.
5. Prepare a PR body describing the actual change and validation. Do not put a closing keyword such as `Closes #<issue>` in the body; the helper links the issue through GitHub's Development relationship.

## Create or update a task PR

Use the helper only after the branch is pushed and only when the user has authorized PR creation or update:

```bash
node .agents/skills/msr-github-pr/scripts/manage-pr.mjs \
  --issue <issue-number> \
  --base <approved-target-branch> \
  --title "#<issue-number>: <imperative title>" \
  --body-file <path-to-pr-body>
```

Run it from the repository root. The helper requires tracked files clean and a branch pushed to `origin` at the current `HEAD`, compares the repository URL in `package.json` with `origin` and the GitHub repository reported by `gh`, copies the issue's assignees, labels, and milestone, and creates new PRs as drafts. It rejects an incorrect repository root or repository identity, refuses duplicate closed PRs, and verifies the Development relationship. It does not stage files, commit, push, publish, merge, or close issues; unrelated untracked files remain untouched.

After the helper runs, inspect the PR URL, title, base/head, draft state, labels, assignees, milestone, Development link, and checks. Keep PRs open and in draft for review unless the user directs otherwise. Never merge or close an issue without explicit authorization.
