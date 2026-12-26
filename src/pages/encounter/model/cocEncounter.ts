import type { EncounterViewParticipant as Participant } from "./contracts.ts";

function stats(p:Participant) {
	return p.coc7 as {stats?:{DEX?:number}; armor?:number} | undefined;
}

export function dexterity(p:Participant) {
	const dex = stats(p)?.stats?.DEX ?? p.dex ?? p.dexterity;
	return dex == null || dex === "" || !Number.isFinite(Number(dex)) ? null : Number(dex);
}

// Keep the editable base DEX intact across saves and repeated sorts.
export function turnDex(p:Participant) {
	const base = dexterity(p) ?? p.initiative;
	if (base == null) return null;
	return Number(base) + (p.participantType==="character" && p.cocFirearmReady ? 50 : 0);
}

export function dexOrder<T extends {monsters?:Participant[]}>(state:T):T {
	if (!state.monsters) return state;
	const monsters = state.monsters.map(p=>{
		const initiative = dexterity(p) ?? p.initiative;
		return initiative === p.initiative ? p : {...p,initiative};
	});
	monsters.sort((a,b)=>(turnDex(b) ?? -1)-(turnDex(a) ?? -1));
	return {...state,monsters};
}

export function armor(p:Participant, override?:number) {
	return Math.max(0, Number(override ?? stats(p)?.armor ?? p.armor ?? 0) || 0);
}

export function afterArmor(input:string, protection:number) {
	const damage = input.trim().match(/^-\s*(\d+)$/);
	return damage ? "-"+Math.max(0, Number(damage[1])-protection) : input;
}
