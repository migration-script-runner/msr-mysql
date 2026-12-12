export function parseArguments(args: string[], environment?: NodeJS.ProcessEnv): {
  pullRequestNumber: number;
  projectKey: string;
  organization: string;
  pageSize: number;
  format: string;
  outputPath?: string;
};
