import WeaponTable, { combatRules } from "./WeaponTable.tsx";
import CocRollTable from "./CocRollTable.tsx";
import { referenceTable } from "../model/referenceTable.ts";
import { conditions } from "../model/cocConditions.ts";
import { ConditionForm } from "./CocConditions.tsx";
import CocFlowcharts from "./CocFlowcharts";
import { useEffect, useRef, useState } from "react";
import { RollDice } from "../../../features/dice/index.js";
import { lang } from "../../../shared/lib/index.js";
import { Button, useRevealSelectedTab } from "../../../shared/ui/index.js";
import type { RulesReferenceModalContentInternalProps } from "./RulesReferenceModalContent.tsx";
import { useRulesReferenceModalRuntime } from "./RulesReferenceModalRuntime.tsx";
import "./CocReference.css";

const tabs = ["Quick Rules","Flowcharts","Rolls","Combat","Conditions","Wounds","Sanity","Skills","Magic","Bestiary"];
const ids = ["quick","flowcharts","rolls","combat","conditions","wounds","sanity","skills","magic","bestiary"];
const quickLinks:Record<string,[string,string]> = {
	Rolls:["rolls","Difficulty & SL"], "Round order":["combat","Initiative"],
	"Attack & Defense":["combat","Melee · Fight Back"], Firearms:["combat","Firearms · Range"],
	Maneuvers:["combat","Fighting Maneuvers"], Damage:["combat","Extreme damage"],
	Wounds:["wounds","Major Wound · MW"], Healing:["wounds","First Aid"], Sanity:["sanity","SAN Roll · Глузд"],
};
const chapters: Record<string,string> = {
	quick:"", rolls:"rules/game-system.html", combat:"rules/combat.html",
	wounds:"rules/hit-points-wounds-and-healing.html", sanity:"rules/sanity.html",
	skills:"investigators/step-three-occupation-and-skills.html", magic:"rules/magic.html",
};
const aliases: Record<string,string> = {weapons:"combat",conditions:"quick", spells:"magic", variantrules:"rolls", diseases:"wounds", senses:"skills"};
const resolve = (id:string) => aliases[id] || (ids.includes(id) ? id : "quick");
const groups = ["Very common","Often useful","Scenario-dependent"];
const prefix = "RulesReferenceModalContent__";
type Rule = {profiles?:Rule[];icon?:string; color?:string; tab:string; name:string; title?:string; short:string; en:string; uk:string; group?:string};
type Skill = {title?:string; name:string; base:string; group:string; entries:string[]; uk:string};
type Prefs = {pins:string[]; notes:Record<string,string>; order:string[]};
const key = "prm.coc7.references.v1";
const identity = (row:Rule) => row.tab + "/" + row.name;
function readPrefs():Prefs {
	try {
		const saved = JSON.parse(localStorage.getItem(key) || "null");
		if (Array.isArray(saved?.pins) && Array.isArray(saved.order) && saved.notes) return saved;
	} catch { /* Local preferences are optional. */ }
	return {pins:[],notes:{},order:[]};
}

function DiceText({text}:{text:string}) {
	return <>{text.split(/(\b\d*D\d+\b)/gi).map((part,i) => i%2
		? <RollDice key={i} formula={(/^d/i.test(part) ? "1" : "") + part.toLowerCase()}>{part}</RollDice>
		: part)}</>;
}

function SkillCheck({base,uk}:{base:number;uk:boolean}) {
	const [value,setValue] = useState(Number.isFinite(base) ? String(base) : "");
	const n=Number(value);
	return <div className="CoCRef__row">
		<label>{uk?"Навичка":"Skill"} <input className="Input" type="number" min={0} max={999} value={value} onChange={e=>setValue(e.target.value)}/></label>
		{value && Number.isInteger(n) && n>=0 && n<=999 && <span>{uk?"Складний":"Hard"} {Math.floor(n/2)} · {uk?"Екстремальний":"Extreme"} {Math.floor(n/5)}</span>}
		<RollDice formula="1d100" context={{kind:"cocCheck",skill:value ? n : 50,modifier:0}}>D100</RollDice>
	</div>;
}

