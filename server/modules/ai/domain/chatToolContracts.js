const { defineChatStatBlock, projectChatStatBlock } = require("./chatStatBlockContract");

const {
	validateCreatureText,
	validateNonCreatureText,
} = require("./creatureTextTags");

const string = { type: "STRING" };
const number = { type: "NUMBER" };
const boolean = { type: "BOOLEAN" };
const choice = (...values) => ({ ...string, enum: values });
const array = (items) => ({ type: "ARRAY", items });
const object = (properties, required = []) => ({
	type: "OBJECT",
	properties,
	...(required.length ? { required } : {}),
});

const scope = choice("campaign", "session");
const sessionScope = choice("session");
const target = { id: string, targetClientId: string };
const note = object({ title: string, text: string });
const sessionFields = { name: string, result_text: string };
const personFields = {
	firstName: string, lastName: string, name: string, race: string, class: string,
	level: { ...number, description: "Optional integer from 1 to 20. Omit when unknown." }, description: string, motivation: string, trait: string,
	notes: array(note),
};
const locationFields = { name: string, description: string, notes: array(note) };
const sceneFields = {
	texts: object({ summary: string, goal: string, stakes: string, location: string }),
	notes: array(note),
	npcs: array(object({ name: string, description: string }, ["name"])),
	encounterId: string,
	encounterClientId: string,
};
const participant = object({
	monsterName: {
		...string,
		description: "Exact official English or custom Bestiary monster name. Required when omitting instanceId and bestiaryId (adding, replacing, or refreshing a creature).",
	},
	bestiaryId: {
		...string,
		description: "Optional exact ID of an existing CUSTOM Bestiary monster from customBestiary.monsterRefs. Use with source \"CUSTOM\" when omitting instanceId.",
	},
	name: {
		...string,
		description: "Optional display label in the encounter (e.g. 'Skeleton 1'). Never put a display-only alias in monsterName.",
	},
	instanceId: {
		...string,
		description: "Exact existing participant instanceId to keep unchanged. Omit when adding, replacing, or refreshing a creature from the Bestiary.",
	},
	source: {
		...string,
		description: "Exact Bestiary source code (e.g. XMM, MM, CUSTOM). Required whenever a monster name exists in multiple Bestiary sources.",
	},
	npcId: string,
	npcClientId: string,
});

const statBlock = defineChatStatBlock({ string, number, boolean, choice, array, object });

const contracts = new Map();

function add(name, description, parameters, operation) {
	contracts.set(name, { name, description, parameters, operation });
}

function mutation(op, entity, description, parameters, toOperation) {
	add(`${op}_${entity.replaceAll("-", "_")}`, description, parameters, (args) => ({
		op,
		entity,
		...toOperation(args),
	}));
}

function identity(args) {
	const { id, targetClientId, scope: entityScope } = args;
	if (id !== undefined && targetClientId !== undefined) {
		throw new Error("Supply only one of id and targetClientId.");
	}
	return {
		...(args.sessionClientId !== undefined ? { sessionClientId: args.sessionClientId } : {}),
		...(id !== undefined ? { id } : {}),
		...(targetClientId !== undefined ? { targetClientId } : {}),
		...(entityScope !== undefined ? { scope: entityScope } : {}),
	};
}

function requireTarget(args) {
	if (args.id === undefined && args.targetClientId === undefined) {
		throw new Error("Supply id or targetClientId.");
	}
	return identity(args);
}

function nonempty(value, field) {
	if (!Object.keys(value).length) throw new Error(`${field} must include a field.`);
	return value;
}

function defineResource(entity, fields, entityScope, {
	create = true, update = true, remove = true, implicit = false, createFields = fields,
} = {}) {
	const scopeArgs = entityScope ? { scope: entityScope } : {};
	const scopeRequired = entityScope === scope ? ["scope"] : [];
	const targetArgs = implicit ? (entity === "session" ? { sessionClientId: string } : {}) : target;
	const fixedScope = entityScope?.enum?.length === 1 ? { scope: entityScope.enum[0] } : {};
	if (create) {
		const sessionArgs = entityScope === sessionScope || entityScope === scope ? { sessionClientId: string } : {};
		mutation("create", entity, `Create a ${entity}. Set clientId to refer to it in the same plan.`,
			object({ ...scopeArgs, ...sessionArgs, clientId: string, data: object(createFields) }, [...scopeRequired, "data"]),
			({ clientId, sessionClientId, data, ...args }) => ({
				...fixedScope, ...identity(args), ...(clientId !== undefined ? { clientId } : {}),
				...(sessionClientId !== undefined ? { sessionClientId } : {}),
				data: nonempty(data, "data"),
			}));
	}
	if (update) {
		mutation("update", entity, `Update only the supplied fields of the ${entity}.`,
			object({ ...scopeArgs, ...targetArgs, patch: object(fields) }, [...scopeRequired, "patch"]),
			({ patch, ...args }) => ({
				...fixedScope, ...(implicit ? identity(args) : requireTarget(args)), patch: nonempty(patch, "patch"),
			}));
	}
	if (remove) {
		mutation("delete", entity, `Delete the specified ${entity}.`,
			object({ ...scopeArgs, ...target }, scopeRequired), (args) => ({ ...fixedScope, ...requireTarget(args) }));
	}
}

