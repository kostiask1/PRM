import express from "express";
import { checkWebEmbedUrl } from "../modules/web-embed/checkWebEmbed.ts";

export function createWebEmbedRouter() {
	const router = express.Router();

	router.get("/check", async (req, res) => {
		const rawUrl = typeof req.query.url === "string" ? req.query.url : "";
		const host = req.get("host");
		const requestOrigin = req.get("origin") || (host ? `${req.protocol}://${host}` : "");
		const result = await checkWebEmbedUrl(rawUrl, requestOrigin);
		if (result.code === "invalid_url") {
			res.status(400).json(result);
			return;
		}
		res.json(result);
	});

	return router;
}
