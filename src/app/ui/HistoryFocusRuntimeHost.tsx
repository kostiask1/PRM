import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router";
import {
	HISTORY_FOCUS_EVENT,
	focusHistoryTargetField,
	getHistoryFocusNavigation,
	scrollToHistoryTarget,
	type HistoryFocusTarget,
} from "../../entities/history/index.js";
import { buildNavigationUrl } from "../../shared/lib/index.js";

import "../../assets/components/HistoryFocus.css";

const FOCUS_DELAYS = [80, 180, 420, 850, 1400, 2200] as const;

function scheduleFocus(
	hashes: string[],
	field: string | null = null,
	caretOffset: number | null = null,
	caretValueRevision: string | null = null,
	isCurrent = () => true,
): Array<number> {
	let settled = false;
	return FOCUS_DELAYS.map((delay) => window.setTimeout(() => {
		if (settled || !isCurrent()) return;
		for (const hash of hashes) {
			const located = scrollToHistoryTarget(hash);
			if (!located) continue;
			if (
				!field ||
				focusHistoryTargetField(
					hash,
					field,
					caretOffset,
					caretValueRevision,
				)
			) {
				settled = true;
			}
			return;
		}
	}, delay));
}

export default function HistoryFocusRuntimeHost() {
	const location = useLocation();
	const navigate = useNavigate();
	const locationState = useRef(location.state);
	locationState.current = location.state;
	const cancelFocus = useRef<(() => void) | null>(null);
	const historyHash = location.hash.startsWith("#history-") ? location.hash : "";

	useEffect(() => () => cancelFocus.current?.(), []);
	useEffect(() => {
		// Wait for React Router to expose the new hash before sections read the URL.
		window.dispatchEvent(new HashChangeEvent("hashchange"));
	}, [historyHash]);
	useEffect(() => {
		if (cancelFocus.current || !window.location.hash) return undefined;
		const timers = scheduleFocus([window.location.hash]);
		return () => timers.forEach((timer) => window.clearTimeout(timer));
	}, [location.pathname]);

	useEffect(() => {
		const handleFocus = (event: Event) => {
			const target = (event as CustomEvent<HistoryFocusTarget>).detail;
			if (!target) return;
			const navigation = getHistoryFocusNavigation(target);
			const current = window.location;
			const pathname = navigation.preserveCurrentRoute
				? current.pathname
				: buildNavigationUrl(
					navigation.campaignSlug,
					navigation.sessionFileName,
					navigation.encounterId,
				);
			const sameRoute = pathname === current.pathname;
			const encodedHash = navigation.hash
				? `#${encodeURIComponent(navigation.hash)}`
				: "";
			cancelFocus.current?.();
			cancelFocus.current = null;
			navigate(
				{ pathname, search: sameRoute ? current.search : "", hash: encodedHash },
				{ replace: sameRoute, state: sameRoute ? locationState.current : null },
			);
			if (!encodedHash) return;

			const isCurrent = () =>
				current.pathname === pathname && current.hash === encodedHash;
			const hashes = [
				encodedHash,
				...navigation.fallbackHashes.map(
					(hash) => `#${encodeURIComponent(hash)}`,
				),
			];
			const timers = scheduleFocus(
				hashes,
				target.field || null,
				target.caretOffset ?? null,
				target.caretValueRevision ?? null,
				isCurrent,
			);
			const cleanupTimer = window.setTimeout(() => {
				cancelFocus.current = null;
				timers.forEach((timer) => window.clearTimeout(timer));
				if (isCurrent()) {
					navigate(
						{ pathname, search: current.search, hash: "" },
						{ replace: true, state: locationState.current },
					);
				}
			}, 3400);
			cancelFocus.current = () => {
				window.clearTimeout(cleanupTimer);
				timers.forEach((timer) => window.clearTimeout(timer));
			};
		};
		window.addEventListener(HISTORY_FOCUS_EVENT, handleFocus);
		return () => window.removeEventListener(HISTORY_FOCUS_EVENT, handleFocus);
	}, [navigate]);

	return null;
}
