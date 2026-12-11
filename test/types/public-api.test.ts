import { MySqlConfig, MySqlRunner, type MySqlRunnerOptions } from '@migration-script-runner/mysql';
import type { RowDataPacket } from 'mysql2/promise';
import type { MySqlDB } from '@migration-script-runner/mysql';

const options: MySqlRunnerOptions = { config: new MySqlConfig() };
const runnerFactory: (options: MySqlRunnerOptions) => Promise<MySqlRunner> = MySqlRunner.getInstance;

void options;
void runnerFactory;

async function queryRows(db: MySqlDB): Promise<RowDataPacket[]> {
  const [rows] = await db.query('SELECT 1');
  return rows;
}

void queryRows;
