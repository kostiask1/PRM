import { useEffect, useId, useRef, useState } from "react";
import { RollDice, useDiceRequestRuntime } from "../../../features/dice/index.js";
import type { RollTable } from "../model/referenceTable.ts";
import "./CocRollTable.css";

export default function CocRollTable({table}:{table:RollTable}) {
	const id = useId();
	const {usePublishedRoll} = useDiceRequestRuntime();
	const roll = usePublishedRoll();
	const [selected,select] = useState<number>();
	const row = useRef<HTMLTableRowElement>(null);
	const die = "D"+table.rows.length;
	useEffect(()=>{
		const context = roll?.context as {type?:string;id?:string}|undefined;
		const total = (roll?.result as {total?:number})?.total;
		if (context?.type==="cocTable" && context.id===id && total && table.rows[total-1]) select(total);
	},[roll,id,table.rows]);
	useEffect(()=>{
		if (selected) row.current?.scrollIntoView({block:"nearest",inline:"nearest"});
	},[selected]);
	return (
		<div className="ParserTable__wrapper CocRollTable">
			<div className="ParserTable__caption">
				<span>{table.name}</span>
				<span role="status">{selected && <>{die} → {selected}<span className="CocRollTable__spoken"> {table.rows[selected-1]}</span></>}</span>
			</div>
			<table className="ParserTable" aria-label={table.name}>
				<thead><tr>
					<th scope="col"><RollDice formula={"1"+die.toLowerCase()} context={{type:"cocTable",id}}>{die}</RollDice></th>
					<th scope="col">{table.column}</th>
				</tr></thead>
				<tbody>{table.rows.map((text,i)=>
					<tr key={i} aria-current={selected===i+1?"true":undefined} ref={selected===i+1?row:null}>
						<td>{i+1}</td><td>{text}</td>
					</tr>)}</tbody>
			</table>
		</div>
	);
}
