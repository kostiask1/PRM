function defineChatStatBlock({ string, number, boolean, choice, array, object }) {
	const abilities = Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((key) => [key, number]));
	const skills = Object.fromEntries([
		"acrobatics", "animal handling", "arcana", "athletics", "deception", "history",
		"insight", "intimidation", "investigation", "medicine", "nature", "perception",
		"performance", "persuasion", "religion", "sleight of hand", "stealth", "survival",
	].map((key) => [key, number]));
	const entry = object({ name: string, entries: array(string) }, ["entries"]);
	const speeds = object({ walk: number, burrow: number, climb: number, fly: number, swim: number, canHover: boolean });
	const spellGroup = object({
		mode: choice("will", "constant", "daily", "rest", "weekly", "level"),
		uses: number,
		each: boolean,
		level: number,
		slots: number,
		spells: array(string),
	}, ["mode", "spells"]);
	const spellcastingEntry = object({
		name: string, ability: choice(...Object.keys(abilities)), headerEntries: array(string),
		footerEntries: array(string), groups: array(spellGroup),
	}, ["name", "groups"]);
	return {
		name: string, size: array(choice("T", "S", "M", "L", "H", "G")), type: string,
		typeTags: array(string), alignment: array(string),
		ac: array(object({ ac: number, from: array(string), condition: string }, ["ac"])),
		hp: object({ average: number, formula: string }, ["average"]), speed: speeds,
		...abilities, save: object(abilities), skill: object(skills),
		senses: array(string), passive: number, languages: array(string), cr: string,
		spellcasting: array(spellcastingEntry), trait: array(entry), action: array(entry),
		bonus: array(entry), reaction: array(entry), legendary: array(entry), mythic: array(entry),
		resist: array(string), immune: array(string), vulnerable: array(string),
		conditionImmune: array(string), legendaryActions: number,
		legendaryGroup: object({ name: string, source: string }, ["name", "source"]),
		environment: array(string), traitTags: array(string), actionTags: array(string),
		languageTags: array(string), senseTags: array(string), damageTags: array(string), miscTags: array(string),
	};
}

function projectSpellGroup(result, group) {
	const { mode, spells, uses, each, level, slots } = group;
	if (!spells.length) throw new Error("A spell group requires at least one spell.");
	if (mode === "will" || mode === "constant") {
		if (result[mode]) throw new Error(`Duplicate ${mode} spell group.`);
		result[mode] = spells;
		return;
	}
	if (mode === "level") {
		if (!Number.isInteger(level) || level < 0 || level > 9 ||
			(slots !== undefined && (!Number.isInteger(slots) || slots < 0))) {
			throw new Error("Invalid spell level or slot count.");
		}
		const levels = (result.spells ||= {});
		if (levels[level]) throw new Error("Duplicate spell level.");
		levels[level] = { spells, ...(slots !== undefined ? { slots } : {}) };
		return;
	}
	if (!Number.isInteger(uses) || uses < 1) throw new Error("Limited spell groups require a positive use count.");
	const limits = (result[mode] ||= {});
	const key = `${uses}${each ? "e" : ""}`;
	if (limits[key]) throw new Error("Duplicate spell usage group.");
	limits[key] = spells;
}

function projectChatStatBlock({ typeTags, spellcasting, ...stats }) {
	if (typeTags?.length) {
		if (!stats.type?.trim()) throw new Error("Type tags require a creature type.");
		stats.type = { type: stats.type, tags: typeTags };
	}
	if (spellcasting) {
		stats.spellcasting = spellcasting.map(({ groups, ...entry }) => {
			for (const group of groups) projectSpellGroup(entry, group);
			return entry;
		});
	}
	return stats;
}

module.exports = { defineChatStatBlock, projectChatStatBlock };
