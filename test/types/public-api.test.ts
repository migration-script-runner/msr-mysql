import { Config, type IDB, type IRunnerOptions } from '@migration-script-runner/core';
import type { MySqlRunnerOptions } from '@migration-script-runner/mysql';

interface TestDatabase extends IDB {
  ping(): Promise<void>;
}

class TestConfig extends Config {
  endpoint?: string;
}

const coreOptions: IRunnerOptions<TestDatabase, TestConfig> = {
  config: new TestConfig(),
};

const mysqlOptions: MySqlRunnerOptions<TestDatabase, TestConfig> = coreOptions;
const roundTrip: IRunnerOptions<TestDatabase, TestConfig> = mysqlOptions;

void roundTrip;
