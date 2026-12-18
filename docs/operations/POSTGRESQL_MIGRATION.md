# PostgreSQL migration boundary

Milestone 1 leaves the current SQLite database and records unchanged. There are no SQL schema changes and no Alembic migrations in the existing MVP. Added AI jobs/reviews use new `kind` values in the existing table.

A PostgreSQL migration is **not claimed as tested**. `compose.yaml` and the existing `DATABASE_URL` option are configuration support, not migration evidence. A future rehearsal must:

1. Stop writes and back up both the SQLite file and private uploads together.
2. Create a separate PostgreSQL database, never replacing the local default automatically.
3. Export all record IDs/owners/kinds/payloads without logging passwords, tokens, photos or measurements.
4. Import preserving IDs, design snapshots, review references, and file keys; verify counts and foreign-reference integrity.
5. Run the same API integration suite against a disposable PostgreSQL test database, including owner isolation and historical PDF snapshots.
6. Test rollback against the original snapshot, then explicitly select the destination database.

Dedicated relational tables, indexes, Alembic versioning, retention/deletion policies and a tested importer are later production work. This document deliberately does not present unexecuted commands as a successful migration.
