import { useState } from "react";
import { lang } from "../../shared/lib/index.js";
import { Icon } from "../../shared/ui/index.js";
import { creatures } from "./creatures.ts";
import { rules } from "./rules.ts";

const groups: Record<string, string[]> = {
	"step-one-investigator-characteristics": ["Characteristics","Характеристики"],
	"step-two-secondary-attributes": ["Attributes","Показники"],
	"step-three-occupation-and-skills": ["Occupation","Професія"],
	"game-system": ["Rolls","Кидки"], combat: ["Combat","Бій"],
	"hit-points-wounds-and-healing": ["Wounds","Рани"], sanity: ["Sanity","Розум"],
	magic: ["Magic","Магія"], "rewards-of-success": ["Development","Розвиток"],
	"mythos-monsters": ["Mythos","Міфи"], "traditional-horrors": ["Horrors","Жахи"], beasts: ["Beasts","Звірі"],
};
const wiki = "https://cthulhuwiki.chaosium.com/";
const roll = "https://roll20.net/compendium/coc/";
export default function Reference({ bestiary }: { bestiary: boolean }) {
	const uk = lang.getLanguage() === "uk";
	const [query, search] = useState("");
	const [group, filter] = useState("");
	const [chosen, choose] = useState("");
	const [skill, setSkill] = useState("65");
	const items = bestiary ? creatures.map(({name,ua,p,tags,stats}) => ({
		id:name, title:uk ? ua : name, other:uk ? name : ua, p, body:tags, stats,
	})) : rules.map(([p,en,ua,a,b]) => ({
		id:en, title:uk ? ua : en, other:uk ? en : ua, p, body:uk ? b : a, stats:null,
	}));
	const list = items.filter(row => (!group || group === row.p) &&
		[row.title,row.other,row.body,...groups[row.p]].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
	const current = list.find(row => row.id === chosen) ?? list[0];
	const value = Math.min(100,Math.max(0, Math.floor(Number(skill))));
	return <>
		<div className="CoC__bar">
			<input className="Input" type="search" aria-label={lang.t("Search")} placeholder={lang.t("Search")} value={query} onChange={e => search(e.target.value)} />
			<select className="Input" value={group} aria-label={lang.t("Category")} onChange={e => filter(e.target.value)}>
				<option value="">{lang.t("All")}</option>
				{[...new Set(items.map(item => item.p))].map(p => <option key={p} value={p}>{groups[p][+uk]}</option>)}
			</select>
			<span>{list.length} / {items.length}</span>
		</div>
		{current ? <div className="CoC__split">
			<nav>{list.map(row => <button key={row.id} aria-current={row === current ? "page" : undefined} onClick={() => choose(row.id)}>
				{row.title}<small>{groups[row.p][+uk]} {row.stats?.HP && " · HP " + row.stats.HP}</small>
			</button>)}</nav>
			<article className="CoC__card">
				<small>{groups[current.p][+uk]} · CoC 7e</small>
				<h2>{current.title}</h2>
				{bestiary && <small>{current.other}</small>}
				<p>{current.body}</p>
				{current.stats && <div className="CoC__stats">{Object.entries(current.stats).map(([label,v]) =>
					<div key={label}><small>{label}</small><strong>{v}</strong></div>)}</div>}
				{current.p === "game-system" && <fieldset>
					<legend>{uk ? "Пороги навички" : "Skill thresholds"}</legend>
					<input className="Input" type="number" min="0" max="100" aria-label={lang.t("Skill")} value={skill} onChange={e => setSkill(e.target.value)} />
					<p>{uk ? "Звичайний" : "Regular"} ≤ {value} · {uk ? "Складний" : "Hard"} ≤ {Math.floor(value/2)} · {uk ? "Екстремальний" : "Extreme"} ≤ {Math.floor(value/5)}</p>
				</fieldset>}
				<footer><Icon name="book" size={16} />
					<a href={wiki + (bestiary ? "bestiary/" : current.p.startsWith("step-") ? "investigators/" : "rules/") + current.p + ".html"} target="_blank" rel="noreferrer">Chaosium Wiki ↗</a>
					<a href={roll + (bestiary ? "Index%3AMonsters" : "Index%3ARules")} target="_blank" rel="noreferrer">Roll20 ↗</a>
					<a href={roll + "BookIndex"} target="_blank" rel="noreferrer">Compendium ↗</a>
				</footer>
			</article>
		</div> : <p>{lang.t("No results")}</p>}
	</>;
}
