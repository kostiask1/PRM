import { useCallback, useEffect, useMemo, useState } from "react";

import { bestiaryApi, type BestiaryMonster } from "../../../entities/bestiary/index.js";
import {
	bestiaryRefKey,
	hydrateBestiaryParticipant,
	type BestiaryRef,
} from "../../../../shared/encounterBestiary.mjs";
import {
	getEncounterParticipants,
	isEncounterResource,
	isObjectSnapshot,
	type PreviewResource,
} from "./aiResponseModal.ts";

function isBestiaryRef(value: unknown): value is BestiaryRef {
	return (
		isObjectSnapshot(value) &&
		typeof value.source === "string" &&
		typeof value.name === "string"
	);
}

function collectEncounterRefs(
	snapshot: unknown,
	refs: Map<string, BestiaryRef>,
): void {
	for (const participant of getEncounterParticipants(snapshot)) {
		if (isBestiaryRef(participant.bestiaryRef)) {
			refs.set(bestiaryRefKey(participant.bestiaryRef), participant.bestiaryRef);
		}
	}
}

export function useAiResponseBestiaryHydration(
	resources: readonly PreviewResource[],
): (snapshot: unknown) => unknown {
	const [resolved, setResolved] = useState(
		new Map<string, BestiaryMonster | null>(),
	);

	const requestKey = useMemo(() => {
		const refs = new Map<string, BestiaryRef>();
		for (const resource of resources) {
			if (!isEncounterResource(resource)) continue;
			collectEncounterRefs(resource.before, refs);
			collectEncounterRefs(resource.after, refs);
		}
		return JSON.stringify(
			[...refs.entries()].sort(([left], [right]) => left.localeCompare(right)),
		);
	}, [resources]);

	useEffect(() => {
		const refs: [string, BestiaryRef][] = JSON.parse(requestKey);
		if (!refs.length) return;
		const controller = new AbortController();
		void bestiaryApi
			.resolveReferences(
				refs.map(([, ref]) => ref),
				controller.signal,
			)
			.then((monsters) => {
				if (monsters && !controller.signal.aborted) {
					setResolved(
						new Map(
							refs.map(([key], index) => [key, monsters[index] ?? null]),
						),
					);
				}
			})
			.catch((error: unknown) => {
				if (!controller.signal.aborted) {
					console.error("Failed to load AI preview stat blocks", error);
				}
			});
		return () => controller.abort();
	}, [requestKey]);

	return useCallback(
		(snapshot: unknown): unknown => {
			if (!isObjectSnapshot(snapshot) || !Array.isArray(snapshot.monsters)) {
				return snapshot;
			}
			let changed = false;
			const nextMonsters = snapshot.monsters.map((participant) => {
				if (!isObjectSnapshot(participant) || !isBestiaryRef(participant.bestiaryRef)) {
					return participant;
				}
				const source = resolved.get(bestiaryRefKey(participant.bestiaryRef));
				if (source === undefined) return participant;
				changed = true;
				return hydrateBestiaryParticipant(participant, source);
			});
			return changed ? { ...snapshot, monsters: nextMonsters } : snapshot;
		},
		[resolved],
	);
}