function QuickNote({value,save}:{value:string;save:(text:string)=>void}) {
	const [editing,setEditing] = useState(false);
	const [draft,setDraft] = useState(value);
	return editing ? <>
		<textarea aria-label="Keeper Notes" className="Input" value={draft} onChange={e=>setDraft(e.target.value)} />
		<div className="CoCRef__row">
			<Button onClick={()=>{save(draft.trim());setEditing(false);}}>{lang.t("Save")}</Button>
			<Button variant="ghost" onClick={()=>setEditing(false)}>{lang.t("Cancel")}</Button>
		</div>
	</> : <>
		{value && <div className="CoCRef__note"><DiceText text={value}/></div>}
		<button className="CoCRef__link" onClick={()=>{setDraft(value);setEditing(true);}}>{value ? "✎" : "+"} Keeper Notes</button>
	</>;
}

export default function CocReference({initialTab="conditions",initialName="",BestiaryBrowser}:RulesReferenceModalContentInternalProps) {
	const {navigationRequest, setModalOpen} = useRulesReferenceModalRuntime();
	const uk = lang.getLanguage() === "uk";
	const label = (r:Rule) => r.icon ? r.icon+" "+(uk && r.title ? r.title : r.name) : uk && r.title ? r.title : r.tab==="quick" ? r.name :
		r.name.replace("Difficulty & SL","Difficulty and levels of success").replace("Unconscious · Dying","Unconsciousness and dying")
			.replace("SAN Roll · Глузд","Sanity roll").replace(" · MW","").replace(" · Quick start","");
	const [catalog,setRows] = useState<Rule[]>([]);
	const [markers,setMarkers] = useState(conditions);
	const rows:Rule[] = [...catalog,...markers.map(c=>({...c,tab:"conditions",short:""}))];
	const [folded,fold] = useState<string[]>([]);
	const [error,setError] = useState(false);
	const [prefs,setPrefs] = useState(readPrefs);
	const [localOnly,warn] = useState(false);
	const [query,search] = useState("");
	const [group,filter] = useState("");
	const [history,setHistory] = useState([{tab:resolve(initialTab),name:initialName}]);
	const [pos,seek] = useState(0);
	const {tab,name} = history[pos];
	const tabsRef = useRevealSelectedTab(tab);
	const handled = useRef(navigationRequest?.requestId);
	const navigate = (id:string,item="") => {
		if (id !== tab) filter("");
		if (tab===id && name===item) return;
		setHistory([...history.slice(0,pos+1),{tab:id,name:item}]);
		seek(pos+1);
	};
	useEffect(()=>{
		setModalOpen(true);
		return ()=>setModalOpen(false);
	},[setModalOpen]);
	useEffect(()=>{
		if (!navigationRequest || handled.current===navigationRequest.requestId) return;
		handled.current=navigationRequest.requestId;
		search(""); filter("");
		setHistory([{tab:resolve(navigationRequest.tabId),name:navigationRequest.name}]); seek(0);
	},[navigationRequest]);
	useEffect(()=>{
		const ctrl = new AbortController();
		fetch("/api/coc7/reference",{signal:ctrl.signal,cache:"no-store"})
			.then(res=>{if(!res.ok) throw Error(); return res.json();})
			.then(({rules,skills}:{rules:Rule[];skills:{skill:Skill[]}})=>{
				setRows([...combatRules(rules),...skills.skill.map(s=>({
					tab:"skills",name:s.name,title:s.title,short:"Base " + s.base + (/^\d+$/.test(s.base)?"%":""),
					group:s.group,en:s.entries[0],uk:s.uk,
				}))]);
			}).catch(()=>{if(!ctrl.signal.aborted) setError(true);});
		return ()=>ctrl.abort();
	},[]);
	function update(next:Prefs) {
		setPrefs(next);
		try {localStorage.setItem(key,JSON.stringify(next));} catch {warn(true);}
	}
	const pinned = (r:Rule)=>prefs.pins.includes(identity(r));
	const q = query.trim().toLowerCase();
	const matches = rows.filter(r=>[r.name,r.title,r.short,r.group,r.en,r.uk,prefs.notes[identity(r)]].join(" ").toLowerCase().includes(q));
	const ordered = rows.filter(r=>r.tab===tab).sort((a,b)=>{
		const rank = (r:Rule)=>{const i=prefs.order.indexOf(identity(r));return i<0?rows.length:i;};
		return Number(pinned(b))-Number(pinned(a)) || rank(a)-rank(b);
	});
	const visible = ordered.filter(r=>matches.includes(r) && (!group || (group==="★" ? pinned(r) : r.group===group)));
	const selected = visible.find(r=>r.name===name) || visible[0];
	function move(r:Rule,dir:number) {
		const a=ordered.indexOf(r), b=a+dir;
		if(!ordered[b] || pinned(ordered[b])!==pinned(r)) return;
		const order=ordered.map(identity);
		[order[a],order[b]]=[order[b],order[a]];
		update({...prefs,order});
	}
	function star(r:Rule) {
		const id=identity(r);
		return <button className="CoCRef__tool" aria-label={lang.t("Favorites")+" · "+r.name} aria-pressed={pinned(r)}
			onClick={()=>update({...prefs,pins:pinned(r)?prefs.pins.filter(p=>p!==id):[...prefs.pins,id]})}>{pinned(r)?"★":"☆"}</button>;
	}
	function content(r:Rule) {
		const id=identity(r), i=ordered.indexOf(r);
		if (r.profiles) return <WeaponTable profiles={r.profiles}/>;
		const table = tab==="sanity" && referenceTable(r.name,uk?r.uk:r.en,uk);
		if (table) return <CocRollTable key={id} table={table}/>;
		const collapsed = tab==="quick" && folded.includes(id) && !q;
		const details = quickLinks[r.name];
		const source = r.name.startsWith("Investigator") ? "investigators/step-one-investigator-characteristics.html"
			: r.name.startsWith("Occupation") ? chapters.skills : r.name==="Development" ? "rules/rewards-of-success.html" : chapters[tab];
		return <article key={id} className="CoCRef__article">
			<div className="CoCRef__row"><h3>{tab==="quick" && !q ? <button className="CoCRef__fold" aria-expanded={!collapsed}
				onClick={()=>fold(collapsed?folded.filter(x=>x!==id):[...folded,id])}>{collapsed?"▸":"▾"} {r.name}</button> : label(r)}</h3>{star(r)}
				{tab==="quick" && !q && [-1,1].map(d=><button key={d} className="CoCRef__tool" aria-label={d<0?"Move up":"Move down"}
					disabled={!ordered[i+d]||pinned(ordered[i+d])!==pinned(r)} onClick={()=>move(r,d)}>{d<0?"↑":"↓"}</button>)}
			</div>
			{tab==="quick" && <div className="CoCRef__summary"><DiceText text={r.short}/></div>}
			{r.group && <div>{uk?"Базове значення":"Base rating"} {r.short.slice(5).replace("½ DEX",uk?"половина спритності":"half Dexterity").replace("EDU",uk?"освіта":"Education")}</div>}
			{!collapsed && <>
			{(uk?r.uk:r.en).split("\n\n").map((paragraph,i)=><p key={i}><DiceText text={paragraph}/></p>)}
			{r.group && <SkillCheck uk={uk} key={r.name} base={parseInt(r.short.slice(5),10)} />}
			{r.name.startsWith("SAN Roll") && <RollDice formula="1d100">{uk?"Перевірити Глузд":"Roll Sanity"}</RollDice>}
			{r.group && <div className="muted">{r.group}</div>}
			{tab==="quick" && details && <button className="CoCRef__link" onClick={()=>{search("");navigate(...details);}}>{uk?"Детальніше":"Details"} →</button>}
			{source && !/Keeper Notes|House Rules/.test(r.short) && <a href={"https://cthulhuwiki.chaosium.com/"+source} target="_blank" rel="noreferrer">Chaosium Wiki ↗</a>}
			{r.name==="Initiative" && <a href="https://trpgline.com/rules/coc7/combat" target="_blank" rel="noreferrer">TRPGLine ↗</a>}
			<QuickNote value={prefs.notes[id]||""} save={value=>update({...prefs,notes:{...prefs.notes,[id]:value}})}/>
		</>}
		</article>;
	}
	const empty = <p className="muted">{error?lang.t("Error"):!rows.length?lang.t("Loading..."):lang.t("No results")}</p>;
	return <div className="RulesReferenceModalContent RulesReferenceModalContent__withTabs CoCRef">
		<div ref={tabsRef} className={prefix+"tabs"} role="tablist" aria-label="CoC 7e">
			{ids.map((id,i)=><button key={id} role="tab" aria-selected={tab===id}
				className={prefix+"tab"+(tab===id?" "+prefix+"tab__active":"")+(q&&matches.some(r=>r.tab===id)?" "+prefix+"tab__hasMatches":"")}
				onClick={()=>navigate(id)}>{id==="flowcharts" ? (uk?"Схеми":"Flowcharts") : lang.t(tabs[i])}</button>)}
		</div>
		<div className={prefix+"search"}>
			{([-1,1] as const).map(d=><Button key={d} variant="ghost" icon={d<0?"back":"forward"} aria-label={lang.t(d<0?"Back":"Forward")} disabled={!history[pos+d]} onClick={()=>{search("");filter("");seek(pos+d);}}/>)}
			{tab==="flowcharts" ? <>
				<button className="CoCRef__item" style={{width:"auto",margin:0}} aria-pressed={name!=="damage"} onClick={()=>navigate(tab,"combat")}>{uk?"Бій":"Combat Flow"}</button>
				<button className="CoCRef__item" style={{width:"auto",margin:0}} aria-pressed={name==="damage"} onClick={()=>navigate(tab,"damage")}>{uk?"Шкода й лікування":"Damage & Healing"}</button>
			</> : <input type="search" className="Input" aria-label={lang.t("Search")} placeholder={lang.t("Search")} value={query} onChange={e=>search(e.target.value)}/>}
			{tab==="skills" && <select className="Input" aria-label={lang.t("Category")} value={group} onChange={e=>filter(e.target.value)}>
				<option value="">{lang.t("All")}</option>{[...groups,"★"].map(g=><option key={g}>{g}</option>)}</select>}
		</div>
		{localOnly && <p role="alert">{uk?"Зміни лише до закриття":"Changes are temporary"}</p>}
		<div className={prefix+"panel"} role="tabpanel" data-reference-tab={tab}>
			{tab==="flowcharts" ? <CocFlowcharts key={name} uk={uk} healing={name==="damage"}/>
			:tab==="bestiary" ? <div className={prefix+"bestiaryBrowser"}><BestiaryBrowser hideSearchInput initialSearch={query} initialDetailedSearch initialSelectedName={name}/></div>
			:tab==="quick" ? <div className="CoCRef__quick">{visible.length?visible.map(content):empty}</div>
			:<div className={prefix+"main"}>
				<div className={prefix+"sidebar"}><div className={prefix+"list"}>
					{tab==="conditions" && <ConditionForm saved={c=>{setMarkers(conditions());search("");navigate("conditions",c.name);}}/>}
					{visible.length?visible.map(r=><button key={r.name} className="CoCRef__item" style={r.color?{borderLeft:"4px solid "+r.color}:undefined} aria-pressed={r===selected} onClick={()=>navigate(tab,r.name)}>
						{pinned(r)?"★ ":""}{label(r)}</button>):empty}
				</div></div>
				<div className={prefix+"content"} key={selected?.name}>{selected && content(selected)}</div>
			</div>}
		</div>
	</div>;
}
