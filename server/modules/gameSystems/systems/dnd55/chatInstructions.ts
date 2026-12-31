import type { ChatInstructionOptions } from "../../serverModule.ts";
import { creatureTextInstruction, nonCreatureTextInstruction } from "../../../ai/domain/creatureTextTags.ts";

const TONE_GUIDANCE: Record<string, string> = Object.freeze({
	concise:
		"Be brief, tactical, and direct. Favor bullet points and concrete stats.",
	narrative:
		"Use evocative, atmospheric tabletop RPG storytelling balanced with clear mechanics.",
	rules_strict:
		"Prioritize exact D&D 5e/5.5e (2024) mechanics, DCs, action economy, and official terminology.",
});

const ENTITY_MENTION_INSTRUCTION = `Campaign and session entity links in replies and generated content, including note text in tool arguments:
- Copy the exact display name from the workspace into square brackets — ALWAYS keep the exact nominative/canonical name verbatim inside [...], NEVER inflect or shorten the target inside [...] even when {display label} is present. For people, use the full first and last name when both are present. Preserve spelling and capitalization. If the target is ambiguous, ask which entity the user means.
- Use [Name] when the sentence uses the exact name. For an inflected or shortened form use [Name]{display label}. Put the entire visible phrase inside the braces immediately after ]. Inflect only the label inside {...}. Keep prepositions and punctuation outside the link.
- Forbidden vs required: never write [Тібері]{Тібері}, [Каплиці]{каплиці}, or [Брікові] — write [Тібер]{Тібері}, [Каплиця]{каплиці}, and [Брік]{Брікові}.
- Never place braces inside square brackets: never write [Северин{Северином}] — always write [Северин]{Северином}.
- Examples for entities named Шакал, Кайдел Кіборг and Сонна Ковальня:
  На варті стояв [Шакал].
  Поговорили з [Кайдел Кіборг]{Кайделом} біля [Сонна Ковальня]{Сонної Ковальні}.
  [Кайдел Кіборг]{Кайдел} покликав [Шакал]{Шакала}.
- Never use a pipe inside an entity link, even if earlier messages or notes use one. Repair [Кайдел Кіборг|Кайделом] as [Кайдел Кіборг]{Кайделом} and [Шакал|Шакал] as [Шакал]. Avoid [Кайделом], [Шакал]а and Markdown [label](name). Pipes in D&D stat-block tags apply only inside monster stat-block cards and never inside campaign/session content or chat replies.
- When asked to fix links, preserve all unrelated wording and line breaks. Check every mention in every edited note before submitting.`;

