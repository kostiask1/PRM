import fs from "node:fs/promises";
import path from "node:path";
import type { Express } from "express";
import storage from "../../storage.ts";
import { coc } from "./runtime.ts";

const directory = path.join(storage.DATA_DIR, "database");

export async function initializeCocCatalog() {
	if (!coc) return;
	await fs.cp(path.join(import.meta.dirname, "catalog"), directory, {recursive: true, force: false});
}

export function mountCocCatalog(app: Express) {
	if (!coc) return;
	app.get("/api/coc7/reference", async (_req, res, next) => {
		try {
			const rules = await storage.readJson(path.join(directory, "reference.json"));
			const skills = await storage.readJson(path.join(directory, "skills.json"));
			res.set("Cache-Control", "no-store").json({rules, skills});
		} catch (error) { next(error); }
	});
	app.get("/api/coc7/deep-one.png", (_req, res) => res.sendFile(path.join(directory, "deep-one.png")));
}
