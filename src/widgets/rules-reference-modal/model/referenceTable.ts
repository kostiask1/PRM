export type RollTable = {name:string; column:string; rows:string[]};

// Read the installed catalog, including encounter snapshots made before tables existed.
// Fall back to the original text when a custom entry has a different structure.
export function referenceTable(name:string,text:string,uk:boolean):RollTable|null {
	const paragraphs = text.split(/\r?\n\s*\r?\n/);
	if (name==="Bouts of Madness") {
		const list = paragraphs.filter(p=>/^\d+\.\s/.test(p)).join(" ");
		const entries = [...list.matchAll(/(?:^|\s)(\d+)\.\s+(.+?)(?=\s+\d+\.\s|$)/gs)];
		if (entries.length!==10 || entries.some((m,i)=>Number(m[1])!==i+1)) return null;
		return {name:uk?"Напад божевілля":name,column:uk?"Ефект":"Effect",rows:entries.map(m=>m[2].trim())};
	}
	if (name!=="Phobias" && name!=="Manias") return null;
	const [,prompts] = paragraphs;
	if (!prompts) return null;
	const heading = name==="Phobias" ? "Фобії" : "Манії";
	const list = uk ? prompts.match(/Один означає ([^.]+)\./)?.[1]
		: prompts.match(/In order(?: the results are|,) ([^.]+)\./)?.[1];
	if (!list) return null;
	const rows = list.split(uk ? /,\s*(?:два|три|чотири|п’ять|шість)\s*—\s*/ : /,\s*|\s+(?:and|or)\s+/);
	if (uk && name==="Phobias") {
		const nouns:Record<string,string> = {"глибину":"глибина","темряву":"темрява","висоту":"висота"};
		rows.forEach((v,i)=>{if (Object.hasOwn(nouns,v)) rows[i]=nouns[v];});
	}
	if (rows.length!==6 || rows.some(v=>!v.trim())) return null;
	return {
		name:uk?heading:name,
		column:uk?"Добірка Ведучого":"Keeper prompts",
		rows:rows.map(value=>value[0].toUpperCase()+value.slice(1)),
	};
}
