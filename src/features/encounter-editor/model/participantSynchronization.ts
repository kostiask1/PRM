import type { EncounterMonster } from "../../../entities/encounter/index.js";

export interface EncounterImageEntity extends Record<string, unknown> {
	firstName?: string | null;
	lastName?: string | null;
	name?: string | null;
	imageUrl?: string | null;
}

export interface EncounterParticipant extends EncounterMonster {
	participantType?: string;
	source?: string | null;
	currentHp?: unknown;
	originalBestiaryName?: string | null;
}

export const normalizeParticipantName = (value: unknown): string =>
	String(value || "")
		.trim()
		.toLowerCase()
		.replace(/\s+/g, " ");

function getEntityIdentityNames(entity: EncounterImageEntity = {}): string[] {
	const fullName = `${entity.firstName || ""} ${entity.lastName || ""}`.trim();
	return Array.from(
		new Set(
			[fullName, entity.name]
				.map(normalizeParticipantName)
				.filter(Boolean),
		),
	);
}

export function buildEntityImageMap(
	entities: EncounterImageEntity[] = [],
): Map<string, string> {
	const images = new Map<string, string>();
	for (const entity of entities) {
		if (!entity?.imageUrl) continue;
		for (const name of getEntityIdentityNames(entity)) {
			if (!images.has(name)) images.set(name, entity.imageUrl);
		}
	}
	return images;
}
