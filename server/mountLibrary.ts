import type { Express, NextFunction, Request, Response } from "express";
import type { SystemContext } from "./modules/gameSystems/databases.ts";
import { createWriteGuard } from "./modules/backups/libraryGate.ts";
import { createHistoryTracking } from "./modules/history/http/historyTrackingMiddleware.ts";
import { createAiRouter } from "./routes/ai.ts";
import { createAssetsRouter } from "./routes/assets.ts";
import { createBackupsRouter } from "./routes/backups.ts";
import { createBestiaryRouter } from "./routes/bestiary.ts";
import { createCampaignsRouter } from "./routes/campaigns.ts";
import { createEncounterTemplatesRouter } from "./routes/encounterTemplates.ts";
import { createHistoryRouter } from "./routes/history.ts";
import { createImagesRouter } from "./routes/images.ts";
import { createRandomTablesRouter } from "./routes/randomTables.ts";
import { createSessionsRouter } from "./routes/sessions.ts";
import { createSettingsRouter } from "./routes/settings.ts";
import { createSpellsRouter } from "./routes/spells.ts";
import { createWebEmbedRouter } from "./routes/webEmbed.ts";

export function mountLibrary(app: Express, context: SystemContext) {
	const { storage, drive, realtime, historyService, libraryGate, catalog } = context;
	catalog?.mount(app);
	if (!("databaseUpdates" in context.manifest && context.manifest.databaseUpdates)) {
		app.post("/api/settings/database/initialize", (_req, res) => { res.json({ sources: catalog?.sources ?? [] }); });
		app.use("/api/settings/database/update", (_req, res) => { res.sendStatus(403); });
	}
	app.use("/api/drive", drive.router);
	app.use("/api", drive.waitForSync);
	app.use("/api", createWriteGuard(libraryGate));
	app.use(realtime.realtimeMiddleware);
	// Acquire before history tracking so the before/after snapshots see the same image tree.
	function guardArchiveMutation(_req: Request, res: Response, next: NextFunction): void {
		void storage.withArchiveLock(async () => {
			if (res.destroyed || res.writableEnded) return;
			await new Promise<void>((resolve) => {
				const release = () => {
					res.off("finish", release);
					res.off("close", release);
					resolve();
				};
				res.once("finish", release);
				res.once("close", release);
				next();
			});
		}).catch(next);
	}

	app.post([
		"/api/campaigns",
		"/api/campaigns/reorder",
		"/api/campaigns/:slug/images/*",
		"/api/images/move",
		"/api/images/delete",
		"/api/history/undo",
		"/api/history/redo",
	], guardArchiveMutation);
	app.patch(["/api/campaigns/:slug", "/api/campaigns/:slug/images/*"], guardArchiveMutation);
	app.delete("/api/campaigns/:slug", guardArchiveMutation);
	app.use(createHistoryTracking(historyService));

	app.get("/api/health", async (_req, res) => {
		res.json({ ok: true });
	});

	app.use(createAssetsRouter(context));
	app.use("/api", createHistoryRouter(context));
	app.use("/api", createBackupsRouter({ context, historyService }));
	app.use("/api/settings", createSettingsRouter(context));
	app.use("/api", createImagesRouter(context));
	app.use("/api/campaigns", createCampaignsRouter(context));
	app.use(
		"/api/campaigns/:slug/sessions",
		(req: Request, _res: Response, next: NextFunction) => {
			req.campaignSlug = req.params.slug as string;
			next();
		},
		createSessionsRouter(context),
	);
	app.use("/api/bestiary", createBestiaryRouter(context));
	app.use("/api/random-tables", createRandomTablesRouter(context));
	app.use("/api/encounter-templates", createEncounterTemplatesRouter(context));
	app.use("/api/spells", createSpellsRouter(context));
	app.use("/api/web-embed", createWebEmbedRouter());
	if (context.assistant) app.use("/api/ai", createAiRouter(context.assistant, historyService));
	else app.use("/api/ai", (_req, res) => { res.sendStatus(403); });
}
