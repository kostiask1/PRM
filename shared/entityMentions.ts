export interface EntityMentionPart {
	name: string;
	text: string;
	raw: string;
}

export interface NormalizeExternalUrlOptions {
	allowBareDomain?: boolean;
}

const HTTP_SCHEME_PATTERN = /^https?:\/\//i;
const ANY_SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:/i;
const BARE_DOMAIN_PATTERN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}(?:[/:?#].*)?$/i;

export function normalizeExternalUrl(
	value: unknown,
	options?: NormalizeExternalUrlOptions,
): string | null {
	const trimmed = String(value ?? "").trim();
	if (!trimmed || /\s/.test(trimmed)) return null;

	let candidate: string;
	if (HTTP_SCHEME_PATTERN.test(trimmed)) {
		candidate = trimmed;
	} else if (
		options?.allowBareDomain &&
		!trimmed.includes("://") &&
		!ANY_SCHEME_PATTERN.test(trimmed) &&
		BARE_DOMAIN_PATTERN.test(trimmed)
	) {
		candidate = `https://${trimmed}`;
	} else {
		return null;
	}

	let parsed: URL;
	try {
		parsed = new URL(candidate);
	} catch {
		return null;
	}

	if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
	if (!parsed.hostname) return null;

	return candidate.replace(/\[/g, "%5B").replace(/\]/g, "%5D");
}

export function isExternalUrl(value: unknown): boolean {
	return Boolean(normalizeExternalUrl(value));
}

// A backslash protects a closing brace or another backslash in the label.
// Existing [name] links deliberately keep their original syntax.
export const ENTITY_MENTION_PATTERN = /\[([^\]\n]+)\](?:\{((?:\\.|[^}\\\n])+)\})?/g;

export function decodeEntityMentionLabel(value: string): string {
	return value.replace(/\\([\\}])/g, "$1");
}

export function formatEntityMention(name: string, label = name): string {
	if (!label || label === name) return `[${name}]`;
	return `[${name}]{${label.replace(/[\\}]/g, "\\$&")}}`;
}

export function splitEntityMentions(value: unknown): Array<string | EntityMentionPart> {
	const text = String(value || "");
	const parts: Array<string | EntityMentionPart> = [];
	let offset = 0;
	for (const match of text.matchAll(ENTITY_MENTION_PATTERN)) {
		const index = match.index;
		if (index > offset) parts.push(text.slice(offset, index));
		const name = match[1].trim();
		parts.push({ name, text: match[2] === undefined ? name : decodeEntityMentionLabel(match[2]), raw: match[0] });
		offset = index + match[0].length;
	}
	if (offset < text.length) parts.push(text.slice(offset));
	return parts;
}
