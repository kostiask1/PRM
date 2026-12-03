import {
	MonsterStatBlockModel,
	getMonsterTypeString,
	type BestiaryMonster,
} from "../../../entities/bestiary/index.js";
import {
	capitalizeWords,
	extractContentTokens,
	formatModifier,
	formatRechargeLabel,
	preprocessTags,
	type ReferenceRecord,
	type TagTranslate,
} from "../../../entities/reference/index.js";
import type { SpellRecord } from "../../../entities/spell/index.js";
import { lang } from "../../../shared/lib/index.js";

const defaultTranslate: TagTranslate = (phrase, variables) =>
	lang.t(phrase, variables);

const TOOLTIP_PROTECTED_TAG_REGEX =
	/\{@(?:hit|d20|damage|scaledamage|scaledice|dice|recharge)(?:\s+[^}]*)?}/gi;

export type RulesReferenceType =
	| "spell"
	| "creature"
	| "condition"
	| "status"
	| "disease"
	| "variantrule"
	| "skill"
	| "sense";

export interface RulesReferenceNavigationTarget {
	tab: string;
	name: string;
}

type ReferenceResolver = (value: string) => Promise<ReferenceRecord | null>;

export interface RulesReferenceResolvers {
	resolveSpell: (value: string) => Promise<SpellRecord | null>;
	resolveCondition: ReferenceResolver;
	resolveDisease: ReferenceResolver;
	resolveVariantRule: ReferenceResolver;
	resolveSkill: ReferenceResolver;
	resolveSense: ReferenceResolver;
}

type ReferenceLoader = (value: string) => Promise<ReferenceRecord | null>;

export interface RulesReferencePreviewLoaders {
	getSpell: (value: string) => Promise<SpellRecord | null>;
	getCreature: (value: string) => Promise<BestiaryMonster | null>;
	getCondition: ReferenceLoader;
	getDisease: ReferenceLoader;
	getVariantRule: ReferenceLoader;
	getSkill: ReferenceLoader;
	getSense: ReferenceLoader;
}

export interface RulesReferencePreviewFormatters {
	formatSource: (source: unknown) => string;
	formatSpellMeta: (spell: SpellRecord) => string;
}

interface ReferenceParts {
	name: string;
	source: string;
	label: string;
}

type ReferenceResolverKey = Exclude<keyof RulesReferenceResolvers, "resolveSpell">;
type ReferenceLoaderKey = Exclude<
	keyof RulesReferencePreviewLoaders,
	"getSpell" | "getCreature"
>;

interface ReferenceTypeConfig {
	tab: string;
	resolver: ReferenceResolverKey;
	loader: ReferenceLoaderKey;
	metaField?: "type" | "ability";
}

const REFERENCE_TYPE_CONFIG: Partial<
	Record<RulesReferenceType, ReferenceTypeConfig>
> = {
	condition: {
		tab: "conditions",
		resolver: "resolveCondition",
		loader: "getCondition",
	},
	status: {
		tab: "conditions",
		resolver: "resolveCondition",
		loader: "getCondition",
	},
	disease: {
		tab: "diseases",
		resolver: "resolveDisease",
		loader: "getDisease",
		metaField: "type",
	},
	variantrule: {
		tab: "variantrules",
		resolver: "resolveVariantRule",
		loader: "getVariantRule",
	},
	skill: {
		tab: "skills",
		resolver: "resolveSkill",
		loader: "getSkill",
		metaField: "ability",
	},
	sense: {
		tab: "senses",
		resolver: "resolveSense",
		loader: "getSense",
	},
};

export type RulesReferencePreview =
	| {
			kind: "spell";
			title: string;
			meta: string;
			entries: unknown;
	  }
	| {
			kind: "creature";
			title: string;
			meta: string;
			imageSrc: string;
			ac: string | number;
			hp: string | number;
	  }
	| {
			kind: "reference";
			title: string;
			meta: string;
			entries: unknown;
	  };

export type TooltipTextPart =
	| { kind: "text"; value: string }
	| {
			kind: "roll";
			formula: string;
			label: string;
			context?: {
				type: "recharge";
				threshold: number;
				label: string;
			};
	  }
	| {
			kind: "reference";
			referenceType: RulesReferenceType;
			name: string;
			label: string;
	  };

function asRecord(value: unknown): Record<string, unknown> | null {
	return value && typeof value === "object" && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: null;
}

export function getTaggedDisplayValue(raw: unknown): string {
	const parts = String(raw || "").split("|");
	return String(parts[2] || parts[0] || "").trim();
}

