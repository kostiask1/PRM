import { ENTITY_MENTION_PATTERN, splitEntityMentions } from "./entityMentions.ts";

const VIRTUAL_NOTE_ID_PREFIX = "__virtual_note__:";
let lastNoteId = 0;

function createNoteId(notes = []) {
	const existingIds = new Set((notes || []).map((note) => String(note?.id)));
	let nextId = Math.max(Date.now(), lastNoteId + 1);
	while (existingIds.has(String(nextId))) nextId += 1;
	lastNoteId = nextId;
	return nextId;
}

function resolveVirtualNoteId(notes = []) {
	return createNoteId(notes);
}

export function createEmptyNote() {
	return {
		id: createNoteId(),
		title: "",
		text: "",
		collapsed: false,
	};
}

export function isVirtualNoteId(noteId) {
	return String(noteId || "").startsWith(VIRTUAL_NOTE_ID_PREFIX);
}

function createVirtualNoteId(notes = []) {
	const last = notes[notes.length - 1];
	return `${VIRTUAL_NOTE_ID_PREFIX}${last?.id ?? "empty"}`;
}

export function getNoteRenderKey(note = {}, fallback) {
	return note._renderKey ?? note.id ?? fallback;
}

export function getNoteListPreview(note = {}) {
	const title = String(note.title || "").trim();
	if (title) return { text: title, maxLength: undefined };
	const source = String(note.text || "")
		.replace(/^\s{0,3}(?:`{3,}|~{3,})[^\n]*$/gm, "")
		.replace(/(?<!\\)!?\[([^\]]*)\]\([^\n)]*\)/g, "$1")
		.replace(/^(\s{0,3}#{1,6}\s+.*?)\s+#+\s*$/gm, "$1")
		.replace(/^\s{0,3}(?:#{1,6}\s+|>\s?|[-+*]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)/gm, "")
		.replace(/^\s{0,3}[-*_]{3,}\s*$/gm, "");
	let prefix = "\uE000";
	while (source.includes(prefix)) prefix += "\uE000";
	const mentions = [];
	const protectedText = source.replace(ENTITY_MENTION_PATTERN, (match) => {
		const placeholder = `${prefix}${mentions.length}\uE001`;
		mentions.push(match);
		return placeholder;
	});
	let text = protectedText
		.replace(/(?<!\\)(`+)([^`]+)(?<!\\)\1/g, "$2")
		.replace(/(?<!\\)(\*\*|__|~~)(?=\S)([\s\S]*?\S)(?<!\\)\1/g, "$2")
		.replace(/(^|[^\p{L}\p{N}_])(?<!\\)([*_])(?=\S)([^\n]*?\S)(?<!\\)\2(?=$|[^\p{L}\p{N}_])/gu, "$1$3")
		.replace(/\\([\\`*_{}[\]()#+\-.!>~])/g, "$1")
		.replace(/\s+/g, " ")
		.trim();
	mentions.forEach((mention, index) => {
		text = text.replace(`${prefix}${index}\uE001`, mention);
	});
	return { text, maxLength: 30 };
}

export function getNoteListLabel(note = {}) {
	const { text, maxLength } = getNoteListPreview(note);
	const visible = splitEntityMentions(text).map((part) => typeof part === "string" ? part : part.text).join("");
	const characters = Array.from(visible);
	return maxLength !== undefined && characters.length > maxLength
		? `${characters.slice(0, maxLength).join("").trimEnd()}...`
		: visible;
}

export function normalizeNoteImages(images) {
	if (!Array.isArray(images)) return [];
	return images
		.map((url) => (typeof url === "string" ? url.trim() : ""))
		.filter(Boolean);
}

export function isNoteEmpty(note = {}, simplifiedMode = false) {
	const title = String(note.title || "").trim();
	const text = String(note.text || "").trim();
	const hasImages = normalizeNoteImages(note.images).length > 0;
	if (hasImages) return false;
	if (simplifiedMode) {
		return text.length === 0;
	}
	return title.length === 0 && text.length === 0;
}

export function getNotesForRender(
	notes = [],
	{ simplifiedNotes = false } = {},
) {
	const next = [...(notes || [])];
	const last = next[next.length - 1];

	if (next.length === 0 || !isNoteEmpty(last, simplifiedNotes)) {
		next.push({
			id: createVirtualNoteId(next),
			title: "",
			text: "",
			collapsed: false,
			_isVirtual: true,
		});
	}

	return next;
}

export function upsertNoteById(notes = [], noteId, updates = {}) {
	const next = [...(notes || [])];
	const index = next.findIndex((note) => note.id === noteId);
	const isVirtual = isVirtualNoteId(noteId);
	const resolvedNoteId = isVirtual ? resolveVirtualNoteId(next) : noteId;

	if (index === -1) {
		next.push({
			id: resolvedNoteId,
			title: "",
			text: "",
			collapsed: false,
			...(isVirtual ? { _renderKey: noteId } : {}),
			...updates,
		});
		return next;
	}

	next[index] = { ...next[index], ...updates };
	return next;
}

export function sanitizeNotesForSave(notes = []) {
	const sourceNotes = notes || [];
	return sourceNotes
		.map((note, index) => {
			const { _isVirtual, _renderKey, ...cleaned } = note || {};
			const images = normalizeNoteImages(cleaned.images);
			const nextNote = { ...cleaned };
			if (images.length > 0) {
				nextNote.images = images;
			} else {
				delete nextNote.images;
			}
			if (isVirtualNoteId(nextNote.id)) {
				return {
					...nextNote,
					id: resolveVirtualNoteId(sourceNotes.slice(0, index)),
				};
			}
			return nextNote;
		})
		.filter((note) => !isNoteEmpty(note, false));
}
