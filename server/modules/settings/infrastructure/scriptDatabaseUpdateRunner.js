const { spawn } = require("child_process");
const { createHash } = require("crypto");
const fs = require("fs/promises");
const path = require("path");

const PROGRESS_LINE_PREFIX = "__PRM_PROGRESS__:";

const DATABASE_UPDATE_STEPS = Object.freeze({
	"database:update": path.join("scripts", "update-5etools-data.mjs"),
	"database:download-tokens": path.join(
		"scripts",
		"download-missing-bestiary-tokens.mjs",
	),
});

function hashDatabaseJson(content) {
	let normalized;
	try {
		normalized = JSON.stringify(JSON.parse(content.toString("utf8")));
	} catch (error) {
		if (!(error instanceof SyntaxError)) throw error;
		// An update can replace malformed local data with valid JSON.
		normalized = content;
	}
	return createHash("sha256").update(normalized).digest();
}

function createDatabaseFingerprintReader(rootDir) {
	const databaseDir = path.join(rootDir, "database");

	return async function readDatabaseFingerprint() {
		const files = await fs.readdir(databaseDir, {
			recursive: true,
			withFileTypes: true,
		}).catch((error) => {
			if (error.code === "ENOENT" && error.path === databaseDir) return [];
			throw error;
		});
		const filePaths = files
			.filter((entry) => entry.isFile())
			.map((entry) => path.join(entry.parentPath, entry.name))
			.sort();
		const hash = createHash("sha256");
		for (const filePath of filePaths) {
			hash.update(JSON.stringify(path.relative(databaseDir, filePath)));
			// The updater rewrites JSON and only adds missing token files.
			if (path.extname(filePath) === ".json") {
				hash.update(hashDatabaseJson(await fs.readFile(filePath)));
			}
		}
		return hash.digest("hex");
	};
}

function createLineReader(onLine) {
	let buffer = "";
	return {
		push(chunk) {
			buffer += String(chunk || "");
			const lines = buffer.split(/\r?\n/);
			buffer = lines.pop() ?? "";
			for (const line of lines) {
				onLine(line);
			}
		},
		flush() {
			if (!buffer) return;
			const remaining = buffer;
			buffer = "";
			onLine(remaining);
		},
	};
}

function createScriptDatabaseUpdateRunner({
	rootDir,
	execPath = process.execPath,
	spawnImpl = spawn,
}) {
	return async function runStep({ stepId, onProgress, onLog } = {}) {
		const scriptRelativePath = DATABASE_UPDATE_STEPS[stepId];
		if (!scriptRelativePath) {
			throw new Error(`Unknown database update step: ${String(stepId || "")}`);
		}

		const scriptPath = path.join(rootDir, scriptRelativePath);
		return new Promise((resolve, reject) => {
			let settled = false;
			let lastStderrLine = "";

			const child = spawnImpl(execPath, [scriptPath], {
				cwd: rootDir,
				env: { ...process.env, PRM_PROGRESS: "1" },
				stdio: ["ignore", "pipe", "pipe"],
				windowsHide: true,
			});

			const handleStdoutLine = (rawLine) => {
				const line = rawLine.replace(/\r$/, "");
				if (line.startsWith(PROGRESS_LINE_PREFIX)) {
					const jsonText = line.slice(PROGRESS_LINE_PREFIX.length);
					try {
						const parsed = JSON.parse(jsonText);
						if (typeof onProgress === "function") {
							onProgress(parsed);
						}
					} catch {
						// Ignore malformed progress lines.
					}
					return;
				}
				if (!line.trim()) return;
				if (typeof onLog === "function") {
					onLog({ stream: "stdout", text: line });
				}
			};

			const handleStderrLine = (rawLine) => {
				const line = rawLine.replace(/\r$/, "");
				if (!line.trim()) return;
				lastStderrLine = line.trim();
				if (typeof onLog === "function") {
					onLog({ stream: "stderr", text: line });
				}
			};

			const stdoutReader = createLineReader(handleStdoutLine);
			const stderrReader = createLineReader(handleStderrLine);

			if (child.stdout) {
				child.stdout.setEncoding?.("utf8");
				child.stdout.on("data", (chunk) => stdoutReader.push(chunk));
			}
			if (child.stderr) {
				child.stderr.setEncoding?.("utf8");
				child.stderr.on("data", (chunk) => stderrReader.push(chunk));
			}

			child.on("error", (error) => {
				if (settled) return;
				settled = true;
				reject(error);
			});

			child.on("close", (code, signal) => {
				stdoutReader.flush();
				stderrReader.flush();
				if (settled) return;
				settled = true;
				if (code === 0) {
					resolve({ exitCode: 0 });
					return;
				}
				const message =
					lastStderrLine ||
					`Command "${stepId}" failed with exit code ${code ?? signal ?? "unknown"}`;
				reject(new Error(message));
			});
		});
	};
}

module.exports = {
	PROGRESS_LINE_PREFIX,
	DATABASE_UPDATE_STEPS,
	createDatabaseFingerprintReader,
	createScriptDatabaseUpdateRunner,
};
