const key = "prm.lastGameSystem";

export function isCthulhuHome({ pathname, search }: { pathname: string; search: string }) {
	if (pathname !== "/") return false;
	const params = new URLSearchParams(search);
	if (params.has("drive")) return false;
	const requested = params.get("system");
	try {
		if (requested === "coc7" || requested === "dnd55") localStorage.setItem(key, requested);
		return (requested ?? localStorage.getItem(key)) === "coc7";
	} catch {
		return requested === "coc7";
	}
}
