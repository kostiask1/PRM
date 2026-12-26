import type { MonsterData } from "../../../entities/bestiary/index.js";
import { creatureStats, type Stats } from "../../../entities/bestiary/cocStats.ts";
import { lang } from "../../../shared/lib/index.js";
import { Button } from "../../../shared/ui/index.js";

export default function CocFields({draft,update}:{draft:MonsterData;update:(next:MonsterData)=>void}) {
	const m = creatureStats(draft.coc7);
	if (!m) return null;
	const uk = lang.getLanguage()==="uk";
	function apply(next:Stats) {
		update({...draft,coc7:next,hp:{...typeof draft.hp==="object"?draft.hp:{},average:next.hp},
			hit_points:next.hp, dex:next.stats.DEX,str:next.stats.STR,con:next.stats.CON,int:next.stats.INT});
	}
	const fields = {hp:"HP",armor:uk?"Броня":"Armor",mov:lang.t("Speed"),swim:uk?"Плавання":"Swim",
		atk:uk?"Атак за раунд":"Attacks / round",db:"DB",build:"Build",mp:"MP",san:uk?"Втрата SAN":"SAN loss"};
	function input(label:string,value:string|number,change:(v:string)=>void) {
		return <label className="MonsterFieldEditModal__field" key={label}>{label}
			<input className="Input" type={typeof value==="number"?"number":"text"} value={value}
				onFocus={e=>e.target.select()} onChange={e=>change(e.target.value)}/>
		</label>;
	}
	return <div className="MonsterFieldEditModal__stat_block CocFields">
		{input(lang.t("Name"),String(draft.name??""),name=>update({...draft,name}))}
		<div className="CocFields__grid">{Object.entries(fields).map(([k,label])=>{
			const key = k as keyof typeof fields;
			return input(label,m[key],v=>apply({...m,[key]:typeof m[key]==="number" ? Number(v) : v}));
		})}</div>
		<div className="CocFields__grid">{Object.entries(m.stats).map(([key,value])=>
			input(key,value,v=>apply({...m,stats:{...m.stats,[key]:Number(v)}})))}</div>
		{m.skills && Object.keys(m.skills).length>0 && <div className="CocFields__grid">
			{Object.entries(m.skills).map(([key,value])=>input(lang.t(key),value,v=>apply({...m,skills:{...m.skills,[key]:Number(v)}})))}
		</div>}
		<strong>{lang.t("Actions")}</strong>
		{m.actions.map((action,i)=>{
			const patch = (values:Partial<typeof action>)=>apply({...m,actions:m.actions.map((a,j)=>j===i?{...a,...values}:a)});
			return <div key={i} className="CocFields__action">
				{input(lang.t("Name"),action.name,name=>patch({name}))}
				{input(uk?"Навичка %":"Skill %",action.skill,v=>patch({skill:Number(v)}))}
				{input(action.addDb===false ? (uk?"Шкода (без DB)":"Damage (no DB)") : (uk?"Шкода до DB":"Damage before DB"),action.damage??"",damage=>patch({damage}))}
				<Button variant="ghost" icon="trash" aria-label={lang.t("Delete")} onClick={()=>apply({...m,actions:m.actions.filter((_,j)=>j!==i)})}/>
			</div>;
		})}
		<Button variant="ghost" icon="plus" onClick={()=>apply({...m,actions:[...m.actions,{name:"",skill:50}]})}>{lang.t("Add action")}</Button>
		{(["power","uk"] as const).map(key=><label key={key} className="MonsterFieldEditModal__field">
			{lang.t("Traits")} · {key==="uk"?"Українська":"English"}
			<textarea className="Input" rows={3} value={m[key]??""} onChange={e=>apply({...m,[key]:e.target.value})}/>
		</label>)}
	</div>;
}
