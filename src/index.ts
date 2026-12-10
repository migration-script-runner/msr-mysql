import type { Config, IDB, IRunnerOptions } from '@migration-script-runner/core';

/**
 * Core-compatible options for configuring an MSR MySQL runner.
 *
 * The MySQL database and configuration types will specialize this contract when
 * the runner is implemented.
 */
export type MySqlRunnerOptions<
  Database extends IDB = IDB,
  RunnerConfig extends Config = Config,
> = IRunnerOptions<Database, RunnerConfig>;
