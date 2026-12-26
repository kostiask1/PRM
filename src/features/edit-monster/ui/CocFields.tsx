import type { MonsterData } from "../../../entities/bestiary/index.js";
import { creatureStats, type Stats } from "../../../entities/bestiary/cocStats.ts";
import { lang } from "../../../shared/lib/index.js";
import { Button } from "../../../shared/ui/index.js";
import { ImageDropzone } from "../../images/index.js";

export function initCocDraft(draft:MonsterData):MonsterData {
	if (creatureStats(draft.coc7)) return draft;
	const stats = {STR:Number(draft.str ?? 50),CON:Number(draft.con ?? 50),SIZ:50,
		DEX:Number(draft.dex ?? 50),INT:Number(draft.int ?? 50),POW:50};
	const hp = Number((draft.hp as {average?:number})?.average ?? draft.hit_points ?? 10);
	const coc7:Stats = {stats,hp,armor:0,build:0,db:"0",mov:8,swim:0,mp:10,san:"0/1D6",atk:1,
		power:"",uk:"",url:"",portrait:String(draft.imageUrl || ""),skills:{},
		actions:[{name:"Fighting",skill:50,damage:"1D3"},{name:"Dodge",skill:25,addDb:false}]};
	return {...draft,type:draft.type || "Creature",coc7,hp:{average:hp},hit_points:hp,
		str:stats.STR,con:stats.CON,int:stats.INT,dex:stats.DEX};
}

export default function CocFields({draft,update}:{draft:MonsterData;update:(next:MonsterData)=>void}) {
	const m = creatureStats(draft.coc7);
	if (!m) return null;
	const uk = lang.getLanguage()==="uk";
	function apply(next:Stats) {
		update({...draft,coc7:next,hp:{...typeof draft.hp==="object"?draft.hp:{},average:next.hp},
			hit_points:next.hp, dex:next.stats.DEX,str:next.stats.STR,con:next.stats.CON,int:next.stats.INT});
	}
	function input(label:string,value:string|number,change:(v:string)=>void,numeric=typeof value==="number") {
		return <label className="MonsterFieldEditModal__field" key={label}>{label}
			<input className="Input" type={numeric?"number":"text"} value={value}
				onFocus={e=>e.target.select()} onChange={e=>change(e.target.value)}/>
		</label>;
	}
	const image=String(draft.imageUrl || "");
	const changeImage=(url:string)=>update({...draft,imageUrl:url,coc7:{...m,portrait:url}});
	const skills=Object.entries(m.skills??{});
	const fields={hp:"HP",armor:uk?"Броня":"Armor",mov:"MOV",swim:uk?"Плавання":"Swim",
		atk:uk?"Атак за раунд":"Attacks / round",db:"DB",build:"Build",mp:"MP",san:uk?"Втрата SAN":"SAN loss"};
	return <div className="CocFields">
		<section className="CocFields__identity">
			<div>
				{input(lang.t("Name"),String(draft.name??""),name=>update({...draft,name}))}
				{input(uk?"Тип":"Type",typeof draft.type==="string"?draft.type:"",type=>update({...draft,type}))}
			</div>
			{image && <div className="CocFields__portrait">
				<img src={image} alt={String(draft.name??"")}/>
				<Button variant="ghost" onClick={()=>changeImage("")}>{uk?"Прибрати":"Remove"}</Button>
			</div>}
			<div><strong>{uk?"Зображення / токен":"Image / token"}</strong>
				<ImageDropzone defaultImageName={String(draft.name??"")} initialCategory="tokens"
					onUploadSuccess={img=>changeImage(img.url)}/>
			</div>
		</section>
		<section>
			<strong>{uk?"Характеристики":"Characteristics"}</strong>
			<div className="CocFields__grid">{Array.from(new Set(["STR","CON","SIZ","DEX","INT","POW","APP","EDU",...Object.keys(m.stats)])).map(key=>{
				const v=m.stats[key];
				return <div key={key}>{input(key,v??"",value=>{
					const stats={...m.stats};
					if(value==="") delete stats[key]; else stats[key]=Number(value);
					apply({...m,stats});
				},true)}
				<small className="muted">{v!=null?Math.floor(v/2)+" / "+Math.floor(v/5):"—"}</small></div>;
			})}</div>
		</section>
		<section>
			<strong>{uk?"Бій і пересування":"Combat & movement"}</strong>
			<div className="CocFields__grid">{Object.entries(fields).map(([k,label])=>{
				const key=k as keyof typeof fields;
				return input(label,m[key],v=>apply({...m,[key]:key==="atk" && /^\d+$/.test(v)?Number(v):
					key==="atk" || typeof m[key]==="string"?v:Number(v)}),key!=="atk" && typeof m[key]==="number");
			})}</div>
		</section>
		<section>
			<strong>{lang.t("Actions")}</strong>
			{m.actions.map((action,i)=>{
				const patch=(values:Partial<typeof action>)=>apply({...m,actions:m.actions.map((a,j)=>j===i?{...a,...values}:a)});
				return <div key={i} className="CocFields__action">
					{input(lang.t("Name"),action.name,name=>patch({name}))}
					{input(uk?"Навичка %":"Skill %",action.skill,v=>patch({skill:Number(v)}))}
					{input(uk?"Шкода":"Damage",action.damage??"",damage=>patch({damage}))}
					<label><input type="checkbox" checked={action.addDb!==false} onChange={e=>patch({addDb:e.target.checked})}/> + DB</label>
					<Button variant="ghost" icon="trash" aria-label={lang.t("Delete")} onClick={()=>apply({...m,actions:m.actions.filter((_,j)=>j!==i)})}/>
				</div>;
			})}
			<Button variant="ghost" icon="plus" onClick={()=>apply({...m,actions:[...m.actions,{name:"",skill:50}]})}>{lang.t("Add action")}</Button>
		</section>
		<section>
			<strong>{lang.t("Skills")}</strong>
			{skills.map(([name,value],i)=><div className="CocFields__skill" key={i}>
				{input(lang.t("Name"),name,v=>{
					if(!skills.some(([k],j)=>j!==i && k===v)) apply({...m,skills:Object.fromEntries(skills.map((pair,j)=>j===i?[v,value]:pair))});
				})}
				{input(uk?"Навичка %":"Skill %",value,v=>apply({...m,skills:{...m.skills,[name]:Number(v)}}))}
				<Button variant="ghost" icon="trash" aria-label={lang.t("Delete")} onClick={()=>apply({...m,skills:Object.fromEntries(skills.filter((_,j)=>j!==i))})}/>
			</div>)}
			<Button variant="ghost" icon="plus" disabled={skills.some(([k])=>!k)} onClick={()=>apply({...m,skills:{...m.skills,"":50}})}>{uk?"Додати навичку":"Add skill"}</Button>
		</section>
		<section className="CocFields__traits">{(["power","uk"] as const).map(key=><label key={key} className="MonsterFieldEditModal__field">
			{lang.t("Traits")} · {key==="uk"?"Українська":"English"}
			<textarea className="Input" rows={3} value={m[key]??""} onChange={e=>apply({...m,[key]:e.target.value})}/>
		</label>)}</section>
	</div>;
}
