import express from "express";
import { systemDatabases } from "./databases.ts";
import { sanitizeName } from "../../storage/paths.ts";

const router = express.Router();

function bad(message = "Invalid data."): never {
	throw Object.assign(new Error(message), { status: 400 });
}

function title(value: unknown) {
	return typeof value === "string" && sanitizeName(value) || bad("Name is required.");
}

function notes(value: unknown) {
	if (!Array.isArray(value)) bad();
	return value.map(note => {
		if (!note || typeof note.text !== "string" || typeof note.title !== "string" ||
			!["string", "number"].includes(typeof note.id)) bad();
		return { id: note.id, title: note.title, text: note.text, collapsed: !!note.collapsed };
	});
}

router.use((req, res, next) => {
	if (req.method !== "GET" && (!req.is("application/json") ||
		req.get("X-PRM-System") !== "coc7" || !req.body || typeof req.body !== "object")) {
		return res.status(400).json({ error: "Expected a CoC JSON request." });
	}
	next();
});

router.param("slug", (_req, _res, next, value) => {
	if (!/^[\p{L}\p{N}-]+$/u.test(value)) return next(Object.assign(new Error("Invalid campaign."), { status: 400 }));
	next();
});
router.param("file", (_req, _res, next, value) => {
	if (/[\\/\x00]/.test(value) || !value.endsWith(".json")) return next(Object.assign(new Error("Invalid session."), { status: 400 }));
	next();
});

function handle(action: (req: express.Request, res: express.Response) => Promise<void>): express.RequestHandler {
	return (req, res, next) => { void action(req, res).catch(next); };
}

const open = () => systemDatabases.open("coc7");
router.get("/", handle(async (_, res) => {
	res.json(await (await open()).campaigns.list());
}));
router.post("/", handle(async (req, res) => {
	const { name, description } = req.body;
	res.status(201).json(await (await open()).campaigns.create({ payload: { name: title(name), description } }));
}));
router.patch("/:slug", handle(async (req, res) => {
	const { name, description, completed } = req.body;
	if (typeof description !== "string" || typeof completed !== "boolean") bad();
	const patch = { name: title(name), description, completed, notes: notes(req.body.notes) };
	res.json(await (await open()).campaigns.update({ slug: String(req.params.slug), patch }));
}));
router.delete("/:slug", handle(async (req, res) => {
	await (await open()).campaigns.remove({ slug: String(req.params.slug) });
	res.sendStatus(204);
}));
router.get("/:slug/sessions", handle(async (req, res) => {
	res.json(await (await open()).sessions.list({ campaignSlug: String(req.params.slug) }));
}));
router.post("/:slug/sessions", handle(async (req, res) => {
	const payload = { name: title(req.body.name), data: { notes: [], scenes: [] } };
	res.status(201).json(await (await open()).sessions.create({ campaignSlug: String(req.params.slug), payload }));
}));
router.get("/:slug/sessions/:file", handle(async (req, res) => {
	res.json(await (await open()).sessions.get({ campaignSlug: String(req.params.slug), fileName: String(req.params.file) }));
}));
router.patch("/:slug/sessions/:file", handle(async (req, res) => {
	const { name, data, _revision } = req.body;
	if (!Array.isArray(data?.scenes) || typeof _revision !== "string") bad();
	const scenes = data.scenes.map((scene: {id: string; name: string; notes: unknown}) => {
		if (!scene || typeof scene.id !== "string" || typeof scene.name !== "string") bad();
		return { id: scene.id, name: scene.name, notes: notes(scene.notes) };
	});
	const patch = { name: title(name), _revision, data: { notes: notes(data.notes), scenes } };
	res.json(await (await open()).sessions.update({ campaignSlug: String(req.params.slug), fileName: String(req.params.file), patch }));
}));
router.delete("/:slug/sessions/:file", handle(async (req, res) => {
	await (await open()).sessions.remove({ campaignSlug: String(req.params.slug), fileName: String(req.params.file) });
	res.sendStatus(204);
}));

export default router;
