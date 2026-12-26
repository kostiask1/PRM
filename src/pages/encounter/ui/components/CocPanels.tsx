import WeaponTable, { combatRules } from "../../../../widgets/rules-reference-modal/ui/WeaponTable.tsx";
import CocRollTable from "../../../../widgets/rules-reference-modal/ui/CocRollTable.tsx";
import { referenceTable } from "../../../../widgets/rules-reference-modal/model/referenceTable.ts";
import { conditions } from "../../../../widgets/rules-reference-modal/model/cocConditions.ts";
import { useEffect, useState } from "react";
import { lang } from "../../../../shared/lib/index.js";
import CocFlowcharts from "../../../../widgets/rules-reference-modal/ui/CocFlowcharts.tsx";

const sections:Record<string,string> = {
	quick:"Quick Rules", flowcharts:"Flowcharts", rolls:"Rolls", combat:"Combat", conditions:"Conditions",
	wounds:"Wounds", sanity:"Sanity", skills:"Skills", magic:"Magic",
};
type Row = {profiles?:Row[];tab:string;name:string;title?:string;short?:string;en:string;uk:string};
type Skill = Row & {entries:string[];base:string};
type Item = {kind:string;name:string;data:Record<string,unknown>};

export async function cocPanels(signal:AbortSignal):Promise<Item[]> {
	const response = await fetch("/api/coc7/reference",{signal});
	if (!response.ok) throw Error("CoC reference unavailable");
	const {rules,skills}:{rules:Row[];skills:{skill:Skill[]}} = await response.json();
	const uk = lang.getLanguage()==="uk";
	const rows:Row[] = [...combatRules(rules),...conditions().map(c=>({...c,tab:"conditions"})),...skills.skill.map(s=>({...s,tab:"skills",en:s.entries[0],short:(uk?"База ":"Base ")+s.base}))];
	for(const [name,title] of [["Combat Flow","Бій"],["Damage & Healing","Шкода й лікування"]]) {
		rows.push({tab:"flowcharts",name,title,uk:"",en:""});
	}
	return rows.map(r=>({
		// Reuse the board's existing reference tile storage.
		kind:"variantrules", name:(uk && r.title) || r.name,
		data:{cocTab:r.tab, ...(r.profiles?{profiles:r.profiles}:{}), name:r.name, source:sections[r.tab],
			entries:r.profiles?[]:[r.tab==="quick" || r.tab==="skills" ? r.short : "",uk?r.uk:r.en].filter(Boolean)},
	}));
}

export function CocPicker({add}:{add:(kind:string,name:string,data:Record<string,unknown>)=>void}) {
	const [tab,select] = useState("");
	const [items,set] = useState<Item[]>();
	const [error,fail] = useState(false);
	useEffect(()=>{
		const controller = new AbortController();
		cocPanels(controller.signal).then(set).catch(()=>{if(!controller.signal.aborted) fail(true);});
		return ()=>controller.abort();
	},[]);
	return <>
		<div className="EncounterBoard__line">
			{Object.entries(sections).map(([key,label])=><button key={key} aria-pressed={tab===key}
				className={tab===key?"EncounterBoard__active":""}
				onClick={()=>select(tab===key?"":key)}>{lang.t(label)}</button>)}
		</div>
		{tab && <div className="EncounterBoard__form" style={{maxHeight:"32vh",overflowY:"auto"}}>
			{!items && lang.t(error?"Error":"Loading...")}
			{items?.filter(x=>x.data.cocTab===tab).map(x=><button key={x.name} onClick={()=>add(x.kind,x.name,x.data)}>{x.name}</button>)}
		</div>}
	</>;
}

export function CocTile({name,data}:{name:string;data:Record<string,unknown>}) {
	if (data.cocTab==="combat" && Array.isArray(data.profiles)) return <WeaponTable profiles={data.profiles}/>;
	if (data.cocTab==="sanity" && Array.isArray(data.entries)) {
		const text = data.entries.join("\n\n");
		const table = referenceTable(String(data.name),text,/[а-яіїє]/i.test(text));
		if (table) return <CocRollTable table={table}/>;
	}
	return <div className="EncounterBoard__note">
		<b className="EncounterBoard__ruleTitle">{name}</b>
		{data.cocTab==="flowcharts" ? <CocFlowcharts uk={lang.getLanguage()==="uk"} healing={data.name==="Damage & Healing"}/> :
			Array.isArray(data.entries) && data.entries.map((entry,i)=><p key={i} style={{whiteSpace:"pre-line"}}>{String(entry)}</p>)}
	</div>;
}
