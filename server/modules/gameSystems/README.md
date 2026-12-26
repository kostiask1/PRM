# Game system databases

The server registry in `databases.ts` reuses the campaign and session commands,
repositories, SQLite schema and migrations from PRM. Its IDs are an explicit
allowlist. Never pass a system ID directly into a file path.

| ID | SQLite file relative to PRM_DATA_DIR | Images |
| --- | --- | --- |
| dnd55 | prm.sqlite | images/ |
| coc7 | systems/coc7/coc7.sqlite | systems/coc7/images/ |

The original application owns the D&D connection and routes. The server warms
the CoC store independently. Call `await systemDatabases.open("coc7")` before
using its campaigns, sessions, search or preview operations. A failed open
rejects and can be retried. No fallback to D&D is permitted.

Campaign identity and session filenames are local to a system. Always carry
the system ID with a reference across storage boundaries. Settings remain
global. CoC uses /api/coc7/campaigns for campaigns and nested sessions.
Writes require JSON and X-PRM-System: coc7. This header guards against
accidental cross-system requests. History, Drive sync and backup are not
integrated for these records. Keep D&D endpoints separate.

After updating upstream, run these checks from the repository root.

- `node --test tests/game-system-databases.mjs tests/coc-routes.mjs`
- `npm run typecheck`
- `npm test`

Run schema upgrades against disposable copies first. Both stores follow
PRM's SQLITE_SCHEMA_VERSION. Do not copy the D&D schema into this module.
