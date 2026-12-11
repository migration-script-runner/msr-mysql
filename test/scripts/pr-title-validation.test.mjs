import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import test from 'node:test';
import { fileURLToPath, URL } from 'node:url';
import {
  isValidPullRequestTitle,
  shouldValidatePullRequestTitle,
} from '../../.github/scripts/validate-pr-title.mjs';

const validatorPath = fileURLToPath(new URL('../../.github/scripts/validate-pr-title.mjs', import.meta.url));

function runValidator(title, author) {
  return spawnSync(process.execPath, [validatorPath], {
    encoding: 'utf8',
    env: { PR_TITLE: title, PR_AUTHOR: author },
  });
}

test('accepts positive issue numbers and capitalized imperative titles', () => {
  assert.equal(isValidPullRequestTitle('#1: Add integration coverage'), true);
  assert.equal(isValidPullRequestTitle('#18: Strengthen runner checks'), true);
});

test('rejects malformed issue references, lowercase titles, and trailing whitespace', () => {
  for (const title of [
    '#0: Add a test',
    '#018: Add a test',
    '#18:Add a test',
    '#18: add a test',
    '#18: Add a test ',
    '#18: ',
  ]) {
    assert.equal(isValidPullRequestTitle(title), false, `expected invalid title: ${JSON.stringify(title)}`);
  }
});

test('exempts only Dependabot-generated pull request titles', () => {
  assert.equal(shouldValidatePullRequestTitle('dependabot[bot]'), false);
  assert.equal(shouldValidatePullRequestTitle('vlavrynovych'), true);
});

test('CLI validates human titles and skips generated Dependabot titles', () => {
  const validTitle = runValidator('#18: Strengthen runner checks', 'vlavrynovych');
  assert.equal(validTitle.status, 0, validTitle.stderr);

  const invalidTitle = runValidator('#18: strengthen runner checks', 'vlavrynovych');
  assert.equal(invalidTitle.status, 1);
  assert.match(invalidTitle.stderr, /capitalized imperative title/);

  const dependabotTitle = runValidator('Bump mysql2 from 3.26.4 to 3.26.5', 'dependabot[bot]');
  assert.equal(dependabotTitle.status, 0, dependabotTitle.stderr);
  assert.match(dependabotTitle.stdout, /Skipping title format validation/);
});