export function parseReferenceParts(raw: unknown): ReferenceParts {
	const parts = String(raw || "").split("|");
	return {
		name: String(parts[0] || "").trim(),
		source: String(parts[1] || "").trim(),
		label: String(parts[2] || "").trim(),
	};
}

export function getSpellReferenceName(spell: Partial<SpellRecord>): string {
	const name = String(spell.name || "").trim();
	if (!name) return "";
	const source = String(spell.source || "").trim();
	return source ? `${name}|${source}` : name;
}

export function getCreatureReferenceName(
	creature: { name?: unknown; source?: unknown },
): string {
	const name = String(creature.name || "").trim();
	if (!name) return "";
	const source = String(creature.source || "").trim();
	return source ? `${name}|${source}` : name;
}

export function getRechargeThreshold(recharge: unknown): number {
	const match = String(recharge || "").match(/Recharge\s+(\d+)/i);
	return match ? Number(match[1]) : 6;
}

export function getCreatureCr(creature: BestiaryMonster): string | number {
	const cr = asRecord(creature.cr);
	const value = cr?.cr !== undefined ? cr.cr : creature.cr;
	return typeof value === "string" || typeof value === "number" ? value : "";
}

export function getCreatureHp(creature: BestiaryMonster): string | number {
	const hp = asRecord(creature.hp);
	const value = hp ? hp.special || hp.average : creature.hit_points;
	return typeof value === "string" || typeof value === "number" ? value : "";
}

function scalarPreviewValue(value: unknown): string | number {
	return typeof value === "string" || typeof value === "number" ? value : "";
}

function getStructuredAcValue(value: unknown): string | number {
	const record = asRecord(value);
	return scalarPreviewValue(record?.special || record?.ac);
}

export function getCreatureAc(creature: BestiaryMonster): string | number {
	if (Array.isArray(creature.ac) && creature.ac[0] !== undefined) {
		const ac = creature.ac[0];
		return scalarPreviewValue(ac) || getStructuredAcValue(ac);
	}
	if (Array.isArray(creature.armor_class)) {
		return scalarPreviewValue(creature.armor_class[0]);
	}
	return scalarPreviewValue(creature.armor_class);
}

export function formatFormulaText(
	text: unknown,
	translate: TagTranslate = defaultTranslate,
): string {
	return String(text || "")
		.replace(/\bsummonSpellLevel\b/g, () => translate("spell level"))
		.replace(/\bPB\b/g, () => translate("proficiency bonus"));
}

function preprocessTooltipText(
	value: unknown,
	translate?: TagTranslate,
): string {
	const diceTags: string[] = [];
	const protectedText = String(value || "").replace(
		TOOLTIP_PROTECTED_TAG_REGEX,
		(match) => {
			const token = `__TOOLTIP_DICE_TAG_${diceTags.length}__`;
			diceTags.push(match);
			return token;
		},
	);
	return String(preprocessTags(protectedText, translate)).replace(
		/__TOOLTIP_DICE_TAG_(\d+)__/g,
		(_match, index: string) => diceTags[Number(index)] || "",
	);
}

export function formatRulesTooltipText(
	value: unknown,
	translate?: TagTranslate,
): string {
	return preprocessTooltipText(value, translate).replace(
		/\{@(?:spell|creature|condition|status|disease|variantrule|skill|sense|quickref)\s+([^}]+)}/gi,
		(_match, raw: string) => capitalizeWords(getTaggedDisplayValue(raw)),
	);
}

function compactFormula(formula: unknown): string {
	return String(formula || "").replace(/\s+/g, "");
}

function textPart(value: unknown): TooltipTextPart {
	return { kind: "text", value: String(value || "") };
}

type TooltipToken = ReturnType<typeof extractContentTokens>[number];
type TooltipTokenHandler = (
	token: TooltipToken,
	translate?: TagTranslate,
) => TooltipTextPart[] | null;

const rechargeTokenHandler: TooltipTokenHandler = (token, translate) => {
	if (!token.recharge) return null;
	const label = formatRechargeLabel(token.recharge, translate);
	return [{
		kind: "roll",
		formula: "1d6",
		label,
		context: {
			type: "recharge",
			threshold: getRechargeThreshold(token.recharge),
			label,
		},
	}];
};

const damageTokenHandler: TooltipTokenHandler = (token, translate) => {
	if (!token.damageRoll && !token.damageRemainder) return null;
	const parts: TooltipTextPart[] = [];
	if (token.damageRoll) {
		parts.push({
			kind: "roll",
			formula: compactFormula(token.damageRoll),
			label: token.damageLabel || token.damageRoll,
		});
	}
	if (token.damageRemainder) {
		parts.push(textPart(formatFormulaText(token.damageRemainder, translate)));
	}
	return parts;
};

