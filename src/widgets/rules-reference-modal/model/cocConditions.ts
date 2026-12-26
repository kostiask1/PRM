export const colors = ["#ed9844","#a98af5","#65aafa","#ef6678","#23baa1","#cb98ac"];
export const icons = ["⚔️","⛓️","⬇️","🗡️","🛡️","🔥","🩸","☠️","👁️","🌀","⚡","❄️"];
export type Condition = {
	name:string; title?:string; icon:string; color:string; en:string; uk:string; custom?:boolean;
};
const defaults:Condition[] = [
	{name:"Outnumbered",title:"Чисельна перевага ворога",icon:icons[0],color:colors[0],
		en:"After the creature dodges or fights back, subsequent melee attacks against it gain one bonus die until the end of the round. This does not affect firearms.\n\nA creature with multiple attacks may respond once per attack before this applies. Clear the marker at the start of the next round.",
		uk:"Після ухилення або зустрічного удару наступні атаки ближнього бою проти істоти отримують один бонусний кубик до кінця раунду. На стрільбу це не впливає.\n\nІстота з кількома атаками може спочатку відповісти стільки разів, скільки має атак. Зніми мітку на початку наступного раунду."},
	{name:"Restrained",title:"Знерухомлено",icon:icons[1],color:colors[1],
		en:"A successful holding maneuver limits the creature’s movement. Apply one penalty die to its actions until it breaks free or the hold ends.",
		uk:"Успішний маневр утримання обмежує рух істоти. Додай один штрафний кубик до її дій, доки вона не вирветься або її не відпустять."},
	{name:"Prone",title:"На землі",icon:icons[2],color:colors[2],
		en:"The creature has fallen or been knocked down. Take its position and the attacker’s reach into account when resolving the next action. Remove the marker when it gets up.",
		uk:"Істота впала або її збили з ніг. Врахуй її положення й досяжність нападника під час наступної дії. Зніми мітку, коли істота підведеться."},
	{name:"Disarmed",title:"Роззброєно",icon:icons[3],color:colors[3],
		en:"The creature has lost its weapon and cannot use that weapon until it recovers it. Other available attacks remain possible. For example, a Deep One without a spear can still use Fighting.",
		uk:"Істота втратила зброю й не може нею атакувати, доки не поверне її. Інші доступні атаки залишаються. Наприклад, Deep One без списа все ще може застосувати Fighting."},
	{name:"Diving for Cover",title:"Стрибок в укриття",icon:icons[4],color:colors[4],
		en:"Roll Dodge against incoming fire. On success the shooter takes one penalty die. The creature forfeits its next action whether Dodge succeeds or fails.\n\nIf it already acted, carry the marker into the next round. Remove it after the skipped action.",
		uk:"Кинь Dodge проти обстрілу. За успіху стрілець отримує один штрафний кубик. Незалежно від результату істота пропускає наступну дію.\n\nЯкщо істота вже діяла, залиш мітку на наступний раунд. Зніми її після пропущеної дії."},
];
const key = "prm.coc7.conditions.v1";
function valid(c:Condition) {
	return c && typeof c.name==="string" && typeof c.en==="string" && icons.includes(c.icon) && colors.includes(c.color);
}
export function conditions() {
	try {
		const list = JSON.parse(localStorage.getItem(key) || "[]");
		if (Array.isArray(list)) return [...defaults,...list.filter(valid)];
	} catch { /* Built-in entries remain available without storage. */ }
	return defaults;
}
export function saveCondition(name:string,description:string,icon:string,color:string) {
	const list = conditions();
	const normalized = name.trim().toLowerCase();
	if (!normalized || /[|\n]/.test(name) || normalized.startsWith("disease:") ||
		list.some(c=>[c.name,c.title].some(n=>n?.toLowerCase()===normalized))) return null;
	const entry:Condition = {name:name.trim(),en:description,uk:description,icon,color,custom:true};
	localStorage.setItem(key,JSON.stringify([...list.filter(c=>c.custom),entry]));
	return entry;
}

// Keep the name first for existing encounter deduplication. Custom markers travel with the encounter.
export function conditionEntry(c:Condition) {
	return c.custom ? c.name+"|coc:"+JSON.stringify(c) : c.name;
}
export function readCondition(entry:string):Condition {
	const [name] = entry.split("|");
	if (entry.startsWith(name+"|coc:")) {
		try {
			const parsed = JSON.parse(entry.slice(name.length+5));
			if (valid(parsed) && parsed.name===name) return parsed;
		} catch { /* Show a plain label for malformed imports. */ }
	}
	return defaults.find(c=>c.name===name) ?? {name,icon:"◆",color:colors[2],en:"",uk:""};
}
