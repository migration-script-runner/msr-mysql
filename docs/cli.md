# CLI reference

The package installs the `msr-mysql` executable. The actual command surface can be checked locally with `msr-mysql --help`; the currently implemented commands are shown below.

## Connection values

Set `MYSQL_PASSWORD` through the runtime environment or secret manager. There is no password command-line option. `MYSQL_HOST`, `MYSQL_DATABASE`, and `MYSQL_USER` are fallbacks for the matching flags.

```sh
msr-mysql --host "$MYSQL_HOST" --database "$MYSQL_DATABASE" --user "$MYSQL_USER" migrate
```

The command uses `./migrations` and `schema_version` by default. A different migration folder can be selected with `--folder`.

## Commands

| Command | Purpose |
| --- | --- |
| `msr-mysql migrate [targetVersion]` | Apply pending migrations, optionally up to a numeric timestamp. `up` is an alias. |
| `msr-mysql list` | Show migration status. |
| `msr-mysql validate` | Validate migration scripts without executing them. |
| `msr-mysql down <targetVersion>` | Manually call `down()` for applied migrations newer than the target, in reverse order. `rollback` is an alias. Required rollback scripts must exist. |

`down` runs migration-authored SQL without the adapter's per-migration transaction wrapper and removes corresponding history records after those scripts succeed. It is an explicit manual operation. It is not the automatic failure rollback strategy, and MySQL DDL implicit commits mean it cannot promise atomic schema rollback. Review the script and take an independent database backup before using it in production.

## Common options

```text
--config-file <path>       Configuration file path
--folder <path>            Migrations folder
--table-name <name>        Schema-history table
--display-limit <number>   Maximum migrations to display
--dry-run                  Simulate without executing
--logger console|file|silent
--log-level error|warn|info|debug
--log-file <path>          Required with --logger file
--format table|json
--host <host>
--port <port>
--database <database>
--user <user>
--version
```

The adapter removes Core CLI backup and lock commands/options because it does not implement those services. It has no `--password` option. TLS can be configured through the library's `MySqlConfig.ssl`; no CLI TLS-specific flags are currently exposed. See [library usage](library.md) for programmatic TLS configuration.