const plainRollTokenHandler: TooltipTokenHandler = (token) =>
	token.roll
		? [{ kind: "roll", formula: compactFormula(token.roll), label: token.roll }]
		: null;

const diceTokenHandler: TooltipTokenHandler = (token) =>
	token.diceTag
		? [{
			kind: "roll",
			formula: compactFormula(token.diceFormula),
			label: token.diceLabel || token.diceFormula || "",
		}]
		: null;

const hitTokenHandler: TooltipTokenHandler = (token) => {
	if (!token.hit) return null;
	const bonus = token.hit.split(" ")[0];
	const displayHit =
		token.hit.startsWith("+") || token.hit.startsWith("-")
			? token.hit
			: `+${token.hit}`;
	return [{
		kind: "roll",
		formula: `1d20${formatModifier(Number.parseInt(bonus, 10))}`,
		label: `${displayHit}${token.hitSuffix}`,
	}];
};

function parseTaggedReference(
	raw: unknown,
	referenceType: RulesReferenceType,
): TooltipTextPart {
	const parts = String(raw || "").split("|");
	const name = String(parts[0] || "").trim();
	const label = String(parts[2] || "").trim();
	return {
		kind: "reference",
		referenceType,
		name,
		label: capitalizeWords(label || name),
	};
}

function parseQuickrefReference(raw: unknown): TooltipTextPart {
	const parts = String(raw || "").split("|");
	const label = parts.slice(1).filter(Boolean).at(-1);
	const name = label && !/^\d+$/.test(label) ? label : parts[0];
	const displayText = capitalizeWords(name);
	return {
		kind: "reference",
		referenceType: "variantrule",
		name: displayText,
		label: displayText,
	};
}

const variantRuleTokenHandler: TooltipTokenHandler = (token) =>
	token.variantRuleValue
		? [parseTaggedReference(token.variantRuleValue, "variantrule")]
		: null;

const conditionTokenHandler: TooltipTokenHandler = (token) => {
	if (token.conditionValue) {
		const referenceType = token.conditionTag?.toLowerCase().startsWith("{@status")
			? "status"
			: "condition";
		return [parseTaggedReference(token.conditionValue, referenceType)];
	}
	if (token.conditionPlain) {
		const raw = String(token.conditionPlain).replace(/^@condition\s+/i, "").trim();
		return [{
			kind: "reference",
			referenceType: "condition",
			name: raw,
			label: capitalizeWords(raw),
		}];
	}
	return null;
};

const spellTokenHandler: TooltipTokenHandler = (token) =>
	token.spellValue ? [parseTaggedReference(token.spellValue, "spell")] : null;

const creatureTokenHandler: TooltipTokenHandler = (token) =>
	token.creatureValue ? [parseTaggedReference(token.creatureValue, "creature")] : null;

const diseaseTokenHandler: TooltipTokenHandler = (token) =>
	token.diseaseValue ? [parseTaggedReference(token.diseaseValue, "disease")] : null;

const skillTokenHandler: TooltipTokenHandler = (token) =>
	token.skillValue ? [parseTaggedReference(token.skillValue, "skill")] : null;

const senseTokenHandler: TooltipTokenHandler = (token) =>
	token.senseValue ? [parseTaggedReference(token.senseValue, "sense")] : null;

const quickrefTokenHandler: TooltipTokenHandler = (token) =>
	token.quickrefValue ? [parseQuickrefReference(token.quickrefValue)] : null;

const displayTokenHandler: TooltipTokenHandler = (token) =>
	token.displayValue ? [textPart(token.displayValue)] : null;

const TOOLTIP_TOKEN_HANDLERS: TooltipTokenHandler[] = [
	rechargeTokenHandler,
	damageTokenHandler,
	plainRollTokenHandler,
	diceTokenHandler,
	hitTokenHandler,
	variantRuleTokenHandler,
	conditionTokenHandler,
	spellTokenHandler,
	creatureTokenHandler,
	diseaseTokenHandler,
	skillTokenHandler,
	senseTokenHandler,
	quickrefTokenHandler,
	displayTokenHandler,
];

function getTooltipTokenParts(
	token: TooltipToken,
	translate?: TagTranslate,
): TooltipTextPart[] {
	for (const handler of TOOLTIP_TOKEN_HANDLERS) {
		const parts = handler(token, translate);
		if (parts) return parts;
	}
	return [textPart(token.displayValue || token.fullMatch)];
}

