# Game system databases

The server registry in `databases.ts` reuses the campaign and session commands,
repositories, SQLite schema and migrations from PRM. Its IDs are an explicit
allowlist. Never pass a system ID directly into a file path.

| ID | SQLite file relative to PRM_DATA_DIR | Images |
| --- | --- | --- |
| dnd55 | prm.sqlite | images/ |
| coc7 | systems/coc7/coc7.sqlite | systems/coc7/images/ |

The main server starts a CoC worker on demand. Its port defaults to the
main port plus 100 and can be set via PRM_COC_PORT. The worker runs the
same server, routes and UI with its own data directory and browser origin.
Never fall back to the main origin after a CoC startup failure. D&D uses the bundled database.
CoC reads systems/coc7/database under PRM_DATA_DIR. On startup the worker
copies missing files from catalog/ without overwriting existing local files.
The bundled rules summarize the Chaosium Quick-Start wiki and Keeper notes.
Deep One statistics: https://cthulhuwiki.chaosium.com/bestiary/mythos-monsters.html#deep-one
The token and portrait are original generated artwork, not Chaosium assets.
Quick reference stars, ordering and annotations are local to the browser. Only global settings are forwarded,
excluding campaign prompts. Drive and assistant endpoints are disabled
in the worker. Open the app from the main URL after restarting the server.

After updating upstream, run these checks from the repository root.

- `node --test tests/game-system-databases.mjs tests/coc-routes.mjs`
- `npm run typecheck`
- `npm test`

Run schema upgrades against disposable copies first. Both stores follow
PRM's SQLITE_SCHEMA_VERSION. Do not copy the D&D schema into this module.
