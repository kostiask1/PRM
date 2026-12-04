export interface BestiaryRef {
	source: string;
	name: string;
	id?: string | number;
}

export function createBestiaryRef(monster: Record<string, unknown>): BestiaryRef | undefined;
export function bestiaryRefKey(ref: BestiaryRef): string;
export function resolveBestiaryRefs<T>(refs: BestiaryRef[], index: Map<string, T>): (T | null)[];
export function compactBestiaryParticipant<T>(monster: T): T;
export function setLinkedParticipantName<T>(participant: T, nextName: unknown): T;
export function localizeBestiaryParticipant<T>(monster: T): T;
export function hydrateBestiaryParticipant<T>(participant: T, bestiaryMonster: Record<string, unknown> | null): T;
export function hydrateEncounterBestiary<T>(encounter: T, index: Map<string, unknown>): T;
export function hasStatBlockChanges(current: Record<string, unknown>, next: Record<string, unknown>, options?: { partial?: boolean }): boolean;
export function mergeEncounterStatPatch(current: Record<string, unknown>, patch: Record<string, unknown>, normalized: Record<string, unknown>): Record<string, unknown>;
