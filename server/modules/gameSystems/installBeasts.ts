import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

export async function installBeasts(directory:string) {
	const file = "bestiary/all.json";
	const target = path.join(directory,file);
	const installed = JSON.parse(await fs.readFile(target,"utf8"));
	const stock = JSON.parse(await fs.readFile(path.join(import.meta.dirname,"catalog",file),"utf8"));
	type Monster = {name:string;source:string;type:string};
	const additions = stock.monster.filter((m:Monster)=>m.source==="COC7" &&
		!installed.monster.some((x:Monster)=>x.name===m.name && x.source===m.source));
	if (!additions.length) return;
	installed.monster.push(...additions);
	const order = new Map<string,number>(stock.monster.map((m:Monster,i:number)=>[m.name,i]));
	const rank = (m:Monster) => order.get(m.name) ?? order.size;
	installed.monster.sort((a:Monster,b:Monster)=>rank(a)-rank(b));
	const temp = target+"."+randomUUID();
	try {
		await fs.writeFile(temp,JSON.stringify(installed,null,"\t")+"\n");
		await fs.rename(temp,target);
	} finally {
		await fs.rm(temp,{force:true});
	}
}
