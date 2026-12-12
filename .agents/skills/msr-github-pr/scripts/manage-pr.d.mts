export function repositoryNameFromUrl(remoteUrl: string): string;
export function assertRepositoryRoot(currentDirectory: string, repositoryRoot: string): void;
export function validateRepositoryContext(context: {
  currentDirectory: string;
  repositoryRoot: string;
  packageRepositoryUrl: string;
  originRepositoryUrl: string;
  githubRepository: string;
}): string;
export function pullRequestCreateArguments(input: {
  head: string;
  base: string;
  title: string;
  bodyFile: string;
}): string[];
export function assertTrackedChangesClean(trackedStatus: string): void;
