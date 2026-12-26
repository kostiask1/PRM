import { useSyncExternalStore } from "react";

const key = "prm.gameSystemAccent";
const change = "prm:game-system-accent";
let temporary: boolean | undefined;

function read() {
	if (temporary !== undefined) return temporary;
	try {
		return localStorage.getItem(key) !== "false";
	} catch {
		return true;
	}
}

function subscribe(notify: () => void) {
	window.addEventListener(change, notify);
	window.addEventListener("storage", notify);
	return () => {
		window.removeEventListener(change, notify);
		window.removeEventListener("storage", notify);
	};
}

export function useGameSystemAccent() {
	return useSyncExternalStore(subscribe, read);
}

export function setGameSystemAccent(enabled: boolean) {
	try {
		localStorage.setItem(key, String(enabled));
		temporary = undefined;
	} catch {
		temporary = enabled;
	}
	window.dispatchEvent(new Event(change));
}
