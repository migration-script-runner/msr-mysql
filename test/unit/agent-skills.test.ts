import { expect } from 'chai';
import { before, describe, it } from 'mocha';

type GitHubPrHelpers = typeof import('../../.agents/skills/msr-github-pr/scripts/manage-pr.mjs', {
  with: { 'resolution-mode': 'import' },
});
type SonarReportHelpers = typeof import('../../.agents/skills/msr-sonar-report/scripts/get-sonar-report.mjs', {
  with: { 'resolution-mode': 'import' },
});

let githubHelpers: GitHubPrHelpers;
let sonarHelpers: SonarReportHelpers;

const repository = 'migration-script-runner/msr-mysql';
const packageUrl = `git+https://github.com/${repository}.git`;
const originUrl = `https://github.com/${repository}.git`;

describe('repository skill helpers', () => {
  before(async () => {
    [githubHelpers, sonarHelpers] = await Promise.all([
      import('../../.agents/skills/msr-github-pr/scripts/manage-pr.mjs'),
      import('../../.agents/skills/msr-sonar-report/scripts/get-sonar-report.mjs'),
    ]);
  });

  it('recognizes the MySQL repository from package and origin URLs', () => {
    expect(githubHelpers.repositoryNameFromUrl(packageUrl)).to.equal(repository);
    expect(githubHelpers.repositoryNameFromUrl(`git@github.com:${repository}.git`)).to.equal(repository);
    expect(githubHelpers.validateRepositoryContext({
      currentDirectory: '/workspace/msr-mysql',
      repositoryRoot: '/workspace/msr-mysql',
      packageRepositoryUrl: packageUrl,
      originRepositoryUrl: originUrl,
      githubRepository: repository,
    })).to.equal(repository);
  });

  it('rejects running the PR helper outside the repository root', () => {
    expect(() => githubHelpers.assertRepositoryRoot('/workspace/msr-mysql/.agents', '/workspace/msr-mysql'))
      .to.throw(Error, 'Run this helper from the repository root');
    expect(() => githubHelpers.validateRepositoryContext({
      currentDirectory: '/workspace/other-repo',
      repositoryRoot: '/workspace/msr-mysql',
      packageRepositoryUrl: packageUrl,
      originRepositoryUrl: originUrl,
      githubRepository: repository,
    })).to.throw(Error, 'Run this helper from the repository root');
  });

  it('rejects an origin or GitHub repository that differs from package metadata', () => {
    expect(() => githubHelpers.validateRepositoryContext({
      currentDirectory: '/workspace/msr-mysql',
      repositoryRoot: '/workspace/msr-mysql',
      packageRepositoryUrl: packageUrl,
      originRepositoryUrl: 'https://github.com/migration-script-runner/msr-firestore.git',
      githubRepository: repository,
    })).to.throw(Error, /origin points to migration-script-runner\/msr-firestore/);
    expect(() => githubHelpers.validateRepositoryContext({
      currentDirectory: '/workspace/msr-mysql',
      repositoryRoot: '/workspace/msr-mysql',
      packageRepositoryUrl: packageUrl,
      originRepositoryUrl: originUrl,
      githubRepository: 'migration-script-runner/msr-firestore',
    })).to.throw(Error, /Expected GitHub repository migration-script-runner\/msr-mysql/);
  });

  it('creates new task pull requests as drafts', () => {
    expect(githubHelpers.pullRequestCreateArguments({
      head: 'codex/issue-23-adapt-agent-skills',
      base: 'main',
      title: '#23: Adapt repository skills',
      bodyFile: '/tmp/pr-body.md',
    })).to.deep.equal([
      'pr', 'create', '--draft', '--head', 'codex/issue-23-adapt-agent-skills',
      '--base', 'main', '--title', '#23: Adapt repository skills', '--body-file', '/tmp/pr-body.md',
    ]);
  });

  it('allows unrelated untracked files but rejects tracked changes', () => {
    expect(() => githubHelpers.assertTrackedChangesClean('')).not.to.throw();
    expect(() => githubHelpers.assertTrackedChangesClean(' M README.md'))
      .to.throw(Error, 'Commit or discard tracked checkout changes before managing the pull request');
    expect(() => githubHelpers.assertTrackedChangesClean('A  package.json'))
      .to.throw(Error, 'Commit or discard tracked checkout changes before managing the pull request');
  });

  it('requires explicit Sonar project identity instead of using adapter defaults', () => {
    expect(() => sonarHelpers.parseArguments(['--pr', '12'], {}))
      .to.throw(TypeError, 'Provide the SonarCloud project key with --project or SONAR_PROJECT_KEY');
    expect(() => sonarHelpers.parseArguments(['--pr', '12', '--project', 'project-key'], {}))
      .to.throw(TypeError, 'Provide the SonarCloud organization key with --organization or SONAR_ORGANIZATION');
    expect(sonarHelpers.parseArguments([
      '--pr', '12', '--project', 'msr-mysql-key', '--organization', 'verified-org',
    ], {})).to.deep.equal({
      pullRequestNumber: 12,
      projectKey: 'msr-mysql-key',
      organization: 'verified-org',
      pageSize: 50,
      format: 'markdown',
      outputPath: undefined,
    });
  });
});
