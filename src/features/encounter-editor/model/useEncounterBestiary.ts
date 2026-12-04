import { useEffect, useMemo, useState } from "react";
import { bestiaryApi, type BestiaryMonster } from "../../../entities/bestiary/index.js";
import {
	bestiaryRefKey,
	hydrateBestiaryParticipant,
	type BestiaryRef,
} from "../../../../shared/encounterBestiary.mjs";
import type { EncounterParticipant } from "./participantSynchronization.ts";

export function useEncounterBestiary<T extends { monsters: EncounterParticipant[] }>(
	encounter: T | null,
	refreshVersion: string | number | null | undefined,
): T | null {
	const [resolved, setResolved] = useState(new Map<string, BestiaryMonster | null>());
	const requestKey = useMemo(() => {
		const refs = new Map<string, BestiaryRef>();
		for (const participant of encounter?.monsters ?? []) {
			const ref = participant.bestiaryRef;
			if (ref) refs.set(bestiaryRefKey(ref), ref);
		}
		return JSON.stringify([...refs.entries()].sort(([left], [right]) => left.localeCompare(right)));
	}, [encounter]);

	useEffect(() => {
		const refs: [string, BestiaryRef][] = JSON.parse(requestKey);
		if (!refs.length) return;
		const controller = new AbortController();
		let retryTimer: ReturnType<typeof setTimeout> | null = null;
		const resolveRefs = (attempt: number) => {
			void bestiaryApi.resolveReferences(refs.map(([, ref]) => ref), controller.signal)
				.then((monsters) => {
					if (monsters && !controller.signal.aborted) {
						setResolved(new Map(refs.map(([key], index) => [key, monsters[index] ?? null])));
					}
				})
				.catch((error: unknown) => {
					if (controller.signal.aborted) return;
					if (attempt === 0) {
						retryTimer = setTimeout(() => {
							if (!controller.signal.aborted) resolveRefs(1);
						}, 1200);
						return;
					}
					console.error("Failed to load encounter stat blocks", error);
				});
		};
		resolveRefs(0);
		return () => {
			controller.abort();
			if (retryTimer !== null) clearTimeout(retryTimer);
		};
	}, [requestKey, refreshVersion]);

	return useMemo(() => {
		if (!encounter) return null;
		return {
			...encounter,
			monsters: encounter.monsters.map((monster) => {
				if (!monster.bestiaryRef) return monster;
				const source = resolved.get(bestiaryRefKey(monster.bestiaryRef));
				return source === undefined ? monster : hydrateBestiaryParticipant(monster, source);
			}),
		};
	}, [encounter, resolved]);
}
