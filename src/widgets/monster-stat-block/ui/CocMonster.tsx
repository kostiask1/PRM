import { Icon } from "../../../shared/ui/index.js";
import { lang } from "../../../shared/lib/index.js";
import { RollDice } from "../../../features/dice/index.js";
import { creatureStats } from "../../../entities/bestiary/cocStats.ts";
import "./CocMonster.css";

function MonsterCheck({skill,percent=false}:{skill:number;percent?:boolean}) {
	return <RollDice formula="1d100" context={{kind:"cocCheck",skill,modifier:0}}>
		{skill}{percent?"%":""}
	</RollDice>;
}

export function CocStats({data}:{data:unknown}) {
	const m = creatureStats(data);
	if (!m || !Object.keys(m.stats).length) return null;
	const uk = lang.getLanguage()==="uk";
	const [success,fail] = m.san.split("/");
	const db = String(m.db);
	return <div className="MonsterStatBlock__stats__wrap CocStats">
		<div className="MonsterStatBlock__stats">
			<div className="MonsterStatBlock__statItem"><strong><Icon name="heart" size={16}/>HP:</strong> {m.hp || "—"}</div>
			<div className="MonsterStatBlock__statItem"><strong><Icon name="shield" size={16}/>{uk?"Броня":"Armor"}:</strong> {m.armor}</div>
			<div className="MonsterStatBlock__statItem"><strong><Icon name="boot" size={16}/>{lang.t("Speed")}:</strong> {m.mov}{m.swim>0 && " / "+m.swim+(uk?" у воді":" swim")}</div>
			<div className="MonsterStatBlock__statItem"><strong><Icon name="swords" size={16}/>{uk?"Атак за раунд":"Attacks / round"}:</strong> {m.atk}</div>
			<div className="MonsterStatBlock__statItem" title={uk?"Бонус шкоди":"Damage bonus"}><strong><Icon name="dice" size={16}/>DB:</strong> {/^\d/.test(db)&&db!=="0"?"+":""}{db}</div>
		</div>
		<div className="MonsterStatBlock__properties">
			<div className="MonsterStatBlock__propertyItem"><strong>{lang.t("Actions")}:</strong></div>
			{m.actions.map((a,i)=>{
				const bonus = a.addDb===false || !db || db==="0" ? "" : /^[+-]/.test(db)?db:"+"+db;
				return <div className="CocStats__action" key={i}>
					<strong>{a.name}</strong>
					<span><MonsterCheck skill={a.skill} percent/> <small>({Math.floor(a.skill/2)}/{Math.floor(a.skill/5)})</small></span>
					{a.damage && <RollDice formula={(a.damage+bonus).toLowerCase()}>{a.damage}{bonus?(bonus.startsWith("-")?" − "+db.slice(1):" + DB"):""}</RollDice>}
				</div>;
			})}
			{m.skills && Object.entries(m.skills).map(([name,value])=>
				<div key={name} className="CocStats__action"><strong>{lang.t(name)}</strong> <MonsterCheck skill={value} percent/></div>)}
			<div className="CocStats__extra"><span><strong>Build:</strong> {m.build}</span><span><strong>MP:</strong> {m.mp}</span>
				{m.san && <span><strong>{uk?"Втрата SAN":"SAN loss"}:</strong> {success}{fail && <>/<RollDice formula={fail.toLowerCase()}>{fail}</RollDice></>}</span>}
			</div>
		</div>
	</div>;
}

export function CocAbilities({data}:{data:unknown}) {
	const m = creatureStats(data);
	return m && Object.keys(m.stats).length > 0 && <div className="MonsterStatBlock__abilities CocAbilities" style={{gridTemplateColumns:"repeat("+Object.keys(m.stats).length+",minmax(0,1fr))"}}>
		{Object.entries(m.stats).map(([k,v])=><div key={k} className="MonsterStatBlock__ability_box">
			<span className="MonsterStatBlock__abilityLabel">{k}</span>
			<span className="MonsterStatBlock__abilityModifier"><MonsterCheck skill={v}/></span>
			<span className="MonsterStatBlock__abilityScore">{Math.floor(v/2)}/{Math.floor(v/5)}</span>
		</div>)}
	</div>;
}

export default function CocMonster({data}:{data:unknown}) {
	const m = creatureStats(data);
	if (!m) return null;
	const text = lang.getLanguage()==="uk" ? m.uk || m.power : m.power || m.uk;
	return text ? <div className="MonsterStatBlock__section">
		<h4>{lang.t("Traits")}:</h4>
		{text.split("\n").map((line,i)=>{
			const [name,...rest] = line.split(" — ");
			return <div className="MonsterStatBlock__action" key={i}>{rest.length ? <><strong>{name}</strong> — {rest.join(" — ")}</> : line}</div>;
		})}
	</div> : null;
}
