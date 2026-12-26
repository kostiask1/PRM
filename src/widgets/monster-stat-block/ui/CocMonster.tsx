import { lang } from "../../../shared/lib/index.js";
import { RollDice } from "../../../features/dice/index.js";

type Stats = {
	stats: Record<string,number>; hp:number; armor:number; build:number; db:string;
	mov:number; swim:number; mp:number; san:string; atk:number; power:string; uk:string;
	url:string; portrait:string; actions:{name:string;skill:number;damage?:string}[];
};
const thresholds = (v:number) => Math.floor(v/2)+"/"+Math.floor(v/5);
function MonsterCheck({skill,percent=false}:{skill:number;percent?:boolean}) {
	return <RollDice formula="1d100" context={{kind:"cocCheck",skill,modifier:0}}>
		{skill}{percent?"%":""}
	</RollDice>;
}

export default function CocMonster({data}:{data:unknown}) {
	const m = data as Stats;
	if (!m?.stats || !Array.isArray(m.actions)) return null;
	const uk = lang.getLanguage()==="uk";
	// Older installed catalogs and saved board tiles use the short trait label.
	const power = m.power === "Amphibious · 40% → 1D4 spells" && m.uk === "Дихає під водою й на суші · 40% → 1D4 заклять"
		? (uk ? "Дихання під водою — вільно дихає у воді й на суші. З імовірністю 40% знає 1D4 заклять."
			: "Breathe underwater — breathes freely both underwater and on land. 40% chance of knowing 1D4 spells.")
		: (uk ? m.uk : m.power);
	const [success,fail] = m.san.split("/");
	return <div className="CocMonster">
		<strong>HP {m.hp} · Armor {m.armor} · Build {m.build} · DB +{m.db} · MP {m.mp}</strong>
		<div>MOV {m.mov} / {m.swim} {uk?"плавання":"swim"} <strong className="CocMonster__atk">{uk?"Атак за раунд":"Attacks / round"} · {m.atk}</strong></div>
		<div>SAN Loss {success}/<RollDice formula={fail.toLowerCase()}>{fail}</RollDice></div>
		<div className="CocMonster__grid">{Object.entries(m.stats).map(([k,v])=>
			<span key={k}>{k}<b><MonsterCheck skill={v}/></b><small>{thresholds(v)}</small></span>)}</div>
		<table><thead><tr><th>{lang.t("Action")}</th><th>Skill</th><th>H/E</th><th>DMG</th></tr></thead>
		<tbody>{m.actions.map(a=><tr key={a.name}><td>{a.name}</td>
			<td><MonsterCheck skill={a.skill} percent/></td><td>{thresholds(a.skill)}</td>
			<td>{a.damage?<RollDice formula={(a.damage+"+"+m.db).toLowerCase()}>{a.damage} + DB</RollDice>:"—"}</td></tr>)}</tbody></table>
		<div>{power}</div>
		<a href={m.url} target="_blank" rel="noreferrer">Chaosium Wiki ↗</a>
		<details><summary>{uk?"Портрет":"Portrait"}</summary><a href={m.portrait} target="_blank" rel="noreferrer"><img loading="lazy" src={m.portrait} alt="Deep One"/></a></details>
	</div>;
}
