import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";
import { buildCocDemoCampaignBundle } from "../src/features/campaign-create/model/cocDemoCampaign.ts";
import { validateCampaignBundleCollection } from "../server/modules/backups/http/archiveRequestSchemas.ts";
import { characters } from "../shared/game-systems/systems/coc7/characters.ts";
import { creatures } from "../shared/game-systems/systems/coc7/creatures.ts";
import { normalizeBoardState } from "../shared/encounterBoard.ts";

test("CoC 7e demo campaign bundle is localized, linked, valid, and wired into coc7 UI", async () => {
	for (const language of ["en", "uk", "fr"]) {
		let counter = 0;
		const bundle = buildCocDemoCampaignBundle({
			language,
			createId: () => `coc-id-${++counter}`,
			now: () => new Date("2026-01-01T00:00:00.000Z"),
		});

		assert.equal(bundle.systemId, "coc7");
		assert.equal(bundle.gameSystem, "coc7");
		assert.equal(bundle.dataVersion, 1);

		assert.deepEqual(validateCampaignBundleCollection(bundle, "body", "coc7"), []);
		assert.ok(validateCampaignBundleCollection(bundle, "body", "dnd55").length > 0);

		assert.equal(
			bundle.meta.name,
			language === "uk"
				? "Туман над пірсом Солтмарш"
				: "Fog over Saltmarsh Pier",
		);

		const ids = [];
		const collectIds = (value) => {
			if (Array.isArray(value)) return value.forEach(collectIds);
			if (!value || typeof value !== "object") return;
			if (typeof value.id === "string" && value.id.startsWith("coc-id-")) {
				ids.push(value.id);
			}
			Object.values(value).forEach(collectIds);
		};
		collectIds(bundle);
		assert.equal(new Set(ids).size, ids.length, `${language}: duplicate IDs`);

		const names = new Set(
			[...bundle.entities.characters, ...bundle.entities.npc].map((p) =>
				`${p.firstName} ${p.lastName}`.trim().toLowerCase(),
			),
		);
		bundle.entities.locations.forEach((l) => names.add(String(l.name).toLowerCase()));
		const text = JSON.stringify(bundle);
		for (const [, mention] of text.matchAll(/\[([^\[\]"]+)\]/g)) {
			assert.ok(
				names.has(mention.toLowerCase()),
				`${language}: unresolved mention [${mention}]`,
			);
		}

		for (const person of [...bundle.entities.characters, ...bundle.entities.npc]) {
			assert.deepEqual(characters.validate(person), [], `${language}: invalid investigator ${person.firstName}`);
			assert.equal(person.race, undefined);
			assert.equal(person.class, undefined);
			assert.equal(person.level, undefined);
		}

		const session = bundle.sessions[0];
		assert.ok(!/[\\/:*?"<>|]/.test(session.fileName));
		const { scenes, encounters } = session.content.data;
		const linked = scenes.filter((scene) => scene.encounterId !== null);
		assert.equal(linked.length, 1);
		assert.equal(linked[0].encounterId, encounters[0].id);

		const encounter = encounters[0];
		const heroIds = new Set(bundle.entities.characters.map((c) => c.id));
		const heroSlugs = new Set(bundle.entities.characters.map((c) => c.slug));
		const instanceIds = encounter.monsters.map((m) => m.instanceId);
		assert.equal(new Set(instanceIds).size, instanceIds.length);

		const heroParticipants = encounter.monsters.filter((m) => m.participantType === "character");
		assert.equal(heroParticipants.length, bundle.entities.characters.length);
		for (const participant of heroParticipants) {
			assert.equal(participant.id, undefined);
			assert.ok(heroIds.has(participant.originalCharacterId));
			assert.ok(heroSlugs.has(participant.originalCharacterSlug));
			const sourceHero = bundle.entities.characters.find(
				(c) => c.id === participant.originalCharacterId,
			);
			assert.ok(sourceHero);
			for (const field of ["firstName", "lastName", "occupation", "age", "dex", "hp", "san", "luck", "motivation", "trait"]) {
				assert.equal(participant[field], sourceHero[field], `${language}:${field}`);
			}
		}

		const creatureParticipants = encounter.monsters.filter((m) => m.participantType !== "character");
		assert.equal(creatureParticipants.length, 4);
		for (const monster of creatureParticipants) {
			assert.equal(creatures.valid(monster), true, `${language}: invalid coc7 creature ${monster.name}`);
		}
		const cantor = creatureParticipants.find((m) => m._localOverride === true);
		assert.ok(cantor, `${language}: missing local custom creature`);
		assert.equal(cantor.source, "CUSTOM");

		const normalizedBoard = normalizeBoardState(encounter.dmBoard, encounter.monsters);
		assert.equal(normalizedBoard.custom, false);
		assert.ok(normalizedBoard.tiles.some((t) => t.id === "tracker" && t.kind === "tracker"));
		assert.ok(normalizedBoard.tiles.some((t) => t.kind === "live" && t.name === "deep one hybrid|coc7"));
		assert.ok(normalizedBoard.tiles.some((t) => t.kind === "live" && t.name === "deep one|coc7"));
		assert.ok(normalizedBoard.tiles.some((t) => t.kind === "live" && t.name === `local:${cantor.instanceId}`));
		assert.ok(normalizedBoard.tiles.some((t) => t.kind === "variantrules" && t.data?.cocTab === "sanity"));
		assert.ok(normalizedBoard.tiles.some((t) => t.kind === "variantrules" && t.data?.cocTab === "spells"));
		assert.ok(normalizedBoard.tiles.some((t) => t.kind === "notes"));
		assert.ok(
			normalizedBoard.tiles.some(
				(t) =>
					t.kind === "web" &&
					t.data?.url === "https://roll20.net/compendium/coc/BookIndex#content",
			),
		);
	}

	const coc7UiSource = await fs.readFile("src/app/game-systems/coc7.ts", "utf8");
	assert.match(coc7UiSource, /buildDemoCampaignBundle:\s*buildCocDemoCampaignBundle/);
});
