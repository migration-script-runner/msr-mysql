import {
  MigrationScriptRunner,
  type IRunnerDependencies,
  type IRunnerOptions,
} from '@migration-script-runner/core';
import type { MySqlDB } from './interface/MySqlDB';
import { MySqlConfig } from './model/MySqlConfig';
import { MySqlHandler } from './service/MySqlHandler';

/** Public options for creating the MySQL runner. */
export type MySqlRunnerOptions = IRunnerOptions<MySqlDB, MySqlConfig>;

/** MSR Core migration runner for MySQL. */
export class MySqlRunner extends MigrationScriptRunner<MySqlDB, MySqlHandler, MySqlConfig> {
  private constructor(dependencies: IRunnerDependencies<MySqlDB, MySqlHandler, MySqlConfig>) {
    super(dependencies);
  }

  /**
   * Create a runner and establish its MySQL connection asynchronously.
   *
   * @param options - Configuration and optional Core services.
   * @returns A connected migration runner.
   * @throws Error when configuration loading or connection initialization fails.
   * @example
   * ```typescript
   * const config = new MySqlConfig();
   * config.host = process.env.MYSQL_HOST ?? config.host;
   * config.database = process.env.MYSQL_DATABASE ?? '';
   * config.user = process.env.MYSQL_USER ?? '';
   * config.password = process.env.MYSQL_PASSWORD ?? '';
   * const runner = await MySqlRunner.getInstance({ config });
   * const result = await runner.migrate();
   * await runner.close();
   * ```
   */
  static override getInstance(options: MySqlRunnerOptions): Promise<MySqlRunner> {
    return this.createInstance<MySqlDB, MySqlConfig, MySqlHandler, MySqlRunner, MySqlRunnerOptions>(
      options,
      () => new MySqlConfig(),
      (config) => MySqlHandler.connect(config, options.logger),
      (dependencies) => new MySqlRunner(dependencies),
    );
  }

  /** Close the MySQL connection pool owned by this runner. */
  async close(): Promise<void> {
    await this.handler.db.close();
  }
}
