import { RollDice } from "../../../features/dice/index.js";
import { lang } from "../../../shared/lib/index.js";

type Weapon = {name:string;title?:string;short?:string;en:string;uk:string};
const weapons = [
	["Unarmed attacks (human)","Без зброї (людина)","1D3 + DB"],
	["Small knife","Малий ніж","1D4 + DB"],
	["Machete","Мачете","1D8 + DB"],
	["Small club","Мала дубинка","1D6 + DB"],
	["Baseball bat","Бейсбольна бита","1D8 + DB"],
	["Handgun","Пістолет","1D10"],
	["Shotgun","Дробовик","4D6 / 2D6"],
	["Rifle","Гвинтівка","2D6+4"],
];
export const weaponTitle = "Weapons and Damage";
export function combatRules<T extends Weapon & {tab:string}>(rules:T[]) {
	const profiles = rules.filter(r=>r.tab==="weapons");
	const table = {
		tab:"combat", name:weaponTitle, title:"Зброя та шкода",short:weapons.flat().join(" "),
		en:profiles.map(r=>r.name+" "+r.en).join(" "),
		uk:profiles.map(r=>r.title+" "+r.uk).join(" "),profiles,
	};
	const result:(T|typeof table)[] = rules.filter(r=>r.tab!=="weapons");
	result.splice(result.findIndex(r=>r.name==="Firearms · Range")+1,0,table);
	return result;
}

function damage(value:string,uk:boolean) {
	return value.split(/(\d+d\d+(?:[+-]\d+)?)/i).map((part,i)=>i%2
		? <RollDice key={i} formula={part.toLowerCase()}>{part}</RollDice>
		: part.replace("DB",uk?"бонус шкоди":"damage bonus"));
}

export default function WeaponTable({profiles}:{profiles:Weapon[]}) {
	const uk = lang.getLanguage()==="uk";
	return <div className="ParserTable__wrapper CocWeapons">
		<div className="ParserTable__caption">{uk?"Зброя та шкода":weaponTitle}</div>
		<table className="ParserTable">
			<thead><tr><th scope="col">{uk?"Зброя":"Weapon"}</th><th scope="col">{uk?"Шкода":"Damage"}</th></tr></thead>
			<tbody>
				{weapons.map(([name,title,formula])=><tr key={name}>
					<td>{uk?title:name}</td>
					<td>{name==="Shotgun" ? <>
						{damage("4D6",uk)} {uk?"зблизька*, інакше":"at close range*, otherwise"} {damage("2D6",uk)}
						{uk?" (без пробивання)":" (does not impale)"}
					</> : damage(formula,uk)}</td>
				</tr>)}
				<tr><td colSpan={2}><small>* {uk?"Близька дистанція у футах дорівнює DEX. При DEX 60 це 60 футів.":"Close range extends up to DEX in feet. DEX 60 means 60 feet."}</small></td></tr>
			</tbody>
			{profiles.length>0 && <tbody>
				<tr><th colSpan={2}>{uk?"Нотатки Ведучого та домашні правила":"Keeper notes and house rules"}</th></tr>
				{profiles.map(r=><tr key={r.name} title={uk?r.uk:r.en}>
					<td>{uk?r.title||r.name:r.name}</td>
					<td>{damage(r.short?.split(" · ").pop() || (uk?r.uk:r.en),uk)}
						{r.name==="Shotgun" && (uk?" (близько / середньо / далеко)":" (close / medium / far)")}
					</td>
				</tr>)}
			</tbody>}
		</table>
	</div>;
}
