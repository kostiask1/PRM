import { installBeasts } from "./installBeasts.ts";
import { createHash, randomUUID } from "node:crypto";
import legacy from "./legacyCatalogHashes.json" with { type: "json" };
import fs from "node:fs/promises";
import path from "node:path";
import type { Express } from "express";
import storage from "../../storage.ts";
import { coc } from "./runtime.ts";

const directory = path.join(storage.DATA_DIR, "database");

type Entry = {name:string; tab?:string};
const key = (row:Entry) => (row.tab ?? "skills") + "/" + row.name;

// Upgrade only untouched entries from the original short catalog.
async function expandLegacyEntries(file:string) {
	const target = path.join(directory, file);
	const data = JSON.parse(await fs.readFile(target, "utf8"));
	const rows:Entry[] = data.skill ?? data;
	const stock = JSON.parse(await fs.readFile(path.join(import.meta.dirname, "catalog", file), "utf8"));
	const replacements = new Map<string,Entry>((stock.skill ?? stock).map((row:Entry)=>[key(row),row]));
	let changed = false;
	for (const [index,row] of rows.entries()) {
		const id = key(row);
		const replacement = replacements.get(id);
		if (replacement && Object.hasOwn(legacy,id) &&
			createHash("sha256").update(JSON.stringify(row)).digest("hex") === legacy[id as keyof typeof legacy]) {
			rows[index] = replacement;
			changed = true;
		}
	}
	if (!changed) return;
	const temp = target + "." + randomUUID();
	try {
		await fs.writeFile(temp, JSON.stringify(data,null,"\t")+"\n");
		await fs.rename(temp,target);
	} finally {
		await fs.rm(temp,{force:true});
	}
}

export async function initializeCocCatalog() {
	if (!coc) return;
	await fs.cp(path.join(import.meta.dirname, "catalog"), directory, {recursive: true, force: false});
	await expandLegacyEntries("reference.json");
	await expandLegacyEntries("skills.json");
	await installBeasts(directory);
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
