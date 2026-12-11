#!/usr/bin/env node

import { createCLI } from '@migration-script-runner/core';
import type { Command } from 'commander';
import process from 'node:process';
import { MySqlRunner } from './MySqlRunner';
import { MySqlConfig } from './model/MySqlConfig';
import type { MySqlDB } from './interface/MySqlDB';
import { MySqlConfigLoader } from './service/MySqlConfigLoader';
import { getPackageVersion } from './util/packageVersion';

/** MySQL adapter CLI using Core's standard migration commands. */
const program = createCLI<MySqlDB, MySqlRunner, MySqlConfig>({
  name: 'msr-mysql',
  description: 'MySQL Migration Script Runner',
  version: getPackageVersion(),
  config: {
    folder: './migrations',
    tableName: 'schema_version',
  },
  configLoader: new MySqlConfigLoader(),
  addCustomOptions: (command) => {
    command
      .option('--host <host>', 'MySQL server host')
      .option('--port <port>', 'MySQL server port', Number)
      .option('--database <database>', 'MySQL database name')
      .option('--user <user>', 'MySQL account name');
  },
  extendFlags: (config, flags) => {
    if (typeof flags.host === 'string') config.host = flags.host;
    else if (process.env.MYSQL_HOST) config.host = process.env.MYSQL_HOST;
    if (typeof flags.port === 'number') config.port = flags.port;
    if (typeof flags.database === 'string') config.database = flags.database;
    else if (process.env.MYSQL_DATABASE) config.database = process.env.MYSQL_DATABASE;
    if (typeof flags.user === 'string') config.user = flags.user;
    else if (process.env.MYSQL_USER) config.user = process.env.MYSQL_USER;
  },
  createRunner: async (config, cliOptions) => {
    const mysqlConfig = Object.assign(new MySqlConfig(), config);
    mysqlConfig.password = mysqlConfig.password || process.env.MYSQL_PASSWORD || '';
    return MySqlRunner.getInstance({ config: mysqlConfig, ...cliOptions });
  },
});

removeUnsupportedCoreCommands(program);

program.parse(process.argv);

function removeUnsupportedCoreCommands(command: Command): void {
  const unsupportedCommands = new Set(['backup', 'lock:status', 'lock:release']);
  const supportedCommands = command.commands.filter((child) => !unsupportedCommands.has(child.name()));
  Object.defineProperty(command, 'commands', { value: supportedCommands });

  const supportedOptions = command.options.filter((option) => option.long !== '--backup-mode' && option.long !== '--no-lock');
  Object.defineProperty(command, 'options', { value: supportedOptions });
}
