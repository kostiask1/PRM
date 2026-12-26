const key = "prm.lastGameSystem";
export let coc = false;
let mainPort = "";

export function systemHref(id: string) {
	const url = new URL("/?system=" + id, location.href);
	if (coc && id === "dnd55") url.port = mainPort;
	return url.href;
}

export async function initializeSystem() {
	const params = new URLSearchParams(location.search);
	let preferred = location.pathname === "/" && !params.has("drive") ? params.get("system") : "dnd55";
	try {
		preferred ??= localStorage.getItem(key);
	} catch { /* Private browsing. */ }
	const open = preferred === "coc7";
	const response = await fetch("/api/game-system" + (open ? "?open=coc7" : ""), {cache:"no-store"});
	// A running legacy PRM can serve a newer dist before its next restart.
	if (response.status === 404 && !open) {
		const health = await fetch("/api/health", { cache: "no-store" });
		if (health.ok && (await health.json()).ok === true) return true;
	}
	if (response.status === 404) throw new Error("Restart RunProject to enable game system selection.");
	if (!response.ok) throw new Error("Could not start the selected game system. Check the RunProject window.");
	const info = await response.json();
	coc = info.id === "coc7";
	if (coc) {
		mainPort = String(info.mainPort);
		// Older CoC builds cached D&D responses for a week on this origin.
		const migrated = "prm.coc7.references.catalog1";
		try {
			if ("caches" in window && !localStorage.getItem(migrated)) {
				const keys = await caches.keys();
				await Promise.all(keys.filter(key => key.startsWith("prm-api-cache-")).map(key => caches.delete(key)));
				localStorage.setItem(migrated, "1");
			}
		} catch { /* Storage may be disabled. */ }
		return true;
	}
	if (info.id !== "dnd55") throw new Error("Unknown game system");
	if (location.pathname === "/" && !params.has("drive")) {
		try { localStorage.setItem(key, open ? "coc7" : "dnd55"); } catch { /* Private browsing. */ }
	}
	if (!open) return true;
	const target = new URL("/?system=coc7", location.href);
	target.port = String(info.port);
	location.replace(target.href);
	return false;
}
