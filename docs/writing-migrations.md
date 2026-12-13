# Writing migrations

MSR Core discovers migration files whose names begin with `V`, a 12-digit timestamp, and an underscore. For example, `V202612130001_create_widgets.up.sql` has migration identity `202612130001`. Timestamps are executed in ascending order and must be unique.

Core's default patterns recognize TypeScript (`.ts`), JavaScript (`.js`), and SQL (`.up.sql`) migrations. For SQL migrations, an optional `.down.sql` companion defines the manual reverse operation. The complete `.up.sql` file is executed as one query; this adapter enables mysql2 multiple statements for that purpose. SQL files should contain statements accepted by MySQL and should not assume MariaDB behavior.

## SQL migration example

Create a pair of files in the configured migrations folder:

`V202612130001_create_widgets.up.sql`

```sql
CREATE TABLE widgets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
```

`V202612130001_create_widgets.down.sql`

```sql
DROP TABLE widgets;
```

The `down` companion is used only by an explicit `msr-mysql down <targetVersion>` operation. Core runs the `down()` script without the adapter's per-migration transaction wrapper and removes its history row after success. It is not automatically invoked when `up` fails with the configured `RollbackStrategy.NONE`. A `down` script is application-authored SQL; review it carefully because it can delete data or schema.

## JavaScript migration shape

For code migrations, export exactly one class with an async `up` method. Core loads `.js` migration files through its migration loader:

```js
class AddWidget {
  async up(db) {
    await db.query('INSERT INTO widgets (name) VALUES (?)', ['example']);
    return 'Inserted one example widget';
  }

  async down(db) {
    await db.query('DELETE FROM widgets WHERE name = ?', ['example']);
    return 'Removed the example widget';
  }
}

module.exports = { AddWidget };
```

TypeScript migration files are recognized by Core's filename patterns, but this adapter package does not install a TypeScript runtime loader for application migrations. Use TypeScript only when the host application has configured a compatible runtime registration; otherwise use JavaScript or SQL migration files. Verify the loader in the deployment environment before relying on `.ts` files.

The migration `up(db, info, handler)` method receives the `MySqlDB`, Core migration metadata, and the adapter handler. Keep migration SQL trusted and reviewed. Bind data values with `db.query(sql, values)` instead of concatenating untrusted values into SQL.

## Transactions and recovery

The adapter supports Core's `PER_MIGRATION` mode and pins one physical MySQL connection for the migration's transaction, queries, and history write. With InnoDB, DML-only migration changes can roll back together with the history record when `up()` fails. The adapter configures one commit attempt and does not replay the migration body.

MySQL DDL may implicitly commit an active transaction. Therefore, DDL migrations and mixed DDL/DML migrations do not have a whole-migration atomicity guarantee. A failure after DDL may leave schema changes applied while the history row is absent; later DML may also no longer be protected by the original transaction. Separate schema changes and data changes when practical, and inspect both the schema and `schema_version` table before retrying after a DDL failure. Take independent backups according to your operations policy; the adapter does not provide backup/restore.

The adapter does not coordinate concurrent runners. Run migrations from one process at a time for each database. For version and transaction limits, see the [support matrix](../SUPPORT-MATRIX.md).
