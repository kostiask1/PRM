import assert from "node:assert/strict";
import { mkdtemp, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createSqliteStorage } from "../server/storage.ts";
import { createSystemDatabases } from "../server/modules/gameSystems/databases.ts";

test("system databases isolate campaigns, sessions, previews and restarts", async () => {
	const dataDir = await mkdtemp(path.join(os.tmpdir(), "prm-systems-"));
	const storage = createSqliteStorage({ dataDir });
	const registry = createSystemDatabases(storage);
	try {
		await assert.rejects(registry.open("../dnd55"), /Unknown game system/);
		const [coc, same] = await Promise.all([registry.open("coc7"), registry.open("coc7")]);
		assert.equal(coc, same);
		assert.equal(coc.databasePath, path.join(dataDir, "systems", "coc7", "coc7.sqlite"));
		assert.ok((await stat(coc.imagesDir)).isDirectory());
		await assert.rejects(stat(storage.DB_PATH), { code: "ENOENT" });

		const dnd = await registry.open("dnd55");
		assert.notEqual(coc.imagesDir, dnd.imagesDir);
		const create = (db, description) => db.campaigns.create({ payload: { name: "Arkham", description } });
		const { slug } = await create(dnd, "Dragon");
		assert.deepEqual(await coc.campaigns.list(), []);
		await assert.rejects(coc.sessions.create({ campaignSlug: slug }), { status: 404 });
		const investigation = await create(coc, "Mythos");
		assert.equal(investigation.slug, slug);
		assert.equal(investigation.notes.length, 1);
		const session = { campaignSlug: slug, payload: { name: "Arrival", data: {
			scenes: [{ id: 1, name: "Harbor" }], notes: [{ id: 2, text: "Fog" }],
		} } };
		const [first, second] = await Promise.all([coc.sessions.create(session), coc.sessions.create(session)]);
		assert.notEqual(first.fileName, second.fileName);
		assert.notEqual(first.order, second.order);
		assert.deepEqual(await dnd.sessions.list({ campaignSlug: slug }), []);
		const ref = { campaignSlug: slug, fileName: first.fileName };
		const data = { ...session.payload.data, notes: [{ id: 2, text: "Mist" }] };
		await coc.sessions.update({ ...ref, patch: { _revision: first._revision, data } });
		await assert.rejects(coc.sessions.update({ ...ref, patch: { _revision: first._revision, data } }), { status: 409 });

		await dnd.preview(slug, async () => {
			await dnd.campaigns.update({ slug, patch: { description: "Preview" } });
			assert.equal((await coc.campaigns.get(slug)).description, "Mythos");
			await coc.preview(slug, async () => {
				assert.equal((await dnd.campaigns.get(slug)).description, "Preview");
				await coc.campaigns.update({ slug, patch: { description: "Temporary" } });
			});
			assert.equal((await coc.campaigns.get(slug)).description, "Mythos");
		});
		await registry.close();
		assert.equal((await storage.readCampaign(slug)).description, "Dragon");
		const reopened = await registry.open("coc7");
		assert.deepEqual((await reopened.sessions.get(ref)).data, data);
		await reopened.campaigns.remove({ slug });
		assert.deepEqual(await reopened.sessions.list({ campaignSlug: slug }), []);
		assert.equal((await storage.readCampaign(slug)).description, "Dragon");
	} finally {
		await registry.close();
		storage.close();
		await rm(dataDir, { recursive: true, force: true });
	}
});
