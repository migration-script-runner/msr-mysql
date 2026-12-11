import process from 'node:process';
import { pathToFileURL } from 'node:url';

const issueTitlePattern = /^#[1-9][0-9]*: [A-Z].+\S$/u;
const dependabotAuthorLogin = 'dependabot[bot]';

/**
 * Determines whether the repository title convention applies to a pull request author.
 * @param {string} authorLogin Pull request author's GitHub login.
 * @returns {boolean} Whether the title should be checked.
 */
export function shouldValidatePullRequestTitle(authorLogin) {
  return authorLogin !== dependabotAuthorLogin;
}

/**
 * Checks the issue number, separator, initial capitalization and trailing whitespace of a PR title.
 * @param {string} title Pull request title.
 * @returns {boolean} Whether the title matches the repository's structural title convention.
 */
export function isValidPullRequestTitle(title) {
  return issueTitlePattern.test(title);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const title = process.env.PR_TITLE ?? '';
  const authorLogin = process.env.PR_AUTHOR ?? '';

  if (!shouldValidatePullRequestTitle(authorLogin)) {
    process.stdout.write('Skipping title format validation for Dependabot-generated titles.\n');
    process.exit(0);
  }

  if (isValidPullRequestTitle(title)) {
    process.exit(0);
  }

  process.stderr.write('PR title must use #<positive issue number>: <capitalized imperative title> with no trailing whitespace.\n');
  process.exit(1);
}