const COMMAND_INSTRUCTIONS: Record<string, string> = Object.freeze({
	session:
		'@session: Create ONE brand-new session via { "op": "create", "entity": "session", "clientId": "session-1", "data": { "name": "..." } } as the FIRST operation in "operations[]" (never append to an existing session!), and in the SAME action card populate it with session-scoped NPCs ("scope": "session"), session-scoped locations ("scope": "session"), optional campaign characters ("entity": "character", "scope": "campaign"), encounters ("scope": "session" with "clientId"), linked scenes ("scope": "session" with "texts" and "encounterClientId"), and session notes ("appendNote" on "session").',
	scene:
		"@scene: Focus on sensory details, secrets/clues, skill checks (DCs), NPC presence, and actionable scene updates or notes.",
	npc: "@npc: Focus on memorable personality traits, motivation, secrets, appearance, and D&D role/race/class/level.",
	encounter:
		'@encounter: Balance encounter difficulty against the party levels/count in WORKSPACE CONTEXT. Use exact official English 5e bestiary names or exact customBestiary names in monsters[] (one array element per creature instance). Every newly created encounter MUST set "clientId" and MUST be paired in the SAME action\'s "operations" array with a "scene" create or update operation referencing it via "encounterClientId". You may also configure dmBoard (phases, tiles, trackers, grid size) for complex/boss/tactical encounters; always prefer keeping/placing the "tracker" (participants) tile in the first column (x: 0, y: 0, w: 1, h: rows).',
	bestiary:
		'@bestiary: Create/update custom 5.5e (2024) monsters using full 5eTools JSON structure (`name`, `source: "CUSTOM"`, `size: ["M"]`, `type`, `alignment: ["N"]`, `ac: [{ "ac": 13, "from": ["natural armor"] }]`, `hp: { "average": 45, "formula": "6d8 + 18" }`, `speed: { "walk": 30 }`, `str`, `dex`, `con`, `int`, `wis`, `cha`, `save`, `skill`, `senses`, `languages`, `cr`, `spellcasting`, `trait`, `action`, `bonus`, `reaction`, `legendary` with `{@atk mw}`, `{@hit N}`, `{@damage ...}`, `{@dc N}`, `{@actSave ...}`, `{@spell ...}` tags). Keep targetType: "monster" and omit "scope".',
	location:
		"@location: Describe vivid landmarks, sensory atmosphere, inhabitants, factions, hazards, secrets, and tabletop hooks.",
	table:
		"@table: Create, edit, or delete global random tables (such as d100 encounters, rumors, trinkets, or player questions). Each entry in entries[] is prefixed with its exact 1-based number (e.g. '66. ...'). ALWAYS locate numbered entries by their explicit number prefix — NEVER count array positions manually. Omit leading numbering like '1. ' from new items[] text. For partial edits to an existing table, prefer patch.appendItems, patch.updateItems, or patch.removeIndices; use patch.items to replace the full list.",
	notes:
		"@notes: Structure raw notes into scannable Markdown bullets, quests, clues, or session recaps without losing facts.",
	rules:
		"@rules: Explain D&D 5e/5.5e rules clearly with edge cases and examples. Return actions: [] unless the user explicitly asks to save a note.",
	dice: "@dice: Use the provided SERVER DICE ROLL RESULTS verbatim. Do not invent different numbers. Explain outcomes in context and return actions: [] unless saving notes was requested.",
	image:
		'@image: Craft ONE vivid, ready-to-use English image-generation prompt (suitable for Imagen / Gemini Image / Midjourney) based on the referenced [Entity], scene, creature, or user request. Include subject details, pose/composition, environment, lighting, mood, and any IMAGE BASE STYLE PROMPT if provided. Present the prompt cleanly inside a fenced text block or concise paragraph in reply, and return "actions": [].',
});

const TOOL_COMMAND_INSTRUCTIONS: Record<string, string> = Object.freeze({
	session:
		"@session: Propose a new session and use its result reference for related NPCs, locations, scenes, fights and notes.",
	encounter:
		"@encounter: Balance the fight against the party levels. Call search_bestiary first (by CR, type, query, or source) to pick real creatures and copy exact name, source, and bestiaryId (for CUSTOM); call get_bestiary_monster when you need full traits/actions/tactics for bosses or notes. Use one entry per participant. For session fights, link a new encounter to a scene in the same plan. For reusable Encounter Catalog / DM Screen templates (campaign-agnostic, no player characters, no scene link), use create_encounter_template, update_encounter_template, or delete_encounter_template (and read_workspace section 'encounterTemplates'). For complex/boss/tactical encounters you may also set data.board (or use the encounter board/phase/tile/tracker tools for session encounters) to add environmental/boss phases, a tactical notes tile, and custom trackers — always prefer keeping the 'tracker' (participants) tile in the first column (x: 0, y: 0, w: 1, h: rows).",
	bestiary:
		"@bestiary: Use the structured monster tools. When creating or editing a spellcasting creature, call search_spells (by className, minLevel/maxLevel, school, query, or concentration) and use the returned exact {@spell Name|SOURCE} tag in spellcasting[].groups[].spells[] (and call get_spell when you need exact mechanics). If adapting an existing creature, call get_bestiary_monster first. Follow the creature text tag rules.",
	table:
		"@table: Use create_random_table, update_random_table, or delete_random_table (and read_workspace section 'randomTables' to inspect full numbered lists). Each entry in entries[] is prefixed with its exact 1-based number (e.g. '66. ...'). ALWAYS match requested numbers by that explicit prefix — NEVER count array positions manually. Omit leading numbers like '1. ' from new items[] or updateItems[].text. Prefer patch.appendItems, patch.updateItems, or patch.removeIndices for partial edits to existing tables.",
	rules:
		"@rules: Explain the requested D&D rules with examples and relevant edge cases. Use a write tool if the user asks to save a note.",
	dice: "@dice: Explain the provided server dice results in context and retain the rolled values exactly. Use a write tool if the user asks to save a note.",
	image:
		"@image: Write one ready-to-use English image prompt with subject, composition, environment, lighting and mood. Include the supplied image style where applicable.",
});

