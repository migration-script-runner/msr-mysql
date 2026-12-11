import { ConfigLoader, type ConfigLoaderOptions } from '@migration-script-runner/core';
import { MySqlConfig } from '../model/MySqlConfig';

/** Core config loader that starts CLI configuration from MySQL-safe defaults. */
export class MySqlConfigLoader extends ConfigLoader<MySqlConfig> {
  /**
   * Load defaults, config file, Core environment values, and CLI overrides in order.
   * @param overrides - Highest-priority Core configuration overrides.
   * @param options - Optional config-file discovery settings.
   * @param defaults - Optional adapter defaults to use instead of a new MySqlConfig.
   * @returns The loaded MySQL configuration.
   */
  override load(
    overrides?: Partial<MySqlConfig>,
    options?: ConfigLoaderOptions,
    defaults?: MySqlConfig,
  ): MySqlConfig {
    return super.load(overrides, options, defaults ?? new MySqlConfig());
  }
}
