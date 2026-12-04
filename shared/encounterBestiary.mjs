const sourceKey = (source) => String(source ?? "").trim().toUpperCase();
const nameKey = (name) => String(name ?? "").trim().toLowerCase();
const participantFields = new Set([
	"name", "nameOverride", "id", "source", "instanceId", "participantType", "originalBestiaryName",
	"bestiaryRef", "bestiaryMissing", "_localOverride",
	"currentHp", "initiative", "encounterConditions", "npcId",
]);

export function hasStatBlockChanges(current, next, { partial = false } = {}) {
	const keys = partial ? Object.keys(next) : new Set([...Object.keys(current), ...Object.keys(next)]);
	return [...keys].some((key) => !participantFields.has(key) &&
		JSON.stringify(current[key]) !== JSON.stringify(next[key]));
}

export function mergeEncounterStatPatch(current, patch, normalized) {
	const edited = new Map(Object.entries(current));
	for (const [key, value] of Object.entries(patch)) {
		if (Object.hasOwn(normalized, key)) edited.set(key, normalized[key]);
		else if (value === null || (Array.isArray(value) && value.length === 0)) edited.delete(key);
		else edited.set(key, value);
	}
	return Object.fromEntries(edited);
}

export function createBestiaryRef(monster) {
	const source = sourceKey(monster.source);
	const name = String(monster.name ?? "").trim();
	if (!source || !name || (source === "CUSTOM" && !String(monster.id ?? ""))) return undefined;
	return { source, name, ...(source === "CUSTOM" ? { id: monster.id } : {}) };
}

export function bestiaryRefKey(ref) {
	return JSON.stringify([sourceKey(ref.source), ref.id == null ? nameKey(ref.name) : String(ref.id), ref.id != null]);
}

export function resolveBestiaryRefs(refs, index) {
	const customById = new Map();
	if (refs.some((ref) => sourceKey(ref.source) === "CUSTOM" && ref.id != null)) {
		for (const monster of index.values()) {
			if (monster.source === "CUSTOM" && monster.id != null) customById.set(String(monster.id), monster);
		}
	}
	return refs.map((ref) => sourceKey(ref.source) === "CUSTOM" && ref.id != null
		? customById.get(String(ref.id)) ?? null
		: index.get(`${nameKey(ref.name)}|${sourceKey(ref.source)}`) ?? null);
}

const compactParticipantKeys = [
	"bestiaryRef", "instanceId", "id", "name", "nameOverride",
	"currentHp", "initiative", "encounterConditions", "npcId", "participantType",
];

export function compactBestiaryParticipant(monster) {
	if (!monster?.bestiaryRef) return monster;
	const compacted = {};
	for (const key of compactParticipantKeys) {
		if (monster[key] !== undefined) compacted[key] = monster[key];
	}
	return compacted;
}

export function setLinkedParticipantName(participant, nextName) {
	const trimmed = String(nextName ?? "").trim();
	if (!trimmed) return participant;
	return participant?.bestiaryRef
		? { ...participant, name: trimmed, nameOverride: trimmed }
		: { ...participant, name: trimmed };
}

export function localizeBestiaryParticipant(monster) {
	const { bestiaryRef, bestiaryMissing, nameOverride, ...local } = monster;
	return bestiaryRef ? { ...local, _localOverride: true } : local;
}

export function hydrateBestiaryParticipant(participant, bestiaryMonster) {
	if (!participant?.bestiaryRef) return participant;
	const { name, nameOverride: rawNameOverride, id: stateId, ...state } = compactBestiaryParticipant(participant);
	const explicitOverride = typeof rawNameOverride === "string" && rawNameOverride.trim()
		? rawNameOverride.trim()
		: undefined;
	const legacyOverride = explicitOverride === undefined && name && name !== state.bestiaryRef.name
		? name
		: undefined;
	const nameOverride = explicitOverride ?? legacyOverride;
	if (!bestiaryMonster) return {
		...state,
		...(stateId !== undefined ? { id: stateId } : {}),
		name: nameOverride || name || state.bestiaryRef.name,
		...(nameOverride ? { nameOverride } : {}),
		originalBestiaryName: state.bestiaryRef.name,
		source: state.bestiaryRef.source,
		bestiaryMissing: true,
	};
	const maxHp = [bestiaryMonster.hp?.average, bestiaryMonster.hp?.special, bestiaryMonster.hit_points]
		.map((value) => Number.parseInt(value, 10)).find(Number.isFinite) ?? 0;
	const currentHp = Number.parseInt(state.currentHp, 10);
	const ac = bestiaryMonster.ac?.[0];
	const resolvedSource = bestiaryMonster.source || state.bestiaryRef.source;
	const resolvedId = sourceKey(resolvedSource) === "CUSTOM" && bestiaryMonster.id != null
		? bestiaryMonster.id
		: (stateId !== undefined ? stateId : bestiaryMonster.id);
	return {
		...bestiaryMonster,
		...state,
		...(resolvedId !== undefined ? { id: resolvedId } : {}),
		bestiaryRef: {
			...state.bestiaryRef,
			name: bestiaryMonster.name,
			...(sourceKey(resolvedSource) === "CUSTOM" && bestiaryMonster.id != null ? { id: bestiaryMonster.id } : {}),
		},
		name: nameOverride || bestiaryMonster.name,
		...(nameOverride ? { nameOverride } : {}),
		originalBestiaryName: bestiaryMonster.name,
		source: resolvedSource,
		hit_points: maxHp,
		armor_class: (ac && typeof ac === "object" ? ac.ac : ac) ?? bestiaryMonster.armor_class ?? 0,
		currentHp: Number.isFinite(currentHp) ? currentHp : maxHp,
	};
}

export function hydrateEncounterBestiary(encounter, index) {
	const monsters = Array.isArray(encounter?.monsters) ? encounter.monsters : [];
	const linked = monsters.filter((monster) => monster?.bestiaryRef);
	if (!linked.length) return encounter;
	const resolved = resolveBestiaryRefs(linked.map((monster) => monster.bestiaryRef), index);
	let position = 0;
	return {
		...encounter,
		monsters: monsters.map((monster) => monster?.bestiaryRef
			? hydrateBestiaryParticipant(monster, resolved[position++])
			: monster),
	};
}
