import { lang } from "../../../shared/lib/index.js";
import { thresholds, type Check } from "../percentile.ts";
import "./Percentile.css";

const labels = {
	critical:["Critical success","Критичний успіх"], extreme:["Extreme success","Екстремальний успіх"],
	hard:["Hard success","Складний успіх"], regular:["Regular success","Звичайний успіх"],
	failure:["Failure","Провал"], fumble:["Fumble","Критичний провал"],
};
const number = (value:number) => String(value).padStart(2,"0");
const signed = (value:number) => value>0 ? "+"+value : String(value);

export function CheckHistory({check}:{check:Check}) {
	return <div className="DiceCalculator__historyInfo CocCheck" data-level={check.level}>
		<b>{number(check.total)} · {labels[check.level][Number(lang.getLanguage()==="uk")]}</b>
		<span>{check.skill}% {check.modifier ? "· "+signed(check.modifier) : ""}</span>
	</div>;
}

export function CheckDisplay({skill,check}:{skill:number;check?:Check}) {
	const uk = lang.getLanguage()==="uk";
	const limits = thresholds(skill);
	return <div className="CocCheck" data-level={check?.level} role="status">
		{check && check.candidates.length>1 && <div className="CocCheck__dice">
			{check.candidates.map((n,i)=><span key={i} data-picked={i===check.candidates.indexOf(check.total)}>{number(n)}</span>)}
		</div>}
		<div className="CocCheck__result"><b>{check ? number(check.total) : "—"}</b>
			{check ? labels[check.level][Number(uk)] : "D100"}</div>
		<div className="CocCheck__limits">
			{(["regular","hard","extreme"] as const).map(key=>
				<span key={key} data-selected={check?.level===key}>{labels[key][Number(uk)].split(" ")[0]} <strong>≤{limits[key]}</strong></span>)}
		</div>
		<div className="CocCheck__edges">
			<span data-selected={check?.level==="critical"}>{uk?"Критичний успіх":"Critical"} 01</span> · <span data-selected={check?.level==="fumble"}>{uk?"Критичний провал":"Fumble"} {limits.fumble===96?"96–100":"100"}</span>
		</div>
	</div>;
}

export function CheckInputs({value,modifier,change,roll}:{
	value:string; modifier:number; change:(value:string,modifier:number)=>void; roll:()=>void;
}) {
	const uk = lang.getLanguage()==="uk";
	return <div className="CocInputs">
		<label>{uk?"Навичка":"Skill"} <input className="Input" type="number" min={0} max={999} placeholder="50"
			value={value} onFocus={e=>e.target.select()} onBlur={()=>{if (!value) change("50",modifier);}}
			onKeyDown={e=>{if(e.key==="Enter") roll();}}
			onChange={e=>{if (/^\d{0,3}$/.test(e.target.value)) change(e.target.value,modifier);}}/></label>
		{[-2,-1,0,1,2].map(n=>{
			const hint = n<0 ? (uk?"Штрафні кубики":"Penalty dice") : n>0 ? (uk?"Бонусні кубики":"Bonus dice") : (uk?"Звичайний кидок":"Normal roll");
			return <button type="button" key={n} aria-pressed={modifier===n} title={hint}
				aria-label={hint+" "+Math.abs(n)} onClick={()=>change(value,n)}>{signed(n)}</button>;
		})}
	</div>;
}
