import assert from 'node:assert/strict';
import {test} from 'node:test';
import {
    assertRepositoryRoot,
    assertTrackedChangesClean,
    pullRequestCreateArguments,
    repositoryNameFromUrl,
    validateRepositoryContext
} from '../../.agents/skills/msr-github-pr/scripts/manage-pr.mjs';
import {parseArguments} from '../../.agents/skills/msr-sonar-report/scripts/get-sonar-report.mjs';

const repository = 'migration-script-runner/msr-mysql';
const packageUrl = `git+https://github.com/${repository}.git`;
const originUrl = `https://github.com/${repository}.git`;

test('recognizes the MySQL repository from package and origin URLs', () => {
    assert.equal(repositoryNameFromUrl(packageUrl), repository);
    assert.equal(repositoryNameFromUrl(`git@github.com:${repository}.git`), repository);
    assert.equal(validateRepositoryContext({
        currentDirectory: '/workspace/msr-mysql',
        repositoryRoot: '/workspace/msr-mysql',
        packageRepositoryUrl: packageUrl,
        originRepositoryUrl: originUrl,
        githubRepository: repository
    }), repository);
});

test('rejects running the PR helper outside the repository root', () => {
    assert.throws(() => assertRepositoryRoot('/workspace/msr-mysql/.agents', '/workspace/msr-mysql'), /repository root/);
    assert.throws(() => validateRepositoryContext({
        currentDirectory: '/workspace/other-repo',
        repositoryRoot: '/workspace/msr-mysql',
        packageRepositoryUrl: packageUrl,
        originRepositoryUrl: originUrl,
        githubRepository: repository
    }), /repository root/);
});

test('rejects an origin or GitHub repository that differs from package metadata', () => {
    assert.throws(() => validateRepositoryContext({
        currentDirectory: '/workspace/msr-mysql',
        repositoryRoot: '/workspace/msr-mysql',
        packageRepositoryUrl: packageUrl,
        originRepositoryUrl: 'https://github.com/migration-script-runner/msr-firebase.git',
        githubRepository: repository
    }), /origin points to migration-script-runner\/msr-firebase/);
    assert.throws(() => validateRepositoryContext({
        currentDirectory: '/workspace/msr-mysql',
        repositoryRoot: '/workspace/msr-mysql',
        packageRepositoryUrl: packageUrl,
        originRepositoryUrl: originUrl,
        githubRepository: 'migration-script-runner/msr-firebase'
    }), /Expected GitHub repository migration-script-runner\/msr-mysql/);
});

test('creates new task pull requests as drafts', () => {
    assert.deepEqual(pullRequestCreateArguments({
        head: 'codex/issue-23-adapt-agent-skills',
        base: 'main',
        title: '#23: Adapt agent skills',
        bodyFile: '/tmp/pr-body.md'
    }), [
        'pr', 'create', '--draft', '--head', 'codex/issue-23-adapt-agent-skills',
        '--base', 'main', '--title', '#23: Adapt agent skills', '--body-file', '/tmp/pr-body.md'
    ]);
});

test('PR helper allows unrelated untracked files but rejects tracked changes', () => {
    assert.doesNotThrow(() => assertTrackedChangesClean(''));
    assert.throws(() => assertTrackedChangesClean(' M README.md'), /tracked checkout changes/);
    assert.throws(() => assertTrackedChangesClean('A  package.json'), /tracked checkout changes/);
});

test('Sonar report requires explicit project identity instead of a Firebase default', () => {
    assert.throws(() => parseArguments(['--pr', '12'], {}), /Provide the SonarCloud project key/);
    assert.throws(() => parseArguments(['--pr', '12', '--project', 'project-key'], {}), /organization key/);
    assert.deepEqual(parseArguments([
        '--pr', '12', '--project', 'msr-mysql-key', '--organization', 'verified-org'
    ], {}), {
        pullRequestNumber: 12,
        projectKey: 'msr-mysql-key',
        organization: 'verified-org',
        pageSize: 50,
        format: 'markdown',
        outputPath: undefined
    });
});
