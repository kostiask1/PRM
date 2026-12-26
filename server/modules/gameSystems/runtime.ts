import { Worker, workerData, parentPort } from "node:worker_threads";
import type { Express } from "express";
import path from "node:path";
import storage from "../../storage.ts";

export const coc = workerData?.system === "coc7";

// Each runtime owns the original routers, SQLite connection, realtime clients,
// history and image tree. Only settings requests cross the boundary.
export function mountSystems(app: Express, port: number) {
	let ready: Promise<number> | undefined;
	function launch() {
		const worker = new Worker(new URL("../../server.ts", import.meta.url), {
			workerData: { system: "coc7", mainPort: port },
			env: { ...process.env, PORT: String(Number(process.env.PRM_COC_PORT) || (port > 65000 ? port - 100 : port + 100)),
				LOCALAPPDATA: path.join(storage.DATA_DIR, "systems", "coc7"),
				PRM_DATA_DIR: path.join(storage.DATA_DIR, "systems", "coc7") },
		});
		return new Promise<number>((resolve, reject) => {
			worker.once("message", resolve);
			worker.on("error", error => { console.error(error); reject(error); });
			worker.on("exit", () => { ready = undefined; reject(new Error("CoC server stopped")); });
		});
	}
	app.get("/api/game-system", async (req, res, next) => {
		res.set("Cache-Control", "no-store");
		try {
			if (coc) res.json({ id: "coc7", mainPort: workerData.mainPort });
			else if (req.query.open === "coc7") res.json({ id: "dnd55", port: await (ready ??= launch()) });
			else res.json({ id: "dnd55" });
		} catch (err) { next(err); }
	});
	if (!coc) return;
	// An empty reference library is valid. Never run the D&D installer here.
	app.post("/api/settings/database/initialize", (_req, res) => { res.json({ sources: [{source:"COC7",name:"Call of Cthulhu 7e"}] }); });
	app.use("/api/settings/database/update", (_req, res) => { res.sendStatus(403); });
	app.use(["/api/ai", "/api/drive"], (_req, res) => { res.sendStatus(403); });
	app.all("/api/settings", async (req, res, next) => {
		if (req.method !== "GET" && req.method !== "PATCH") return next();
		try {
			const host = process.env.PRM_HOST === "::1" ? "[::1]" : "127.0.0.1";
			const patch = { ...req.body };
			delete patch.campaignAiBasePrompts;
			delete patch.campaignImagePromptBasePrompts;
			const result = await fetch("http://" + host + ":" + workerData.mainPort + "/api/settings", {
				method: req.method, headers: { "Content-Type": "application/json" },
				body: req.method === "PATCH" ? JSON.stringify(patch) : undefined,
			});
			const settings = await result.json() as Record<string, unknown>;
			res.status(result.status).json({ ...settings, campaignAiBasePrompts: {}, campaignImagePromptBasePrompts: {} });
		} catch (err) { next(err); }
	});
}

export function notifyReady(port: number) {
	if (coc) parentPort?.postMessage(port);
}
