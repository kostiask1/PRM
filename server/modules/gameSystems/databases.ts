import path from "node:path";
import storage, { createSqliteStorage, type SqliteStorage } from "../../storage.ts";
import { SQLITE_SCHEMA_VERSION } from "../../db/schema.ts";
import { createCampaignCommands } from "../campaign/application/campaignCommands.ts";
import { createSqliteCampaignRepository } from "../campaign/infrastructure/sqliteCampaignRepository.ts";
import { createSessionCommands } from "../session/application/sessionCommands.ts";
import { createSqliteSessionRepository } from "../session/infrastructure/sqliteSessionRepository.ts";

function bindDatabase(db: SqliteStorage) {
	const campaigns = createCampaignCommands(createSqliteCampaignRepository(db));
	const sessions = createSessionCommands(createSqliteSessionRepository(db));
	return {
		schemaVersion: SQLITE_SCHEMA_VERSION,
		databasePath: db.DB_PATH,
		imagesDir: db.IMAGES_DIR,
		campaigns: {
			...campaigns,
			get: db.readCampaign,
			create: (input: Parameters<typeof campaigns.create>[0]) =>
				db.getDb().asyncTransaction(() => campaigns.create(input)),
		},
		sessions: {
			...sessions,
			create: (input: Parameters<typeof sessions.create>[0]) =>
				db.getDb().asyncTransaction(async () => {
					if (!(await db.campaignExists(input.campaignSlug))) {
						throw Object.assign(new Error("Campaign not found."), { status: 404 });
					}
					return sessions.create(input);
				}),
		},
		search: db.searchCampaignContent,
		preview: db.withCampaignPreview,
	};
}

export type SystemDatabase = ReturnType<typeof bindDatabase>;

export function createSystemDatabases(dnd: SqliteStorage) {
	const dataDir = path.join(dnd.DATA_DIR, "systems", "coc7");
	// Never derive a directory from a request or fall back to the D&D database.
	const stores = new Map<string, SqliteStorage>([
		["dnd55", dnd],
		["coc7", createSqliteStorage({ dataDir, rootDir: dataDir, dbPath: path.join(dataDir, "coc7.sqlite") })],
	]);
	const opened = new Map<string, Promise<SystemDatabase>>();

	async function open(id: string): Promise<SystemDatabase> {
		const db = stores.get(id);
		if (!db) throw new Error("Unknown game system");
		const existing = opened.get(id);
		if (existing) return existing;
		const pending = db.initializeStorage().then(() => bindDatabase(db)).catch((error) => {
			opened.delete(id);
			if (db !== dnd) db.close();
			throw error;
		});
		opened.set(id, pending);
		return pending;
	}

	return {
		open,
		// D&D is owned by the original application and has its own lifecycle.
		async close() {
			await Promise.allSettled(opened.values());
			for (const db of stores.values()) if (db !== dnd) db.close();
			opened.clear();
		},
	};
}

export const systemDatabases = createSystemDatabases(storage);
