// Keep the generation examples aligned with parserTags.ts and contentTokens.ts.
const referenceTags = "spell creature condition status disease variantrule skill sense quickref";
const textTags = "action link item book area hazard trap deck optfeature reward feat charoption background race filter note i italic b bold";
const namedTags = new Set((referenceTags + " " + textTags).split(" "));

const creatureTextInstruction = `Creature text (including actions, traits and spellcasting): use only the following inline tags. Use one pair of braces per tag, never double or nest braces. Use ordinary localized prose for anything else.
- Saving throw: {@actSave wis} {@dc 13}. Alternatively use {@savingThrow wis} or write the ability in localized prose followed by {@dc 13}. Choose ONE lowercase ability from str, dex, con, int, wis, cha. IMPORTANT: @actSave, @savingThrow, and @dc already expand to the full localized saving-throw phrase and DC (for example, "Wisdom saving throw DC 13" / "Рятівний кидок Мудрості КС 13"), so NEVER write "saving throw" / "рятівний кидок" or "DC" / "КС" immediately before them. Use {@ability dex} when only the ability name is needed in prose. Never use @save or join the ability and DC with a pipe. The JSON save field stores the creature's saving throw bonuses.
- Outcomes: {@actSaveFail}, {@actSaveFail 5}, {@actSaveSuccess}, {@actSaveSuccessOrFail}. These tags already expand to localized result clauses (for example, "On a failure," / "У разі провалу,"), so do not duplicate those words in prose. Ability name: {@ability dex}.
- Attack: {@atk mw} {@hit 5} to hit, reach 5 ft. {@h}10 ({@damage 2d6 + 3}) slashing damage. Use mw, rw, mw,rw, ms, rs or ms,rs for @atk. For {@atkr m} use m, r, m,r, ms, rs or ms,rs. Use {@hitYourSpellAttack} for a variable spell attack bonus.
- Rolls and effects: {@dice 1d6}, {@scaledice 1d6}, {@scaledamage 2d6}, {@recharge 5}, {@chance 50}. Use numeric modifiers and real dice formulas. Avoid separate attack_bonus, damage_dice and damage_bonus fields.
- References: ${referenceTags}. Use canonical English names, e.g. {@condition stunned}, {@skill Perception}, {@sense darkvision}, {@spell Gust of Wind|XPHB}. Omit unknown sources. Use tagged spells in spell lists.
- Text and formatting only: ${textTags}. Prefer plain text unless formatting is needed, e.g. {@b Important}. Keep surrounding prose in the requested language.`;

function validTag(tag, argument) {
	if (namedTags.has(tag)) return Boolean(argument.split("|")[0].trim());
	switch (tag) {
		case "ability": case "actsave": case "savingthrow":
			return /^(str|dex|con|int|wis|cha)$/.test(argument);
		case "atk": return /^(mw|rw|mw,rw|ms|rs|ms,rs)$/.test(argument);
		case "atkr": return /^(m|r|m,r|ms|rs|ms,rs)$/.test(argument);
		case "hit": return /^[+-]?\d+$/.test(argument);
		case "dc": return /^\d+$/.test(argument);
		case "actsavefail": return !argument || /^\d+$/.test(argument);
		case "recharge": return !argument || /^\d+(?:-\d+)?$/.test(argument);
		case "h": case "actsavesuccess": case "actsavesuccessorfail": return !argument;
		case "hityourspellattack": return true;
		case "dice": case "damage": case "scaledice": case "scaledamage": case "chance":
			return Boolean(argument.split("|")[0].trim());
		default: return false;
	}
}

function validateCreatureText(value, path) {
	if (value && typeof value === "object") {
		for (const [key, child] of Object.entries(value)) validateCreatureText(child, path + "." + key);
		return;
	}
	if (typeof value !== "string") return;
	for (const match of value.matchAll(/\{+\s*@[^{}]*\}*/g)) {
		const parsed = /^\{@([a-z]+)(?:\s+(\S[^{}]*))?\}$/i.exec(match[0]);
		if (parsed && validTag(parsed[1].toLowerCase(), parsed[2] || "")) continue;
		throw new Error(`${path}: unsupported tag ${match[0].slice(0, 80)}. Use the listed tags or plain text. For saves use e.g. {@actSave wis} {@dc 13}.`);
	}
}

module.exports = { creatureTextInstruction, validateCreatureText };
