import assert from "node:assert/strict";
import { mkdtemp, rm, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import express from "express";
import { once } from "node:events";

test("CoC HTTP writes stay isolated and reject stale sessions", async () => {
	const dir = await mkdtemp(path.join(os.tmpdir(), "prm-http-"));
	process.env.PRM_DATA_DIR = dir;
	const { default: router } = await import("../server/modules/gameSystems/cocRoutes.ts");
	const { systemDatabases } = await import("../server/modules/gameSystems/databases.ts");
	const db = await systemDatabases.open("coc7");
	assert.equal(db.databasePath, path.join(dir, "systems", "coc7", "coc7.sqlite"));
	const server = express().use(express.json()).use(router)
		.use((err, req, res, next) => res.sendStatus(err.status || err.statusCode || 500))
		.listen(0, "127.0.0.1");
	try {
		await once(server, "listening");
		async function call(url, method = "GET", body, expected = 200, system = "coc7") {
			const res = await fetch("http://127.0.0.1:" + server.address().port + url, {
				method, headers: {"Content-Type":"application/json","X-PRM-System":system}, body:JSON.stringify(body),
			});
			assert.equal(res.status, expected, method + " " + url);
			if (res.ok && expected !== 204) return res.json();
		}
		await call("/", "POST", {name:"Invalid"}, 400, "dnd55");
		const c = await call("/", "POST", {name:"Аркгем"}, 201);
		const root = "/" + c.slug;
		await call(root, "PATCH", {name:c.name, description:"Intro", completed:false, notes:[]});
		assert.equal((await call("/"))[0].description, "Intro");
		const folder = root + "/sessions";
		const s = await call(folder, "POST", {name:"Dock"}, 201);
		const url = folder + "/" + encodeURIComponent(s.fileName);
		const original = await call(url);
		await call(url, "PATCH", {...original, data:{notes:[], scenes:[{id:"a",name:"Pier",notes:[]}]}});
		await call(url, "PATCH", original, 409);
		assert.equal((await call(url)).data.scenes[0].name, "Pier");
		await call(url, "DELETE", {}, 204);
		assert.deepEqual(await call(folder), []);
		await call(root, "DELETE", {}, 204);
		assert.deepEqual(await call("/"), []);
		await assert.rejects(stat(path.join(dir,"prm.sqlite")), {code:"ENOENT"});
	} finally {
		server.close();
		await systemDatabases.close();
		await rm(dir, {recursive:true, force:true});
	}
});