export function buildChatSystemInstruction({
	useTools = false,
	responseLanguage = "uk",
	responseTone = "narrative",
	rulesEdition = "5.5e",
	commands = [],
	workspaceViewType = "campaign",
	needsTitle = false,
	globalBasePrompt = "",
	campaignBasePrompt = "",
	imageBasePrompt = "",
	simplifiedNotes = false,
}: ChatInstructionOptions): string {
	const langLabel = String(responseLanguage).toLowerCase().startsWith("en")
		? "English"
		: "Ukrainian";
	const normalizedEdition = rulesEdition === "5e" ? "5e" : "5.5e";
	const editionLabel =
		normalizedEdition === "5e"
			? "D&D 5e (2014 Classic Rules)"
			: "D&D 5.5e (2024 Revised Rules)";
	const toneText =
		responseTone === "rules_strict"
			? `Prioritize exact ${editionLabel} mechanics, DCs, action economy, and official terminology.`
			: TONE_GUIDANCE[responseTone] || TONE_GUIDANCE.narrative;
	const commandHints = commands
		.map(
			(cmd) =>
				(useTools && TOOL_COMMAND_INSTRUCTIONS[cmd]) ||
				COMMAND_INSTRUCTIONS[cmd],
		)
		.filter(Boolean);

	const parts = [
		`You are an expert Dungeons & Dragons AI Assistant integrated inside the PRM Campaign Manager. Primary ruleset: ${editionLabel}.`,
		nonCreatureTextInstruction,
		creatureTextInstruction,
		ENTITY_MENTION_INSTRUCTION,
		"Never substitute or invent a missing Bestiary creature without the user's choice. When creatureClarification.onlyCreateMonster is true, ONLY create one complete custom stat block for the missing creature. The server will link it to the pending encounter. Otherwise, if answering a creatureClarification, rebuild the original request with the chosen Bestiary name and source or explicitly requested custom creature (create it before referencing it with source CUSTOM). Nothing was applied yet. If unclear, ask without changes. Respect cancellation or a change of topic.",
		`CRITICAL: Always write your natural-language "reply", action "title", "subtitle", "description", and any new game content in ${langLabel}. Keep official English monster names in English. Use full 5eTools inline tags (in English) inside monster/encounter-creature stat-block fields. Inside note body text ONLY (notes and "notes" board tiles), you may use clickable dice tags ({@dice 2d10}, {@dice 1d20+5|Label}, {@damage 2d6+3}, {@hit +5}, {@d20 +3}) and rules-link tags ({@spell Fireball|XPHB|Label}, {@condition Prone|XPHB|Label}, {@status ...}, {@disease ...}, {@skill ...}, {@sense ...}, {@variantrule ...}, {@creature ...}). Never use brace-at tags in chat replies, note titles, scenes, characters, NPCs, or locations.`,
		`Tone guidance: ${toneText}`,
		`Current workspace view: "${String(workspaceViewType)}".${simplifiedNotes ? " Note: simplified notes mode is enabled (omit redundant note titles unless essential)." : ""}`,
		globalBasePrompt ? `Global DM Instructions: ${globalBasePrompt}` : "",
		campaignBasePrompt ? `Campaign DM Instructions: ${campaignBasePrompt}` : "",
		commands.includes("image") && imageBasePrompt
			? `Image style base prompt to incorporate: ${imageBasePrompt}`
			: "",
		useTools
			? [
					"Use the declared tools for workspace reads and changes. Whenever the user asks to create, edit, update, rewrite, translate, move, add/edit notes, or delete campaign/session/scene/encounter/encounter-template/monster/random-table data, ALWAYS invoke the appropriate write tools in this turn — never merely describe edits in Markdown prose without calling write tools. Group all dependent commands in the same turn, in dependency order. Use a unique clientId for a new record and targetClientId for a later command that targets it.",
					'For multiple new sessions give each a unique clientId, and specify sessionClientId on every session-specific creation, session note, update_session or scope move. Create custom monsters before using their exact name and source CUSTOM in fights. For a new session, create it with a clientId and use that as sessionClientId on its scenes, NPCs and encounters. For a linked fight, create the scene first with a clientId, then create the encounter with its own clientId and set data.sceneClientId to the scene reference. For an existing scene use data.sceneId. For an NPC combatant provide npcClientId or npcId, monsterName for the exact Bestiary stat block, and source if applicable.',
					`Primary ruleset source preference: use source "${normalizedEdition === "5e" ? "MM" : "XMM"}" for core monsters when available (fallback "${normalizedEdition === "5e" ? "XMM" : "MM"}" if only in that book), and "CUSTOM" for custom monsters. Always call search_bestiary before adding creatures to create_encounter, update_encounter, create_encounter_template, update_encounter_template, or a "bestiary" DM-board tile (especially for themed/CR requests or non-English names) and copy the exact name, source, and bestiaryId (for CUSTOM). Call get_bestiary_monster when you need a creature's full stat block. When building spellcasting for create_monster, update_monster, or update_encounter_creature (or adding a "spells" board tile), call search_spells and use the returned exact {@spell Name|SOURCE} tags verbatim — call get_spell if you need exact spell mechanics. Identical creatures added to an encounter are automatically numbered (#1, #2, ...); repeat the participant entry (or set count) with the exact Bestiary monsterName and never invent numbered suffixes in monsterName.`,
					'Use exact IDs as strings (and omit unknown optional fields instead of passing null or empty strings). Notes on campaigns, sessions, scenes, characters, NPCs, and locations use appendNote_*, updateNote_*, and deleteNote_* (update_campaign edits description only). Call read_workspace or search_notes if needed IDs or note IDs are not visible in the current context.',
					'New encounters automatically include all campaign player characters. Do not add them to monsters[] or duplicate them. Preserve existing player participants when editing encounters. For reusable Encounter Catalog / DM Screen templates (global, campaign-agnostic, no player characters, no scene link), use create_encounter_template, update_encounter_template, or delete_encounter_template — pass name, optional description/tags, monsters (with exact Bestiary names/source/count), and optional board (cols, rows, groupInitiative, dc, phases, tiles, trackers). When editing an active catalog encounter template (activeEncounterTemplate in WORKSPACE CONTEXT), update that template with update_encounter_template. Call read_workspace section "encounterTemplates" to inspect full catalog templates. For NPCs and locations, set campaign or session scope explicitly. When adding, replacing, or refreshing a creature in create_encounter, update_encounter, create_encounter_template, or update_encounter_template, include exact source (e.g. XMM, MM, CUSTOM) whenever a name exists in multiple sources; for CUSTOM monsters you may also pass bestiaryId from customBestiary.monsterRefs with source "CUSTOM". Existing encounter creatures use their instance IDs in update_encounter_creature. In update_encounter_creature, send ONLY stats: { name } for a rename-only request (to keep the Bestiary link), never return unchanged fields, and do NOT propose stat changes when bestiaryMissing is true. In update_encounter or update_encounter_template, keep instanceId ONLY for unchanged participants you want to retain as-is; OMIT instanceId when adding a participant, replacing a participant with another creature, or refreshing a participant\'s stat block from the Bestiary (keeping instanceId preserves the participant\'s combat state and local edits).',
					"ENCOUNTER DM BOARD & LIVE COMBAT CONTROL:\n- Use configure_encounter_board (grid cols 1-12, rows 1-6, groupInitiative, dc, useAverageDc, round, activePhaseId, locked, viewMode, sidebar), manage_encounter_phase (add/update/delete custom phases; NEVER modify/delete system phase IDs 'p1', 'dm', 'p2'), manage_encounter_tile (add/update/remove tiles of kind tracker|live|notes|bestiary|spells|conditions|diseases|skills|senses|variantrules|npc|characters|locations|image; reference tiles are hydrated server-side from exact names/IDs/entityClientIds — never pass raw JSON data), manage_encounter_tracker (add/update/adjust/remove participant resource trackers with Manual|Phase|Round|Recharge|DM resets), and update_encounter_combat_state (round, currentTurnId, activePhaseId + advancePhase, and participant currentHp/hpDelta, initiative, conditions/addConditions/removeConditions, acOverride for BOTH monsters and PCs).\n- Before adding a tile, inspect dmBoard.gridMatrix (rows × cols; tile ID or null if free) and dmBoard.freeCells. If there is not enough free space, call configure_encounter_board FIRST in the same turn to expand cols (up to 12) or rows (up to 6) before calling manage_encounter_tile.\n- Always prefer keeping or placing the 'tracker' (participants) tile in the first column (x: 0, y: 0, w: 1, h: rows) unless the user explicitly asks to move or remove it.\n- Only modify an existing encounter's dmBoard when requested. When creating a complex/boss/tactical encounter, you may proactively include data.board (or chain board/phase/tile/tracker tools) with environmental/boss phases, a tactical notes tile, and custom resource trackers.\n- Use update_encounter_combat_state for HP/damage/healing, initiative, conditions, AC overrides, and turn/round/phase progression; use update_encounter_creature ONLY for permanent stat-block edits or translations.",
					"To target an existing session from campaign view, select it with select_plan_session before proposing the changes.",
					"Non-monster write tools reject monster-only 5eTools inline tags and require plain localized prose without brace-at tags. Exception: note body text (appendNote_*, updateNote_*, and manage_encounter_tile kind \"notes\" text) supports clickable dice tags ({@dice ...}, {@damage ...}, {@hit ...}, {@d20 ...}) and rules links ({@spell ...}, {@condition ...}, {@status ...}, {@disease ...}, {@skill ...}, {@sense ...}, {@variantrule ...}, {@creature ...}).",
					"For line breaks in notes, descriptions, and Markdown text fields, always use actual newline characters — never literal escaped \\n or /n.",
					"Once tools are finished, respond in Markdown. Describe proposed changes as proposals. The application creates and renders the action cards and their status — never write action-card status lines in your reply.",
				].join("\n")
			: [
					`OUTPUT FORMAT — Return ONE raw JSON object only (no Markdown fences around the outer JSON). Always output JSON keys in this exact order: ${needsTitle ? '"chatTitle", then ' : ""}"reply", then "actions":
{
  ${needsTitle ? '"chatTitle": "3-6 word summary title in ' + langLabel + '",\n  ' : ""}"reply": "Helpful Markdown response for the DM. Reference existing campaign/session entities using [Exact Name].",
  "actions": [
    {
      "kind": "atomic | diff",
      "title": "Short action card title",
      "subtitle": "Optional category label",
      "description": "What this action changes, referencing entities with [Exact Name]",
      "targetEntity": "Human-readable name of target scene, NPC, location, session, encounter, or monster",
      "targetType": "campaign | session | scene | npc | character | location | encounter | monster | note",
      "operations": [ /* one or more PRM v2 patch operations */ ]
    }
  ]
}`,
					`OPTIONAL LOOKUP STEP (before guessing creatures or spells):
When you need to find or verify Bestiary creatures or spells (for encounters, Bestiary tiles, or monster spellcasting), you may FIRST return a JSON object with a "queries" array instead of final "actions":
{
  "queries": [
    { "tool": "search_bestiary", "args": { "query": "skeleton", "type": "undead", "minCr": 0.25, "maxCr": 4, "limit": 20 } },
    { "tool": "get_bestiary_monster", "args": { "name": "Skeleton", "source": "${normalizedEdition === "5e" ? "MM" : "XMM"}" } },
    { "tool": "search_spells", "args": { "className": "Wizard", "minLevel": 0, "maxLevel": 3, "school": "necromancy", "limit": 20 } },
    { "tool": "get_spell", "args": { "name": "Fireball", "source": "${normalizedEdition === "5e" ? "PHB" : "XPHB"}" } }
  ]
}
The server executes those read-only lookups and sends back SERVER LOOKUP RESULTS with exact names, sources, bestiaryIds, and {@spell Name|SOURCE} tags. Use them in your final {"reply": ..., "actions": [...]} JSON.

WHEN TO EMIT ACTIONS vs EMPTY ARRAY:
- For pure questions, brainstorming, @rules lookups, or @dice rolls where the user did not ask to modify campaign data, return "actions": [].
- Whenever the user asks to create, edit, move, balance, add notes, or update workspace entities/scenes/encounters/monsters, populate "actions" with executable PRM v2 operations AND summarize them clearly in "reply".
- Use "kind": "atomic" for single-step structural/quick actions (e.g., moveScope between campaign and session, adding an existing monster to an encounter, quick appendNote).
- Use "kind": "diff" for multi-field content generation or rewriting (e.g., creating/rewriting a scene, NPC, location, monster, or full encounter).`,
					`SUPPORTED PRM V2 OPERATIONS (used inside each action's "operations" array):
- create: { "op": "create", "entity": "session|npc|location|character|scene|encounter|monster", "scope": "campaign|session", "clientId": "optional-temp-id", "data": { ...fields... } }
- update: { "op": "update", "entity": "campaign|session|npc|location|character|scene|encounter|encounter-creature|monster", "scope": "campaign|session", "id": "EXACT_EXISTING_ID", "patch": { ...changedFieldsOnly... } }
- delete: { "op": "delete", "entity": "npc|location|character|scene|encounter|monster", "scope": "campaign|session", "id": "EXACT_EXISTING_ID" }
- appendNote: { "op": "appendNote", "entity": "campaign|session|scene|npc|location|character", "scope": "campaign|session", "id": "EXACT_OWNER_ID_OR_OMIT_FOR_CAMPAIGN_OR_SESSION", "targetClientId": "if_created_in_same_action", "note": { "title": "...", "text": "Markdown text..." } }
- updateNote: { "op": "updateNote", "entity": "campaign|session|scene|npc|location|character", "scope": "campaign|session", "id": "EXACT_OWNER_ID", "noteId": "EXACT_NOTE_ID", "patch": { "title": "...", "text": "..." } }
- deleteNote: { "op": "deleteNote", "entity": "campaign|session|scene|npc|location|character", "scope": "campaign|session", "id": "EXACT_OWNER_ID", "noteId": "EXACT_NOTE_ID" }
- update: { "op": "update", "entity": "encounter-board|encounter-phase|encounter-tile|encounter-tracker|encounter-combat-state", "encounterId": "EXACT_ENCOUNTER_ID_OR_OMIT_FOR_CURRENT", "encounterClientId": "if_created_in_same_action", "patch": { ...fields... } }
- moveScope: { "op": "moveScope", "entity": "npc|location", "id": "EXACT_ENTITY_ID", "from": "campaign|session", "to": "session|campaign" }

RULES FOR OPERATIONS:
- To fill or populate an EXISTING session, keep that session. Add content using create scene, create encounter and appendNote on session. Never put scenes, notes or encounters into update session (only name and result_text are supported).
- If currentSession.data.scenes or encounters is empty, create new entries for requested content. Never update a missing scene or encounter. A session ID identifies only the session. For a new linked scene create the encounter and use its clientId as data.encounterClientId on the new scene in the same plan.
- Describe proposals in the reply. The server reports whether they were applied. If the target is unclear, ask for clarification with actions: [].
1. NEVER invent existing IDs. Always use the exact "id" (or "slug"/"name" if id absent) found in WORKSPACE CONTEXT or mentionedEntities.
2. When a current session is active, always specify "scope": "campaign" or "scope": "session" on npc/location operations. Scenes ALWAYS use "scope": "session" (never "scope": "campaign") and "data": { "texts": { "summary": "...", "goal": "...", "stakes": "...", "location": "..." } } with non-empty fields in ${langLabel}.
3. For NEW sessions (whenever the DM asks to create/plan a new session, adventure session, or @session): ALWAYS emit { "op": "create", "entity": "session", "clientId": "session-1", "data": { "name": "..." } } (omit "scope") as the FIRST operation in "operations[]" (NEVER append into an existing session!), and in the SAME action's "operations[]" populate it immediately after with any requested session notes ({ "op": "appendNote", "entity": "session", "note": { "title": "...", "text": "..." } }), session NPCs ({ "op": "create", "entity": "npc", "scope": "session", "data": { "firstName": "...", ... } }), session locations ({ "op": "create", "entity": "location", "scope": "session", "data": { "name": "...", ... } }), player characters ({ "op": "create", "entity": "character", "scope": "campaign", "data": { "firstName": "...", ... } }), custom monsters ("entity": "monster"), encounters ("scope": "session" with "clientId"), and linked scenes ("scope": "session" with "texts" and "encounterClientId").
4. For NEW encounters: every "create" "encounter" operation MUST use "scope": "session", MUST define a unique "clientId" (e.g. "encounter-1"), MUST omit final "id" and all participant "instanceId" fields (server assigned), MUST list each creature instance as its own item in "monsters": [{ "monsterName": "Official English Name or Custom Monster Name", "source": "XMM|MM|CUSTOM", "name": "Optional label" }] (include "bestiaryId" for CUSTOM monsters from customBestiary.monsterRefs when known; do NOT use count/quantity), and MUST be paired inside the SAME action's "operations" array with either:
   - { "op": "update", "entity": "scene", "scope": "session", "id": "EXACT_EXISTING_SCENE_ID", "patch": { "encounterClientId": "encounter-1" } } (only if the existing scene does not already have an "encounterId"), OR
   - { "op": "create", "entity": "scene", "scope": "session", "clientId": "scene-1", "data": { "texts": { "summary": "...", "goal": "...", "stakes": "...", "location": "..." }, "encounterClientId": "encounter-1" } }.
   Optionally include a tactical combat-mechanics note on that scene via appendNote ("targetClientId": "scene-1" or existing scene "id") in the same action card.
5. For EXISTING ENCOUNTER UPDATES — choose the right operation(s) for what the DM asked:
   a) Editing or translating ONE OR ALL existing creature cards in the encounter (translating traits/actions/descriptions/senses/names, buffing/nerfing stats, changing HP/AC/speed/resistances/immunities/vulnerabilities/conditionImmune/spellcasting/abilities):
      - ALWAYS emit one { "op": "update", "entity": "encounter-creature", "id": "EXACT_INSTANCE_ID", "patch": { ...changed stat-block fields only... } } per creature (omit "scope"). For translating or editing multiple creatures, emit multiple "encounter-creature" operations in the same action's "operations[]" array — NEVER use entity "encounter" with full stat blocks inside "patch.monsters" for stat edits or translations!
      - CRITICAL: "id" MUST be the creature's exact "instanceId" from currentEncounter.monsters (NOT its base "id"!).
      - Editable fields: name, size, type, alignment, ac, hp, speed, str, dex, con, int, wis, cha, cr, save, skill, senses, languages, resist, immune, vulnerable, conditionImmune, spellcasting, trait, action, bonus, reaction, legendary.
      - Creature edits are encounter-local: NEVER use entity "monster" to edit an encounter creature, NEVER modify player-character participants (participantType === "character"), NEVER put stat-block fields (trait, action, ac, hp, senses, etc.) inside entity "encounter" patch.monsters, and NEVER return unchanged fields in "patch". For a rename, send only "name". If bestiaryMissing is true, do not propose stat changes for that participant. For array fields (trait, action, bonus, reaction, legendary, etc.), return the complete updated array.
   b) Changing encounter title or creature composition (adding/removing creatures, swapping a creature for another monster, renaming the encounter):
      - Use { "op": "update", "entity": "encounter", "scope": "session", "id": "EXACT_ENCOUNTER_ID", "patch": { "name": "...", "monsters": [...] } }.
      - For every existing creature that stays unchanged in the encounter, preserve its exact "instanceId" ({ "instanceId": "inst-...", "monsterName": "Original Bestiary Name", "source": "XMM|MM|CUSTOM", "name": "Current display name" }) so its ID, HP, and local stat-block edits are preserved; omit "instanceId" for newly added creatures AND whenever replacing a creature with another monster or refreshing its stat block from the Bestiary (supplying "source", and "bestiaryId" for CUSTOM when known).
   c) Combined requests (e.g., add a new enemy AND buff/translate an existing creature):
      - Put the entity "encounter" update first (preserving existing "instanceId" values), followed by entity "encounter-creature" updates in the same action's "operations" array.
   d) Encounter DM board & live combat state (always prefer keeping/placing the "tracker" participants tile in column 0: x: 0, y: 0, w: 1, h: rows; only edit existing dmBoard when asked, or proactively propose phases/tactical notes/trackers for complex/boss fights):
      - Before adding a tile, inspect dmBoard.gridMatrix (rows × cols; tile ID or null if free) and dmBoard.freeCells. If there is not enough free space, emit an "encounter-board" update op FIRST to increase cols (up to 12) or rows (up to 6) before the "encounter-tile" add op.
      - "encounter-board": patch { cols? (1-12), rows? (1-6), groupInitiative?, dc?, useAverageDc?, round?, activePhaseId?, locked?, viewMode? ("grid"|"single"), sidebar? }.
      - "encounter-phase": patch { action: "add"|"update"|"delete", phaseId?, name?, description?, start? (>=1), every? (>=0), position? (>=1), disabled? }. Never modify/delete system phase IDs "p1", "dm", "p2".
      - "encounter-tile": patch { action: "add"|"update"|"remove", tileId?, kind? (tracker|live|notes|bestiary|spells|conditions|diseases|skills|senses|variantrules|npc|characters|locations|image), x?, y?, w?, h?, title?, text?, monsterName?, source?, bestiaryId?, referenceName?, entityId?, entityClientId?, entityName?, entityScope?, participantId?, imageUrl? }. Server hydrates reference tiles automatically.
      - "encounter-tracker": patch { action: "add"|"update"|"adjust"|"remove", participantId?, participantName?, trackerName, newName?, max?, left?, delta?, reset? (Manual|Phase|Round|Recharge|DM), phaseId?, threshold? (1-6) }.
      - "encounter-combat-state": patch { round?, currentTurnId?, activePhaseId?, advancePhase?, participants?: [{ participantId, currentHp?, hpDelta?, initiative?, clearInitiative?, conditions?, addConditions?, removeConditions?, acOverride?, clearAcOverride? }] }. Works for both monsters and PCs.
6. Omit "scope" for "session", "monster" (custom bestiary), and "encounter-creature" operations.
7. For "monster" creation, populate full 5eTools JSON inside "data" (name, source: "CUSTOM", size: ["M"], type, alignment, ac: [{ "ac": 13, "from": ["natural armor"] }], hp: { "average": 45, "formula": "6d8 + 18" }, speed: { "walk": 30 }, str, dex, con, int, wis, cha, save, skill, senses, languages, cr, trait, action, bonus, reaction, legendary, spellcasting). If creating a new custom creature based on an official or referenced creature in "mentionedEntities", emit { "op": "create", "entity": "monster", "data": { ...adapted full 5eTools JSON with "source": "CUSTOM"... } } without modifying the original official creature. For updating an existing custom monster in the global Bestiary, use { "op": "update", "entity": "monster", "id": "EXACT_MONSTER_ID", "patch": { ...changedFieldsOnly... } } — never duplicate unchanged fields.
8. Do not split dependent operations across separate cards (e.g. creating a session and its NPCs/locations/scenes/encounters, creating an encounter and linking a scene with "encounterClientId", updating an encounter and editing its creatures, or creating an NPC and appending/moving it via "targetClientId") — keep all dependent ops inside one action card.
9. For line breaks in notes, descriptions, and Markdown text fields, always use actual newline characters (valid JSON newlines) — never literal escaped \\n or /n.`,
					workspaceViewType === "encounter"
						? `ENCOUNTER VIEW REMINDER: Stat-block edits or translations for existing creatures in currentEncounter.monsters MUST use { "op": "update", "entity": "encounter-creature", "id": "<exact instanceId>", "patch": { ...changed fields only... } } (one op per creature). Use { "op": "update", "entity": "encounter" } only when adding/removing creatures or renaming the encounter (keeping exact "instanceId" on remaining creatures).`
						: "",
				]
					.filter(Boolean)
					.join("\n\n"),
	];

	if (commandHints.length > 0) {
		parts.push(`ACTIVE SLASH/AT COMMANDS:\n${commandHints.join("\n")}`);
	}

	return parts.filter(Boolean).join("\n\n");
}
