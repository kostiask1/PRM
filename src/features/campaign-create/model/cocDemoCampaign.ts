import type {
	DemoCampaignBundle,
	DemoCampaignBundleOptions,
} from "./demoCampaign.ts";
import {
	getCocDemoCampaignContent,
	type CocDemoCampaignPerson,
} from "./cocDemoCampaignContent.ts";
import type {
	DemoCampaignLocation,
	DemoCampaignNote,
} from "./demoCampaignContent.ts";

function defaultCreateId(): string {
	return globalThis.crypto.randomUUID();
}

function toSlug(value: string): string {
	return value
		.toLowerCase()
		.replace(/[\\/:*?"<>|]/g, "")
		.trim()
		.replace(/\s+/g, "-");
}

function buildNotes(notes: DemoCampaignNote[], createId: () => string) {
	return notes.map((note) => ({
		id: createId(),
		title: note.title,
		text: note.text,
		collapsed: false,
	}));
}

function buildInvestigator(
	person: CocDemoCampaignPerson,
	order: number,
	createId: () => string,
) {
	return {
		id: createId(),
		slug: toSlug(`${person.firstName} ${person.lastName}`),
		firstName: person.firstName,
		lastName: person.lastName,
		occupation: person.occupation,
		age: person.age,
		dex: person.dex,
		hp: person.hp,
		san: person.san,
		luck: person.luck,
		keySkills: person.keySkills,
		motivation: person.motivation,
		description: person.description,
		injuries: person.injuries,
		mental: person.mental,
		spells: person.spells,
		trait: person.trait,
		notes: buildNotes(person.notes, createId),
		collapsed: false,
		isNotesCollapsed: false,
		imageUrl: null,
		order,
	};
}

function buildLocation(
	location: DemoCampaignLocation,
	order: number,
	createId: () => string,
) {
	return {
		id: createId(),
		slug: toSlug(location.name),
		name: location.name,
		description: location.description,
		notes: buildNotes(location.notes, createId),
		collapsed: false,
		isNotesCollapsed: false,
		imageUrl: null,
		order,
	};
}

function buildInvestigatorParticipant(
	hero: ReturnType<typeof buildInvestigator>,
	instanceId: string,
	createId: () => string,
): Record<string, unknown> {
	const heroFields: Record<string, unknown> = { ...hero };
	delete heroFields.id;
	const notes = Array.isArray(hero.notes)
		? hero.notes.map((note) => ({ ...note, id: createId() }))
		: [];
	return {
		...heroFields,
		notes,
		name: `${hero.firstName} ${hero.lastName}`.trim(),
		participantType: "character",
		originalCharacterId: hero.id,
		originalCharacterSlug: hero.slug,
		instanceId,
		dex: hero.dex,
		initiative: hero.dex,
		currentHp: hero.hp,
		hit_points: hero.hp,
		armor_class: 0,
		armor: 0,
		cocFirearmReady: false,
		encounterConditions: [],
	};
}

function buildDeepOneHybridParticipant(
	name: string,
	instanceId: string,
): Record<string, unknown> {
	return {
		name,
		originalBestiaryName: "Deep One Hybrid",
		source: "COC7",
		type: "Mythos",
		imageUrl: "/coc7/mythos-monsters/deep-one-hybrid-300x366.jpg",
		hp: { average: 11 },
		dex: 65,
		str: 65,
		con: 65,
		int: 65,
		initiative: 65,
		coc7: {
			url: "https://cthulhuwiki.chaosium.com/bestiary/mythos-monsters.html#deep-one-hybrid",
			stats: {
				STR: 65,
				CON: 65,
				SIZ: 50,
				DEX: 65,
				INT: 65,
				POW: 50,
				APP: 35,
			},
			hp: 11,
			armor: 0,
			build: 0,
			db: "0",
			mp: 10,
			mov: 8,
			swim: 8,
			san: "0/1D4",
			atk: 1,
			actions: [
				{ name: "Fighting", skill: 45 },
				{ name: "Dodge", skill: 30 },
			],
			power: "Hybrid — use the equipped weapon for damage. Equally mobile on land and in water.",
			uk: "Гібрид — для шкоди використовується споряджена зброя. Однаково рухливий на суші й у воді.",
			portrait: "/coc7/mythos-monsters/deep-one-hybrid-300x366.jpg",
			skills: {
				Jump: 45,
				Listen: 50,
				Stealth: 46,
				Swim: 60,
			},
		},
		instanceId,
		currentHp: 11,
		hit_points: 11,
		armor_class: 0,
		encounterConditions: [],
	};
}

function buildDeepOneParticipant(
	name: string,
	instanceId: string,
): Record<string, unknown> {
	return {
		name,
		originalBestiaryName: "Deep One",
		source: "COC7",
		type: "Mythos",
		imageUrl: "/api/bestiary/tokens/COC7/Deep%20One.png",
		hp: { average: 13 },
		dex: 50,
		str: 70,
		con: 50,
		int: 65,
		initiative: 50,
		coc7: {
			url: "https://cthulhuwiki.chaosium.com/bestiary/mythos-monsters.html#deep-one",
			portrait: "/api/coc7/deep-one.png",
			stats: {
				STR: 70,
				CON: 50,
				SIZ: 80,
				DEX: 50,
				INT: 65,
				POW: 50,
			},
			hp: 13,
			armor: 1,
			build: 1,
			db: "1D4",
			mp: 10,
			mov: 8,
			swim: 10,
			san: "0/1D6",
			atk: 1,
			actions: [
				{ name: "Fighting", skill: 45, damage: "1D6" },
				{ name: "Spear", skill: 45, damage: "1D8" },
				{ name: "Dodge", skill: 25 },
			],
			power: "Breathe underwater — breathes freely both underwater and on land. 40% chance of knowing 1D4 spells.",
			uk: "Дихання під водою — вільно дихає у воді й на суші. З імовірністю 40% знає 1D4 заклять.",
		},
		instanceId,
		currentHp: 13,
		hit_points: 13,
		armor_class: 1,
		encounterConditions: [],
	};
}

function buildTideCantorParticipant(
	name: string,
	instanceId: string,
): Record<string, unknown> {
	return {
		name,
		source: "CUSTOM",
		_localOverride: true,
		type: "Mythos",
		imageUrl: "",
		hp: { average: 12 },
		dex: 60,
		str: 55,
		con: 60,
		int: 70,
		initiative: 60,
		coc7: {
			url: "",
			portrait: "",
			stats: {
				STR: 55,
				CON: 60,
				SIZ: 60,
				DEX: 60,
				INT: 70,
				POW: 70,
			},
			hp: 12,
			armor: 0,
			build: 0,
			db: "0",
			mp: 14,
			mov: 8,
			swim: 0,
			san: "0/1D4",
			atk: 1,
			actions: [
				{ name: "Ritual Knife", skill: 45, damage: "1D4", addDb: true },
				{ name: "Dodge", skill: 30, addDb: false },
			],
			skills: {
				Occult: 70,
				Listen: 55,
				Stealth: 50,
			},
			power: "Tide Choir — knows Breath of the Deep (8 MP, 1D6 SAN, opposed POW roll).",
			uk: "Хор Припливу — знає закляття Breath of the Deep (8 MP, 1D6 SAN, протиставлена перевірка POW).",
		},
		instanceId,
		currentHp: 12,
		hit_points: 12,
		armor_class: 0,
		encounterConditions: [],
	};
}

export function buildCocDemoCampaignBundle({
	language,
	createId = defaultCreateId,
	now = () => new Date(),
}: DemoCampaignBundleOptions = {}): DemoCampaignBundle {
	const content = getCocDemoCampaignContent(language);
	const createdAt = now().toISOString();
	const stamp = now().getTime();
	const instanceId = (index: number) => `inst-${stamp}-${index}`;

	const characters = content.characters.map((person, index) =>
		buildInvestigator(person, index, createId),
	);
	const npc = content.npc.map((person, index) =>
		buildInvestigator(person, index, createId),
	);
	const locations = content.locations.map((location, index) =>
		buildLocation(location, index, createId),
	);

	const encounterId = createId();
	const cantorInstanceId = instanceId(6);
	const encounter = {
		id: encounterId,
		name: content.encounter.name,
		// Ordered by DEX descending: Clara (65), Hybrids (65), Tide Cantor (60), Arthur (50), Deep One (50)
		monsters: [
			buildInvestigatorParticipant(characters[0], instanceId(1), createId),
			buildDeepOneHybridParticipant(
				`${content.encounter.hybridName} #1`,
				instanceId(2),
			),
			buildDeepOneHybridParticipant(
				`${content.encounter.hybridName} #2`,
				instanceId(3),
			),
			buildTideCantorParticipant(
				content.encounter.cantorName,
				cantorInstanceId,
			),
			buildInvestigatorParticipant(characters[1], instanceId(4), createId),
			buildDeepOneParticipant(content.encounter.deepOneName, instanceId(5)),
		],
		dmBoard: {
			cols: 5,
			rows: 2,
			custom: false,
			dc: 11,
			round: 1,
			active: "p1",
			phases: [
				{ id: "p1", name: "Players I" },
				{ id: "dm", name: "DM Phase" },
				{ id: "p2", name: "Players II" },
			],
			tiles: [
				{
					id: "tracker",
					kind: "tracker",
					name: "Initiative Tracker",
					x: 0,
					y: 0,
					w: 1,
					h: 2,
				},
				{
					id: "live:deep one hybrid|coc7",
					kind: "live",
					name: "deep one hybrid|coc7",
					x: 1,
					y: 0,
					w: 1,
					h: 1,
				},
				{
					id: "live:deep one|coc7",
					kind: "live",
					name: "deep one|coc7",
					x: 2,
					y: 0,
					w: 1,
					h: 1,
				},
				{
					id: `live:local:${cantorInstanceId}`,
					kind: "live",
					name: `local:${cantorInstanceId}`,
					x: 3,
					y: 0,
					w: 1,
					h: 1,
				},
				{
					id: createId(),
					kind: "variantrules",
					name: content.encounter.sanityRuleTile.title,
					x: 1,
					y: 1,
					w: 1,
					h: 1,
					data: {
						cocTab: "sanity",
						name: "SAN Roll · Глузд",
						source: "Sanity",
						entries: content.encounter.sanityRuleTile.entries,
					},
				},
				{
					id: createId(),
					kind: "variantrules",
					name: content.encounter.spellTile.title,
					x: 2,
					y: 1,
					w: 1,
					h: 1,
					data: {
						cocTab: "spells",
						name: "Breath of the Deep",
						source: "Spells",
						entries: content.encounter.spellTile.entries,
					},
				},
				{
					id: createId(),
					kind: "notes",
					name: content.encounter.noteTile.title,
					title: content.encounter.noteTile.title,
					text: content.encounter.noteTile.text,
					x: 3,
					y: 1,
					w: 1,
					h: 1,
				},
				{
					id: createId(),
					kind: "web",
					name: "Call of Cthulhu Compendium",
					x: 4,
					y: 0,
					w: 1,
					h: 2,
					data: { url: "https://roll20.net/compendium/coc/BookIndex#content" },
				},
			],
			hidden: [],
			ac: {},
			resources: {},
			sidebar: true,
			locked: false,
			single: false,
		},
	};

	const scenes = content.session.scenes.map((scene) => ({
		id: createId(),
		texts: {
			summary: scene.summary,
			goal: scene.goal,
			stakes: scene.stakes,
			location: scene.location,
		},
		notes: buildNotes(scene.notes, createId),
		collapsed: false,
		isNotesCollapsed: false,
		imageUrl: null,
		encounterId: scene.hasEncounter ? encounterId : null,
	}));

	return {
		systemId: "coc7",
		gameSystem: "coc7",
		dataVersion: 1,
		meta: {
			id: createId(),
			slug: toSlug(content.campaignName),
			name: content.campaignName,
			completed: false,
			completedAt: null,
			order: 0,
			createdAt,
			description: content.description,
			notes: buildNotes(content.notes, createId),
		},
		sessions: [
			{
				fileName: `${content.session.name}.json`,
				content: {
					id: createId(),
					name: content.session.name,
					order: 0,
					createdAt,
					data: {
						notes: buildNotes(content.session.notes, createId),
						scenes,
						encounters: [encounter],
						npcs: [],
						locations: [],
						result_text: "",
					},
				},
			},
		],
		entities: { characters, npc, locations },
		aiResponses: [],
	};
}