add("read_workspace", "Read the selected workspace context for the current campaign or Bestiary.",
	object({ section: choice("campaign", "session", "currentScene", "currentEncounter", "mentionedEntities", "characters", "npcs", "locations", "bestiary") }, ["section"]));
add("search_notes", "Find visible campaign, session, or scene notes by title or text.",
	object({ query: string, scope: choice("campaign", "session", "scene") }, ["query", "scope"]));
add("select_plan_session", "Select the existing session targeted by subsequent commands using an exact fileName from WORKSPACE CONTEXT.",
	object({ fileName: string }, ["fileName"]));
defineResource("campaign", { description: string }, null, { create: false, remove: false, implicit: true });
defineResource("session", { ...sessionFields, notes: array(note) }, null, { update: false, remove: false });
defineResource("session", sessionFields, null, { create: false, remove: false, implicit: true });
defineResource("scene", sceneFields, sessionScope, { createFields: { name: string, ...sceneFields } });
const encounterFields = { name: string, monsters: array(participant) };
defineResource("encounter", encounterFields, sessionScope, {
	createFields: { ...encounterFields, sceneId: string, sceneClientId: string },
});
defineResource("npc", personFields, scope);
defineResource("character", personFields, choice("campaign"));
defineResource("location", locationFields, scope);

for (const entity of ["campaign", "session", "scene", "character", "npc", "location"]) {
	const implicit = entity === "campaign" || entity === "session";
	const scoped = entity === "npc" || entity === "location";
	const owner = {
		...(implicit ? {} : target),
		...(entity === "session" ? { sessionClientId: string } : {}),
		...(scoped ? { scope } : {}),
	};
	const required = scoped ? ["scope"] : [];
	const toOwner = implicit ? identity : requireTarget;
	mutation("appendNote", entity, `Add a note to the ${entity}.`,
		object({ ...owner, note }, [...required, "note"]),
		({ note: value, ...args }) => ({ ...toOwner(args), note: nonempty(value, "note") }));
	mutation("updateNote", entity, `Update a note title or text on the ${entity}.`,
		object({ ...owner, noteId: string, patch: note }, [...required, "noteId", "patch"]),
		({ noteId, patch, ...args }) => ({ ...toOwner(args), noteId, patch: nonempty(patch, "patch") }));
	mutation("deleteNote", entity, `Delete a note from the ${entity}.`,
		object({ ...owner, noteId: string }, [...required, "noteId"]),
		({ noteId, ...args }) => ({ ...toOwner(args), noteId }));
}

for (const entity of ["npc", "location"]) {
	mutation("moveScope", entity, `Move the ${entity} between the campaign and the active session.`,
		object({ id: string, from: scope, to: scope, sessionClientId: string }, ["id", "from", "to"]),
		({ id, from, to, sessionClientId }) => {
			if (from === to) throw new Error("Source and destination must differ.");
			return { id, from, to, ...(sessionClientId ? { sessionClientId } : {}) };
		});
}

mutation("create", "monster", "Create a custom monster with a structured D&D stat block. Follow the creature text tag rules.",
	object({ stats: object(statBlock, ["name"]) }, ["stats"]),
	({ stats }) => {
		const data = projectChatStatBlock(stats);
		if (!data.name.trim()) throw new Error("A monster name is required.");
		return { data: { ...data, source: "CUSTOM" } };
	});
mutation("update", "monster", "Update a custom monster by ID with the changed stat block fields.",
	object({ id: string, stats: object(statBlock) }, ["id", "stats"]),
	({ id, stats }) => ({ id, patch: nonempty(projectChatStatBlock(nonempty(stats, "stats")), "stats") }));