export function buildTooltipTextParts(
	value: unknown,
	translate?: TagTranslate,
): TooltipTextPart[] {
	const text = preprocessTooltipText(value, translate);
	const tokens = extractContentTokens(text);
	const parts: TooltipTextPart[] = [];
	let lastIndex = 0;
	for (const token of tokens) {
		if (token.index > lastIndex) {
			parts.push(textPart(text.slice(lastIndex, token.index)));
		}
		parts.push(...getTooltipTokenParts(token, translate));
		lastIndex = token.index + token.fullMatch.length;
	}
	if (lastIndex < text.length) parts.push(textPart(text.slice(lastIndex)));
	return parts.length > 0 ? parts : [textPart(text)];
}

export async function resolveRulesLinkNavigation(
	type: RulesReferenceType,
	referenceName: string,
	resolvers: RulesReferenceResolvers,
): Promise<RulesReferenceNavigationTarget | null> {
	if (type === "spell") {
		const spell = await resolvers.resolveSpell(referenceName);
		return spell
			? { tab: "spells", name: getSpellReferenceName(spell) }
			: null;
	}
	if (type === "creature") {
		const creature = parseReferenceParts(referenceName);
		return creature.name
			? { tab: "bestiary", name: getCreatureReferenceName(creature) }
			: null;
	}
	const config = REFERENCE_TYPE_CONFIG[type];
	if (!config) return null;
	const reference = await resolvers[config.resolver](referenceName);
	return reference?.name
		? {
				tab: config.tab,
				name:
					(config.tab === "conditions" || config.tab === "skills") && reference.source
						? `${reference.name}|${reference.source}`
						: reference.name,
			}
		: null;
}

function getReferenceMeta(
	reference: ReferenceRecord,
	metaField: ReferenceTypeConfig["metaField"],
): string {
	if (!metaField) return "";
	const value = reference[metaField];
	if (typeof value !== "string" && typeof value !== "number") return "";
	return metaField === "ability" ? String(value).toUpperCase() : String(value);
}

type PreviewLoader = (
	referenceName: string,
	loaders: RulesReferencePreviewLoaders,
	formatters: RulesReferencePreviewFormatters,
) => Promise<RulesReferencePreview | null>;

const loadSpellPreview: PreviewLoader = async (
	referenceName,
	loaders,
	formatters,
) => {
	const spell = await loaders.getSpell(referenceName);
	return spell
		? {
				kind: "spell",
				title: capitalizeWords(spell.name.split("|")[0]),
				meta: formatters.formatSpellMeta(spell),
				entries: spell.entries,
			}
		: null;
};

const loadCreaturePreview: PreviewLoader = async (
	referenceName,
	loaders,
	formatters,
) => {
	const creature = await loaders.getCreature(referenceName);
	if (!creature) return null;
	const cr = getCreatureCr(creature);
	const meta = [
		formatters.formatSource(creature.source),
		getMonsterTypeString(creature.type),
		cr ? `CR ${cr}` : "",
	].filter(Boolean);
	return {
		kind: "creature",
		title: creature.name,
		meta: meta.join(" • "),
		imageSrc:
			typeof creature.imageUrl === "string" && creature.imageUrl
				? creature.imageUrl
				: new MonsterStatBlockModel(creature).localTokenSrc,
		ac: getCreatureAc(creature),
		hp: getCreatureHp(creature),
	};
};

const SPECIAL_PREVIEW_LOADERS: Partial<Record<RulesReferenceType, PreviewLoader>> = {
	spell: loadSpellPreview,
	creature: loadCreaturePreview,
};

async function loadGenericReferencePreview(
	type: RulesReferenceType,
	referenceName: string,
	loaders: RulesReferencePreviewLoaders,
	formatters: RulesReferencePreviewFormatters,
): Promise<RulesReferencePreview | null> {
	const config = REFERENCE_TYPE_CONFIG[type];
	if (!config) return null;
	const reference = await loaders[config.loader](referenceName);
	if (!reference?.name) return null;
	const fieldMeta = config.metaField
		? getReferenceMeta(reference, config.metaField)
		: "";
	const sourceMeta =
		reference.source && formatters?.formatSource
			? formatters.formatSource(reference.source)
			: "";
	const meta = [fieldMeta, sourceMeta].filter(Boolean).join(" · ");
	return {
		kind: "reference",
		title: reference.name,
		meta,
		entries: reference.entries,
	};
}

export async function loadRulesLinkPreview(
	type: RulesReferenceType,
	referenceName: string,
	loaders: RulesReferencePreviewLoaders,
	formatters: RulesReferencePreviewFormatters,
): Promise<RulesReferencePreview | null> {
	const specialLoader = SPECIAL_PREVIEW_LOADERS[type];
	return specialLoader
		? specialLoader(referenceName, loaders, formatters)
		: loadGenericReferencePreview(type, referenceName, loaders, formatters);
}
