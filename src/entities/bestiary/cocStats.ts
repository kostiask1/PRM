export type Stats = {
	stats: Record<string,number>; hp:number; armor:number; build:number; db:string;
	mov:number; swim:number; mp:number; san:string; atk:number|string; power:string; uk:string;
	url:string; portrait:string; skills?:Record<string,number>; actions:{name:string;skill:number;damage?:string;addDb?:boolean}[];
};

export function creatureStats(data:unknown):Stats|null {
	const m = data as Stats;
	if (!m?.stats || !Array.isArray(m.actions)) return null;
	// Installed catalogs and saved encounter panels may predate the expanded trait.
	if (m.power === "Amphibious · 40% → 1D4 spells" && m.uk === "Дихає під водою й на суші · 40% → 1D4 заклять") {
		return {...m,
			uk:"Дихання під водою — вільно дихає у воді й на суші. З імовірністю 40% знає 1D4 заклять.",
			power:"Breathe underwater — breathes freely both underwater and on land. 40% chance of knowing 1D4 spells.",
		};
	}
	return m;
}
