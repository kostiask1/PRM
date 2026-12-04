const { hydrateEncounterBestiary } = require("../../../../shared/encounterBestiary.mjs");

async function hydrateEncounterContext(data, getBestiaryIndex) {
	if (!Array.isArray(data?.encounters) || !data.encounters.some((encounter) =>
		Array.isArray(encounter?.monsters) && encounter.monsters.some((monster) => monster?.bestiaryRef),
	)) return data;
	const index = typeof getBestiaryIndex === "function" ? await getBestiaryIndex() : null;
	if (!index) return data;
	return { ...data, encounters: data.encounters.map((encounter) => hydrateEncounterBestiary(encounter, index)) };
}

module.exports = { hydrateEncounterContext };
