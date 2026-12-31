import {
	getCharacterDisplayName,
	getLocationDisplayName,
} from "../../../ai/entityDisplayUtils.ts";
import { coerceAiText as asText } from "../../../ai/textUtils.ts";

function escapeRegExp(value: unknown): string {
	return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeMentionCandidates(names: unknown[] = []): string[] {
	return Array.from(
		new Set(
			names.map((name) => asText(name)).filter((name) => name.length >= 2),
		),
	).sort((a, b) => b.length - a.length);
}

function wrapMentionsInText(text: string, names: string[]): string {
	if (!text || !names.length) return text;
	let output = String(text);

	for (const name of names) {
		const pattern = new RegExp(
			`(?<![\\p{L}\\p{N}_\\[])${escapeRegExp(name)}(?![\\p{L}\\p{N}_\\]])`,
			"giu",
		);
		output = output.replace(pattern, (match, offset: number, source: string) => {
			const before = source[offset - 1];
			const after = source[offset + match.length];
			if (before === "[" && after === "]") return match;
			return `[${match}]`;
		});
	}

	return output;
}

function isNonEmptyString(value: unknown): value is string {
	return typeof value === "string" && Boolean(value);
}

function collapseNestedMentionBrackets(text: string): string {
	if (!isNonEmptyString(text)) return text;
	let output = text;

	// Collapse repeated opening/closing mention brackets: [[Name]] -> [Name]
	for (let i = 0; i < 5; i += 1) {
		const next = output.replace(/\[\s*\[+/g, "[").replace(/\]+\s*\]/g, "]");
		if (next === output) break;
		output = next;
	}

	return output;
}

function normalizeNameForMatch(value: unknown): string {
	return String(value || "")
		.toLowerCase()
		.replace(/[`'\u2019]/g, "")
		.replace(/[^\p{L}\p{N}\s-]+/gu, " ")
		.replace(/\s+/g, " ")
		.trim();
}

function resolveCanonicalName(
	rawName: unknown,
	canonicalNames: string[],
): string | null {
	const raw = asText(rawName);
	if (!raw || !canonicalNames.length) return null;

	const exact = canonicalNames.find(
		(name) => normalizeNameForMatch(name) === normalizeNameForMatch(raw),
	);
	if (exact) return exact;

	return null;
}

const NOMINATIVE_ENDINGS = ["", "ий", "ій", "а", "я", "о", "е", "ь", "й", "и", "і"];
const INFLECTED_ENDINGS = new Set([
	"", "а", "я", "у", "ю", "ом", "ем", "єм", "ою", "ею", "єю",
	"і", "ї", "ові", "еві", "єві", "е", "є", "и", "ів", "їв", "ей",
	"ам", "ям", "ами", "ями", "ах", "ях", "ого", "ому", "им", "ім",
	"ої", "ій", "их", "іх", "ими", "іми",
]);
const WORD_LETTERS_PATTERN = /^[\p{L}-]+$/u;

function isInflectedWordMatch(rawWord: string, canonicalWord: string): boolean {
	if (rawWord === canonicalWord) return true;
	if (rawWord.length < 3 || canonicalWord.length < 3) return false;
	if (!WORD_LETTERS_PATTERN.test(rawWord) || !WORD_LETTERS_PATTERN.test(canonicalWord)) {
		return false;
	}
	for (const nomEnd of NOMINATIVE_ENDINGS) {
		if (!canonicalWord.endsWith(nomEnd)) continue;
		const stem = canonicalWord.slice(0, canonicalWord.length - nomEnd.length);
		if (stem.length < 3) continue;
		if (rawWord.startsWith(stem) && INFLECTED_ENDINGS.has(rawWord.slice(stem.length))) {
			return true;
		}
	}
	return false;
}

function resolveInflectedCanonicalName(
	rawName: unknown,
	canonicalNames: string[],
): string | null {
	const normalized = normalizeNameForMatch(rawName);
	if (!normalized || normalized.length < 3 || !canonicalNames.length) return null;
	const rawWords = normalized.split(" ").filter(Boolean);
	if (!rawWords.length) return null;

	const tier1 = canonicalNames.filter((name) => {
		const canonWords = normalizeNameForMatch(name).split(" ").filter(Boolean);
		if (canonWords.length !== rawWords.length) return false;
		return rawWords.every((word, index) => isInflectedWordMatch(word, canonWords[index]));
	});
	if (tier1.length === 1) return tier1[0];
	if (tier1.length > 1) return null;

	if (rawWords.length === 1) {
		const tier2 = canonicalNames.filter((name) => {
			const canonWords = normalizeNameForMatch(name).split(" ").filter(Boolean);
			return canonWords.length > 1 && isInflectedWordMatch(rawWords[0], canonWords[0]);
		});
		if (tier2.length === 1) return tier2[0];
	}

	return null;
}

function repairBracesInsideBrackets(text: string): string {
	if (!text) return text;
	return String(text).replace(
		/\[([^[\]{}\r\n]+)\{([^{}[\]\r\n]+)\}\]/g,
		(_full, name: string, label: string) => `[${name.trim()}]{${label.trim()}}`,
	);
}

function repairPipeMentions(text: string, names: string[]): string {
	if (!text || !names.length) return text;
	return String(text).replace(
		/\[([^[\]|\r\n]+)\|([^[\]|\r\n]+)\]/g,
		(full, rawName: string, rawLabel: string) => {
			const canonical =
				resolveCanonicalName(rawName, names) ??
				resolveInflectedCanonicalName(rawName, names);
			if (!canonical) return full;
			const visible = rawLabel.trim();
			return visible === canonical ? `[${canonical}]` : `[${canonical}]{${visible}}`;
		},
	);
}

function canonicalizeAliasedMention(part: string, names: string[]): string {
	const match = /^\[([^\]\n]+)\]\{((?:\\.|[^}\\\n])+)\}$/.exec(part);
	if (!match || !names.length) return part;
	const [, rawName, visibleLabel] = match;
	const canonical =
		resolveCanonicalName(rawName, names) ??
		resolveInflectedCanonicalName(rawName, names);
	if (!canonical) return part;
	return `[${canonical}]{${visibleLabel}}`;
}

function canonicalizeBracketedMentions(text: string, names: string[]): string {
	if (!text || !names.length) return text;
	return String(text).replace(/\[([^[\]]+)\]/g, (full, rawName: string) => {
		const canonical = resolveCanonicalName(rawName, names);
		if (canonical) return `[${canonical}]`;
		const inflectedCanonical = resolveInflectedCanonicalName(rawName, names);
		if (inflectedCanonical) return `[${inflectedCanonical}]{${rawName.trim()}}`;
		return full;
	});
}

function moveMentionSuffixIntoVisibleText(
	text: string,
	names: string[],
): string {
	if (!text || !names.length) return text;
	return String(text).replace(
		/\[([^[\n\]]+)\]([\p{L}\p{M}]+)/gu,
		(full, rawName: string, suffix: string) => {
			const canonical = resolveCanonicalName(rawName, names);
			if (!canonical) return full;
			return `[${canonical}]{${canonical}${suffix}}`;
		},
	);
}

export function processGeneratedTextMentions(
	text: unknown,
	names: string[],
): unknown {
	if (typeof text !== "string") return text;
	const repaired = repairPipeMentions(repairBracesInsideBrackets(text), names);
	return repaired
		.split(/(\[[^\]\n]+\]\{(?:\\.|[^}\\\n])+\})/g)
		.map((part) => {
			if (/^\[[^\]\n]+\]\{(?:\\.|[^}\\\n])+\}$/.test(part)) {
				return canonicalizeAliasedMention(part, names);
			}
			const wrapped = wrapMentionsInText(part, names);
			const canonicalized = canonicalizeBracketedMentions(wrapped, names);
			const inflected = moveMentionSuffixIntoVisibleText(canonicalized, names);
			return collapseNestedMentionBrackets(inflected);
		})
		.join("");
}

const AI_OPERATION_TEXT_KEYS = new Set([
	"description",
	"motivation",
	"trait",
	"summary",
	"goal",
	"stakes",
	"location",
	"text",
	"content",
	"result_text",
]);

const AI_OPERATION_IDENTIFIER_KEYS = new Set([
	"id",
	"slug",
	"clientId",
	"targetClientId",
	"ownerClientId",
	"targetId",
	"noteId",
	"name",
	"title",
	"firstName",
	"first_name",
	"lastName",
	"last_name",
	"monsterName",
	"source",
	"type",
	"entity",
	"op",
	"scope",
	"from",
	"to",
	"targetScope",
]);

function asArray(value: unknown): unknown[] {
	return Array.isArray(value) ? value : [];
}

function asOptionalRecord(value: unknown): Record<string, unknown> | null {
	return value && typeof value === "object"
		? (value as Record<string, unknown>)
		: null;
}

function asRecord(value: unknown): Record<string, unknown> {
	return asOptionalRecord(value) || {};
}

function processOperationStringMention(
	value: string,
	names: string[],
	key: string,
): unknown {
	if (AI_OPERATION_IDENTIFIER_KEYS.has(key)) return value;
	if (!AI_OPERATION_TEXT_KEYS.has(key)) return value;
	return processGeneratedTextMentions(value, names);
}

function processOperationObjectMentions(value: unknown, names: string[]): unknown {
	const record = asOptionalRecord(value);
	if (!record) return value;
	return Object.fromEntries(
		Object.entries(record).map(([entryKey, entryValue]) => [
			entryKey,
			processOperationTextMentions(entryValue, names, entryKey),
		]),
	);
}

function processOperationTextMentions(
	value: unknown,
	names: string[],
	key = "",
): unknown {
	if (typeof value === "string") {
		return processOperationStringMention(value, names, key);
	}
	if (Array.isArray(value)) {
		return value.map((item) => processOperationTextMentions(item, names, key));
	}
	return processOperationObjectMentions(value, names);
}

function applyMentionsToOperations(
	generatedContent: Record<string, unknown>,
	names: string[],
): void {
	if (!Array.isArray(generatedContent.operations)) return;
	generatedContent.operations = generatedContent.operations.map((operation) =>
		processOperationTextMentions(operation, names),
	);
}

export function applyMentionsToGeneratedContent<T>(
	generatedContent: T,
	names: string[],
): T {
	const record = asOptionalRecord(generatedContent);
	if (!record) return generatedContent;
	if (!names.length) return generatedContent;
	applyMentionsToOperations(record, names);
	return generatedContent;
}

function mapDisplayNames(
	value: unknown,
	getDisplayName: (item: Record<string, unknown>) => string,
): string[] {
	return asArray(value).map((item) => getDisplayName(asRecord(item)));
}

function collectSceneNpcNames(scenes: unknown): string[] {
	return asArray(scenes).flatMap((scene) =>
		asArray(asRecord(scene).npcs).map((npc) => asText(asRecord(npc).name)),
	);
}

function collectCampaignContextCandidates(
	contextData: Record<string, unknown>,
): string[] {
	const campaign = asRecord(contextData?.campaign);
	return [
		...mapDisplayNames(campaign.characters, getCharacterDisplayName),
		...mapDisplayNames(campaign.npcs, getCharacterDisplayName),
		...mapDisplayNames(campaign.locations, getLocationDisplayName),
	];
}

function collectCurrentSessionCandidates(
	contextData: Record<string, unknown>,
): string[] {
	const data = asRecord(asRecord(contextData?.currentSession).data);
	return [
		...mapDisplayNames(data.npcs, getCharacterDisplayName),
		...mapDisplayNames(data.locations, getLocationDisplayName),
		...collectSceneNpcNames(data.scenes),
	];
}

function isConfiguredSceneIncluded(
	scene: unknown,
	sceneConfig: Record<string, unknown>,
	hasSceneConfig: boolean,
): boolean {
	if (!hasSceneConfig) return true;
	const sceneId = asRecord(scene).id;
	return Boolean(asRecord(sceneConfig[String(sceneId)]).included);
}

function collectConfiguredSceneNpcNames(
	scenes: unknown,
	sceneConfigValue: unknown,
): string[] {
	const sceneConfig = asRecord(sceneConfigValue);
	const hasSceneConfig = Object.keys(sceneConfig).length > 0;
	return asArray(scenes)
		.filter((scene) => isConfiguredSceneIncluded(scene, sceneConfig, hasSceneConfig))
		.flatMap((scene) => collectSceneNpcNames([scene]));
}

function collectConfiguredSessionCandidateNames(
	sessionContext: unknown,
): string[] {
	const session = asRecord(sessionContext);
	const conf = asRecord(session.conf);
	if (!conf.included) return [];
	const data = asRecord(session.data);
	return [
		...mapDisplayNames(data.npcs, getCharacterDisplayName),
		...mapDisplayNames(data.locations, getLocationDisplayName),
		...collectConfiguredSceneNpcNames(data.scenes, conf.scenes),
	];
}

function collectConfiguredSessionCandidates(
	contextData: Record<string, unknown>,
): string[] {
	return asArray(contextData?.sessions).flatMap(
		collectConfiguredSessionCandidateNames,
	);
}

function collectGeneratedEntityCandidates(generatedContent: unknown): string[] {
	const generated = asRecord(generatedContent);
	return [
		...mapDisplayNames(generated.characters, getCharacterDisplayName),
		...mapDisplayNames(generated.npcs, getCharacterDisplayName),
		...mapDisplayNames(generated.locations, getLocationDisplayName),
		...collectSceneNpcNames(generated.scenes),
	];
}

const CHARACTER_OPERATION_ENTITIES = new Set([
	"character",
	"characters",
	"npc",
	"npcs",
]);
const LOCATION_OPERATION_ENTITIES = new Set([
	"location",
	"locations",
	"faction",
	"factions",
]);

function getOperationEntityData(
	operation: Record<string, unknown>,
): Record<string, unknown> | null {
	return asOptionalRecord(operation.data) || asOptionalRecord(operation.patch);
}

function getOperationEntityCandidateNames(
	entity: string,
	data: Record<string, unknown>,
): string[] {
	if (CHARACTER_OPERATION_ENTITIES.has(entity)) {
		return [getCharacterDisplayName(data)];
	}
	if (LOCATION_OPERATION_ENTITIES.has(entity)) {
		return [getLocationDisplayName(data)];
	}
	return entity === "scene" ? collectSceneNpcNames([data]) : [];
}

function collectGeneratedOperationCandidateNames(
	operationValue: unknown,
): string[] {
	const operation = asRecord(operationValue);
	const data = getOperationEntityData(operation);
	if (!data) return [];
	return getOperationEntityCandidateNames(
		asText(operation.entity).toLowerCase(),
		data,
	);
}

function collectGeneratedOperationCandidates(generatedContent: unknown): string[] {
	return asArray(asRecord(generatedContent).operations).flatMap(
		collectGeneratedOperationCandidateNames,
	);
}

export function collectMentionCandidates(
	generatedContent: unknown,
	contextData: Record<string, unknown> = {},
): string[] {
	return normalizeMentionCandidates([
		...collectCampaignContextCandidates(contextData),
		...collectCurrentSessionCandidates(contextData),
		...collectConfiguredSessionCandidates(contextData),
		...collectGeneratedEntityCandidates(generatedContent),
		...collectGeneratedOperationCandidates(generatedContent),
	]);
}
