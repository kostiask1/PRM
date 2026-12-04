const DATABASE_UPDATE_STEP_IDS = Object.freeze([
	"database:update",
	"database:download-tokens",
]);

function clamp(value, min, max) {
	return Math.min(max, Math.max(min, value));
}

function createPendingStep(id) {
	return {
		id,
		status: "pending",
		percent: 0,
		startedAt: null,
		finishedAt: null,
		exitCode: null,
		summary: null,
		highlights: [],
		error: null,
		progress: null,
		logs: [],
		truncatedLogsCount: 0,
	};
}

function createIdleState() {
	return {
		runId: 0,
		status: "idle",
		changed: false,
		percent: 0,
		currentStepId: null,
		startedAt: null,
		finishedAt: null,
		error: null,
		steps: DATABASE_UPDATE_STEP_IDS.map(createPendingStep),
	};
}

function cloneState(state) {
	return {
		...state,
		steps: state.steps.map((step) => ({
			...step,
			highlights: [...step.highlights],
			progress: step.progress ? { ...step.progress } : null,
			logs: step.logs.map((entry) => ({ ...entry })),
		})),
	};
}

function computeStepPercent(stepId, progress, currentPercent) {
	if (!progress || typeof progress !== "object") return currentPercent;
	const phase = typeof progress.phase === "string" ? progress.phase : "";
	const completed = Number(progress.completed) || 0;
	const total = Number(progress.total) || 0;
	let computed = currentPercent;

	if (stepId === "database:update") {
		switch (phase) {
			case "listing":
				computed = 5;
				break;
			case "downloading":
				computed = clamp(
					5 + Math.round((completed / Math.max(1, total)) * 65),
					5,
					70,
				);
				break;
			case "applying":
				computed = 74;
				break;
			case "reference":
				computed = 78;
				break;
			case "tokens":
				computed =
					total > 0
						? clamp(78 + Math.round((completed / total) * 10), 78, 88)
						: 86;
				break;
			case "materialize":
				computed = 90;
				break;
			case "bundle":
				computed = 95;
				break;
			case "complete":
				computed = 100;
				break;
			default:
				break;
		}
	} else if (stepId === "database:download-tokens") {
		switch (phase) {
			case "tokens-init":
				computed = 5;
				break;
			case "tokens":
				computed =
					total > 0
						? clamp(5 + Math.round((completed / total) * 94), 5, 99)
						: 95;
				break;
			case "complete":
				computed = 100;
				break;
			default:
				break;
		}
	}

	return Math.max(currentPercent, computed);
}

function computeOverallPercent(steps) {
	if (steps.length === 0) return 0;
	const sum = steps.reduce((acc, step) => acc + (Number(step.percent) || 0), 0);
	return Math.round(sum / steps.length);
}

function createDatabaseUpdateCommands({
	runStep,
	readDatabaseFingerprint,
	now = () => new Date().toISOString(),
	maxLogsPerStep = 250,
}) {
	let state = createIdleState();
	const listeners = new Set();
	let logSeq = 0;

	function emit() {
		const snapshot = cloneState(state);
		for (const listener of listeners) {
			try {
				listener(snapshot);
			} catch {
				// Ignore broken subscribers.
			}
		}
	}

	function appendStepLog(step, stream, text) {
		const normalizedText = String(text || "");
		if (!normalizedText) return;
		logSeq += 1;
		if (step.logs.length >= maxLogsPerStep) {
			step.logs.shift();
			step.truncatedLogsCount += 1;
		}
		step.logs.push({
			id: logSeq,
			stepId: step.id,
			stream: stream === "stderr" ? "stderr" : "stdout",
			text: normalizedText,
			timestamp: now(),
		});

		if (stream === "stdout" && /^(Downloaded|Done):/i.test(normalizedText)) {
			if (step.highlights.length < 20) {
				step.highlights.push(normalizedText);
			}
			if (/^Done:/i.test(normalizedText)) {
				step.summary = normalizedText;
			}
		}
	}

	function getLastStdoutLine(step) {
		for (let index = step.logs.length - 1; index >= 0; index -= 1) {
			if (step.logs[index].stream === "stdout") {
				return step.logs[index].text;
			}
		}
		return null;
	}

	async function runPipeline() {
		let initialFingerprint;
		let changed = false;
		for (let index = 0; index < state.steps.length; index += 1) {
			const step = state.steps[index];
			step.status = "running";
			step.startedAt = now();
			state.currentStepId = step.id;
			emit();

			try {
				if (index === 0) {
					initialFingerprint = await readDatabaseFingerprint();
				}
				const result = await runStep({
					stepId: step.id,
					onProgress: (progress) => {
						if (!progress || typeof progress !== "object") return;
						step.progress = { ...progress };
						step.percent = computeStepPercent(step.id, progress, step.percent);
						state.percent = computeOverallPercent(state.steps);
						emit();
					},
					onLog: ({ stream, text }) => {
						appendStepLog(step, stream, text);
						emit();
					},
				});
				if (index === state.steps.length - 1) {
					changed = (await readDatabaseFingerprint()) !== initialFingerprint;
				}

				step.status = "completed";
				step.percent = 100;
				step.exitCode = result?.exitCode ?? 0;
				step.finishedAt = now();
				if (!step.summary) {
					step.summary = getLastStdoutLine(step);
				}
				state.percent = computeOverallPercent(state.steps);
				emit();
			} catch (error) {
				const errorMessage = error?.message || "Command failed.";
				step.status = "failed";
				step.error = errorMessage;
				step.finishedAt = now();
				for (let rest = index + 1; rest < state.steps.length; rest += 1) {
					state.steps[rest].status = "skipped";
				}
				state.status = "failed";
				state.currentStepId = null;
				state.error = errorMessage;
				state.finishedAt = now();
				state.percent = computeOverallPercent(state.steps);
				emit();
				return;
			}
		}

		state.status = "completed";
		state.changed = changed;
		state.percent = 100;
		state.currentStepId = null;
		state.finishedAt = now();
		emit();
	}

	return {
		getState() {
			return cloneState(state);
		},
		subscribe(listener) {
			if (typeof listener !== "function") return () => {};
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		start() {
			if (state.status === "running") {
				return {
					started: false,
					alreadyRunning: true,
					state: cloneState(state),
				};
			}

			state = {
				runId: state.runId + 1,
				status: "running",
				changed: false,
				percent: 0,
				currentStepId: DATABASE_UPDATE_STEP_IDS[0],
				startedAt: now(),
				finishedAt: null,
				error: null,
				steps: DATABASE_UPDATE_STEP_IDS.map(createPendingStep),
			};
			emit();
			void runPipeline();
			return {
				started: true,
				alreadyRunning: false,
				state: cloneState(state),
			};
		},
	};
}

module.exports = {
	DATABASE_UPDATE_STEP_IDS,
	createDatabaseUpdateCommands,
};
