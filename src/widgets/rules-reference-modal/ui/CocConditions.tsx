import { useState } from "react";
import { lang } from "../../../shared/lib/index.js";
import { Button, Modal } from "../../../shared/ui/index.js";
import { colors, icons, conditions, saveCondition, type Condition } from "../model/cocConditions.ts";
import "./CocConditions.css";

export function ConditionForm({saved}:{saved:(entry:Condition)=>void}) {
	const uk = lang.getLanguage()==="uk";
	const [open,toggle] = useState(false);
	const [color,choose] = useState(colors[4]);
	const [icon,pick] = useState(icons[5]);
	const [error,report] = useState("");
	if (!open) return <Button variant="ghost" icon="plus" onClick={()=>toggle(true)}>{uk?"Власний стан":"Custom condition"}</Button>;
	return <form className="CoCConditionForm" onSubmit={e=>{
		e.preventDefault();
		const fields = new FormData(e.currentTarget);
		try {
			const entry = saveCondition(String(fields.get("name")),String(fields.get("description")).trim(),icon,color);
			if (!entry) return report(uk?"Введи унікальну назву без |":"Enter a unique name without |");
			toggle(false);
			report("");
			saved(entry);
		} catch {report(uk?"Не вдалося зберегти у браузері":"Could not save in this browser");}
	}}>
		<input className="Input" autoFocus required name="name" maxLength={48} placeholder={lang.t("Name")} aria-label={lang.t("Name")}/>
		<textarea className="Input" rows={2} name="description" maxLength={400} placeholder={lang.t("Description")} aria-label={lang.t("Description")}/>
		<div>{icons.map(i=><button key={i} type="button" aria-pressed={i===icon} onClick={()=>pick(i)}>{i}</button>)}</div>
		<div>{colors.map((c,i)=><button key={c} type="button" aria-label={(uk?"Колір ":"Color ")+(i+1)} aria-pressed={color===c}
			style={{background:c,color:"#111"}} onClick={()=>choose(c)}>{c===color?"✓":""}</button>)}</div>
		{error && <span role="alert">{error}</span>}
		<div><Button type="submit" variant="primary" onClick={e=>e.currentTarget.form?.requestSubmit()}>{lang.t("Save")}</Button>
			<Button type="button" variant="ghost" onClick={()=>{toggle(false);report("");}}>{lang.t("Cancel")}</Button></div>
	</form>;
}

export function ConditionPicker({select,close}:{select:(entry:Condition)=>void;close:()=>void}) {
	const uk = lang.getLanguage()==="uk";
	const [query,search] = useState("");
	const visible = conditions().filter(c=>[c.name,c.title,c.uk,c.en].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
	return <Modal title={lang.t("Conditions")} type="custom" showFooter={false} onConfirm={()=>{}} onCancel={close}>
		<div className="CoCConditionPicker">
			<input type="search" className="Input" placeholder={lang.t("Search")} aria-label={lang.t("Search")} value={query} onChange={e=>search(e.target.value)}/>
			<ConditionForm saved={select}/>
			<div className="CoCConditionList">
				{visible.map(c=><button type="button" key={c.name} style={{borderLeftColor:c.color}} onClick={()=>select(c)}>
					<strong>{c.icon} {uk && c.title ? c.title+" · "+c.name : c.name}</strong>
					<small>{(uk?c.uk:c.en).split("\n")[0]}</small>
				</button>)}
				{!visible.length && lang.t("No results")}
			</div>
		</div>
	</Modal>;
}
