# Database

PostgreSQL 16 in Docker, listening on 127.0.0.1:5432 only. Claude.ai owns this folder.
`schema.sql` shows the current schema, after every migration. Update it with each new migration;
only the files in `migrations/` are ever run.

## Setup

Requires Node 24 and Docker. Run from `db/`:

```sh
cp .env.example .env   # then choose your own POSTGRES_PASSWORD
npm ci
npm run up             # start PostgreSQL and wait until it is ready
npm run migrate        # apply pending migrations
```

PostgreSQL reads `POSTGRES_*` only when the data volume is first created. Changing the password
in `.env` later does not change it in an existing database.

## Commands

| Command | Effect |
|---|---|
| `npm run up` / `npm run down` | Start or stop PostgreSQL. Data is kept. |
| `npm run migrate` | Apply pending `migrations/*.sql` in name order. |
| `npm run reset:dev` | **Delete all data**, then migrate. |
| `npm run seed:dev` | **Delete all data**, migrate, then load `seeds/dev_seed.sql`. |

The scripts use `DATABASE_URL` if it is set, otherwise the `POSTGRES_*` values, and print the
target before connecting. The reset commands refuse to run unless the host is loopback and the
database name ends in `_dev` or `_test`.

Seed users are fictional: `asha@example.test` and `ravi@example.test`, password `fictional-demo-pass`.

## Adding a migration

Add the next number, for example `002_add_something.sql`. Never edit one that has been applied.
Each file runs in one transaction together with its record in `schema_migrations`, so a failure
leaves nothing behind. The runner supplies the transaction; one outer `BEGIN;`/`COMMIT;` pair is
accepted and removed. Never commit credentials or production dumps.
