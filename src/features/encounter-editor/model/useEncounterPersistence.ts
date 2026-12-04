import { useCallback, useEffect, useRef, useState } from "react";
import { sessionApi } from "../../../entities/session/index.js";
import type {
	EncounterUpdateResult,
	SessionDomainId,
} from "../../../entities/session/index.js";
import type { EncounterEditorState } from "./contracts.ts";
import { compactBestiaryParticipant } from "../../../../shared/encounterBestiary.mjs";

export interface EncounterFlushOptions {
	throwOnError?: boolean;
	updateUi?: boolean;
}

interface EncounterPersistenceOptions {
	campaignSlug: string;
	sessionId: string;
	encounterId: SessionDomainId;
	onSaved?: (result: EncounterUpdateResult, hasNewer: boolean) => void;
	onError?: (error: unknown, encounter: EncounterEditorState, hasNewer: boolean) => void;
}

export interface EncounterPersistence {
	flush: (
		options?: EncounterFlushOptions,
	) => Promise<EncounterUpdateResult | null>;
	hasPendingSave: () => boolean;
	isSaving: boolean;
	scheduleSave: (encounter: EncounterEditorState, debounceMs?: number) => void;
}

export function useEncounterPersistence({
	campaignSlug,
	sessionId,
	encounterId,
	onSaved,
	onError,
}: EncounterPersistenceOptions): EncounterPersistence {
	const [isSaving, setIsSaving] = useState(false);
	const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const pendingEncounterRef = useRef<EncounterEditorState | null>(null);
	const saveQueueRef = useRef<Promise<unknown>>(Promise.resolve());
	const queuedCountRef = useRef(0);
	const lastSaveFailureRef = useRef<{ error: unknown } | null>(null);

	const clearTimer = useCallback(() => {
		if (!saveTimeoutRef.current) return;
		clearTimeout(saveTimeoutRef.current);
		saveTimeoutRef.current = null;
	}, []);

	const flush = useCallback(
		async ({
			throwOnError = false,
			updateUi = true,
		}: EncounterFlushOptions = {}): Promise<EncounterUpdateResult | null> => {
			clearTimer();
			const pendingEncounter = pendingEncounterRef.current;
			pendingEncounterRef.current = null;
			if (!pendingEncounter) {
				await saveQueueRef.current;
				if (throwOnError && lastSaveFailureRef.current) throw lastSaveFailureRef.current.error;
				return null;
			}
			queuedCountRef.current += 1;
			if (updateUi) setIsSaving(true);
			const save = saveQueueRef.current.then(async () => {
				try {
					const result = await sessionApi.updateEncounter(campaignSlug, sessionId, encounterId, {
						...pendingEncounter,
						monsters: pendingEncounter.monsters?.map(compactBestiaryParticipant),
					});
					lastSaveFailureRef.current = null;
					if (result) onSaved?.(result, queuedCountRef.current > 1 || Boolean(pendingEncounterRef.current));
					return result;
				} catch (error) {
					lastSaveFailureRef.current = { error };
					onError?.(error, pendingEncounter, queuedCountRef.current > 1 || Boolean(pendingEncounterRef.current));
					if (throwOnError) throw error;
					return null;
				} finally {
					queuedCountRef.current -= 1;
					if (updateUi && queuedCountRef.current === 0 && !pendingEncounterRef.current) setIsSaving(false);
				}
			});
			saveQueueRef.current = save.catch(() => null);
			return save;
		},
		[campaignSlug, clearTimer, encounterId, onError, onSaved, sessionId],
	);

	const scheduleSave = useCallback(
		(encounter: EncounterEditorState, debounceMs = 0) => {
			pendingEncounterRef.current = encounter;
			clearTimer();
			setIsSaving(true);
			if (debounceMs > 0) {
				saveTimeoutRef.current = setTimeout(() => void flush(), debounceMs);
				return;
			}
			void flush();
		},
		[clearTimer, flush],
	);

	const hasPendingSave = useCallback(
		() => Boolean(saveTimeoutRef.current || pendingEncounterRef.current || queuedCountRef.current),
		[],
	);

	useEffect(
		() => () => {
			void flush({ updateUi: false });
		},
		[flush],
	);

	return { flush, hasPendingSave, isSaving, scheduleSave };
}