mutation("delete", "monster", "Delete a custom monster by ID.", object({ id: string }, ["id"]), ({ id }) => ({ id }));
mutation("update", "encounter-creature", "Update an encounter creature by its instance ID with the changed stat block fields.",
	object({ id: string, encounterId: string, stats: object(statBlock) }, ["id", "stats"]),
	({ id, encounterId, stats }) => ({
		id, ...(encounterId !== undefined ? { encounterId } : {}),
		patch: nonempty(projectChatStatBlock(nonempty(stats, "stats")), "stats"),
	}));

function isObject(value) {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validate(schema, value, path) {
	if (schema.type === "OBJECT") {
		if (!isObject(value)) throw new Error(`${path} must be an object.`);
		for (const field of schema.required || []) {
			if (!Object.hasOwn(value, field)) throw new Error(`${path}.${field} is required.`);
		}
		for (const [field, item] of Object.entries(value)) {
			if (!Object.hasOwn(schema.properties, field)) throw new Error(`${path}.${field} is unsupported.`);
			validate(schema.properties[field], item, `${path}.${field}`);
		}
		return;
	}
	if (schema.type === "ARRAY") {
		if (!Array.isArray(value)) throw new Error(`${path} must be an array.`);
		value.forEach((item, index) => validate(schema.items, item, `${path}[${index}]`));
		return;
	}
	if (typeof value !== schema.type.toLowerCase() || (schema.type === "NUMBER" && !Number.isFinite(value)) ||
		(schema.enum && !schema.enum.includes(value))) {
		throw new Error(`${path} has an invalid value.`);
	}
	if (/\.(?:id|noteId|clientId|targetClientId|sessionClientId|sceneId|sceneClientId|encounterId|encounterClientId|instanceId|npcId|npcClientId|bestiaryId)$/.test(path) && !value.trim()) {
		throw new Error(`${path} must be a nonempty ID.`);
	}
}

function getChatToolDeclarations(bestiaryOnly = false) {
	return Array.from(contracts.values())
		.filter(({ name }) => !bestiaryOnly || name === "read_workspace" || name.endsWith("_monster"))
		.map(({ name, description, parameters }) => ({ name, description, parameters }));
}

function resolveChatToolCall({ name, args }, bestiaryOnly = false) {
	const contract = contracts.get(name);
	if (!contract || (bestiaryOnly && name !== "read_workspace" && !name.endsWith("_monster"))) {
		throw new Error("The tool is unavailable in this workspace.");
	}
	if (/^(create|update)_(npc|character)$/.test(name)) {
		const field = name.startsWith("create") ? "data" : "patch";
		const value = args?.[field]?.level;
		if (value !== undefined) {
			const level = typeof value === "string" && /^[0-9]+$/.test(value.trim()) ? Number(value) : value;
			if (!Number.isInteger(level) || level < 1 || level > 20) {
				throw new Error(`${name}.${field}.level must be an integer from 1 to 20. Omit if unknown.`);
			}
			args = { ...args, [field]: { ...args[field], level } };
		}
	}
	validate(contract.parameters, args, name);
	if (name === "create_encounter" || name === "update_encounter") {
		const field = name === "create_encounter" ? "data" : "patch";
		const monsters = args?.[field]?.monsters;
		if (Array.isArray(monsters)) {
			monsters.forEach((entry, index) => {
				if (entry.instanceId === undefined && !entry.monsterName?.trim() && !entry.bestiaryId?.trim()) {
					throw new Error(`${name}.${field}.monsters[${index}].monsterName is required when instanceId is omitted. Use the exact Bestiary name in monsterName and put any display label in name.`);
				}
				if (entry.bestiaryId !== undefined && entry.source && entry.source.trim().toUpperCase() !== "CUSTOM") {
					throw new Error(`${name}.${field}.monsters[${index}].bestiaryId can only be used with source CUSTOM.`);
				}
			});
		}
	}
	if (args.stats) {
		validateCreatureText(args.stats, name + ".stats");
	} else if (contract.operation) {
		if (args.data !== undefined) validateNonCreatureText(args.data, name + ".data");
		if (args.patch !== undefined) validateNonCreatureText(args.patch, name + ".patch");
		if (args.note !== undefined) validateNonCreatureText(args.note, name + ".note");
	}
	if (name === "search_notes") {
		if (!args.query.trim()) throw new Error("The note query is empty.");
		return { searchNotes: args };
	}
	if (name === "select_plan_session") return { sessionFileName: args.fileName };
	return contract.operation ? { operation: contract.operation(args) } : { section: args.section };
}

module.exports = { getChatToolDeclarations, resolveChatToolCall };
