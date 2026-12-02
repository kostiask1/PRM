const fs = require("node:fs/promises");
const path = require("node:path");
const { isDeepStrictEqual } = require("node:util");

function conflict(message) {
	return Object.assign(new Error(message), { status: 409, code: "AI_PLAN_CONFLICT" });
}

function createChatPlanJournal({ root, storage, readResource, writeResource, isCommitted }) {
	let queued = Promise.resolve();
	const fileFor = (id) => path.join(root, `${encodeURIComponent(String(id))}.json`);

	function serialize(action) {
		const next = queued.then(action);
		queued = next.catch(() => {});
		return next;
	}

	async function rollback(file, journal, writtenCount = journal.resources.length) {
		const candidates = journal.resources.slice(0, writtenCount);
		const pending = [];
		for (const resource of [...candidates].reverse()) {
			const current = await readResource(resource);
			if (isDeepStrictEqual(current, resource[journal.source])) continue;
			if (!isDeepStrictEqual(current, resource[journal.destination])) {
				pending.push(resource.id);
				continue;
			}
			await writeResource(resource, resource[journal.source] ?? null);
		}
		if (pending.length) {
			await storage.writeJson(file, { ...journal, resources: candidates, recoveryConflicts: pending });
			throw conflict("Campaign changes prevent automatic recovery of the AI plan.");
		}
		await fs.rm(file, { force: true });
	}

	async function recover(file, writtenCount) {
		if (!(await storage.exists(file))) return;
		const journal = await storage.readJson(file);
		if (await isCommitted(journal)) {
			await fs.rm(file, { force: true });
		} else {
			await rollback(file, journal, writtenCount);
		}
	}

	function execute({ id, campaign, destination, resources, prepare, commit }) {
		return serialize(async () => {
			const file = fileFor(id);
			await recover(file);
			const priorResult = await prepare();
			if (priorResult) return priorResult;
			const source = destination === "after" ? "before" : "after";
			for (const resource of resources) {
				if (!isDeepStrictEqual(await readResource(resource), resource[source])) {
					throw conflict(`The resource ${resource.label || resource.id} changed after the AI plan was prepared.`);
				}
			}
			const journal = { id, campaign, source, destination, resources };
			await storage.writeJson(file, journal);
			let attemptedCount = 0;
			try {
				for (const resource of resources) {
					if (!isDeepStrictEqual(await readResource(resource), resource[source])) {
						throw conflict(`The resource ${resource.label || resource.id} changed while applying the AI plan.`);
					}
					attemptedCount += 1;
					await writeResource(resource, resource[destination] ?? null);
				}
				return await commit();
			} finally {
				await recover(file, attemptedCount);
			}
		});
	}

	function recoverAll(onConflict) {
		return serialize(async () => {
			if (!(await storage.exists(root))) return;
			for (const entry of await fs.readdir(root, { withFileTypes: true })) {
				if (!entry.isFile() || !entry.name.endsWith(".json")) continue;
				try {
					await recover(path.join(root, entry.name));
				} catch (error) {
					if (error.code !== "AI_PLAN_CONFLICT") throw error;
					onConflict(error);
				}
			}
		});
	}

	function afterRecovery(id, action) {
		return serialize(async () => {
			await recover(fileFor(id));
			return action();
		});
	}

	return { execute, recoverAll, afterRecovery };
}

module.exports = { createChatPlanJournal };
