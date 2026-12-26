import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

async function freePort() {
	const server = createServer().listen(0, "127.0.0.1");
	await once(server, "listening");
	const { port } = server.address();
	server.close();
	return port;
}

test("shared routes keep campaigns, sessions and uploaded images isolated", async () => {
	const dir = await mkdtemp(path.join(tmpdir(), "prm-routes-"));
	const port = await freePort();
	const second = await freePort();
	const child = spawn(process.execPath, ["server/server.ts"], {
		env: { ...process.env, PRM_HOST:"127.0.0.1", PRM_DATA_DIR:dir, LOCALAPPDATA:dir,
			PORT:String(port), PRM_COC_PORT:String(second) }, stdio:["ignore","pipe","inherit"],
	});
	const exit = once(child, "exit");
	const main = "http://127.0.0.1:" + port;
	const coc = "http://127.0.0.1:" + second;
	async function api(base, url, body, method = "POST") {
		const res = await fetch(base + "/api/" + url, body === undefined ? {} : {
			method, headers:{"Content-Type":"application/json"}, body:JSON.stringify(body),
		});
		if (!res.ok) throw Error(url + ": " + await res.text());
		return res.json();
	}
	try {
		await Promise.race([exit.then(() => {throw Error("Startup failed");}), new Promise(resolve => {
			child.stdout.on("data", data => { if (String(data).includes("Server running")) resolve(); });
		})]);
		assert.equal((await api(main, "game-system?open=coc7")).port, second);
		assert.equal((await api(coc, "game-system")).id, "coc7");
		assert.deepEqual(await api(coc, "settings/database/initialize", {}), {sources:[{source:"COC7",name:"Call of Cthulhu 7e"}]});
		assert.deepEqual(await api(coc, "bestiary/sources"), ["COC7","CUSTOM"]);
		const monsters = await api(coc,"bestiary/all");
		assert.equal(new Set(monsters.map(m => m.name)).size,29);
		assert.deepEqual(monsters.map(m => m.type), [
			...Array(8).fill("Beast"), ...Array(6).fill("Traditional Horror"), ...Array(15).fill("Mythos"),
		]);
		assert.equal(monsters.find(m=>m.name==="Dog").coc7.actions[0].addDb,false);
		for (const m of monsters.filter(m=>m.type==="Beast" && m.imageUrl)) {
			assert.match(m.imageUrl,/^\/coc7\/beasts\/.*\.jpg$/);
			assert.equal(m.dex,m.coc7.stats.DEX);
		}
		const deepOne = monsters.find(m=>m.name==="Deep One");
		assert.equal(deepOne.coc7.actions[0].skill,45);
		for (const path of [deepOne.imageUrl, deepOne.coc7.portrait]) {
			assert.equal((await fetch(coc + path)).headers.get("content-type"), "image/png");
		}
		const custom = await api(coc, "bestiary/custom", {monster:{
			name:"Test creature", source:"CUSTOM", type:"Mythos", imageUrl:deepOne.imageUrl, coc7:deepOne.coc7,
		}});
		const imageUrl = monsters.find(m=>m.name==="Wolf").imageUrl;
		await api(coc, "bestiary/custom/"+encodeURIComponent(custom.id || custom.name), {
			monster:{...custom,imageUrl,coc7:{...custom.coc7,portrait:imageUrl,skills:{Listen:65}}},
		}, "PATCH");
		const saved = (await api(coc,"bestiary/custom")).find(m=>m.name===custom.name);
		assert.equal(saved.imageUrl,imageUrl);
		assert.equal(saved.coc7.portrait,imageUrl);
		assert.equal(saved.coc7.skills.Listen,65);
		const {rules, skills} = await api(coc, "coc7/reference");
		assert.equal(new Set(rules.map(r => r.tab)).size,7);
		assert.equal(rules.filter(r=>r.tab==="quick").length,9);
		for (const entry of [...rules.filter(r=>r.tab!=="quick"), ...skills.skill]) {
			assert.ok(entry.title && entry.uk.includes("\n\n") && (entry.en ?? entry.entries[0]).includes("\n\n"),entry.name);
		}
		assert.match(rules.find(r=>r.name==="Initiative").en,/105/);
		assert.ok(skills.skill.some(s => s.name === "Spot Hidden"));
		for (const url of ["spells/all", "spells/sources", "spells/senses",
			"spells/conditions", "spells/diseases", "spells/variantrules", "spells/parser-actions"]) {
			assert.deepEqual(await api(coc, url), [], url);
		}
		assert.deepEqual(await api(coc, "random-tables"), {tables:[]});
		assert.equal((await fetch(coc + "/api/settings/database/update", {method:"POST"})).status, 403);
		await api(main, "settings", {campaignAiBasePrompts:{arkham:"private"}}, "PATCH");
		assert.deepEqual((await api(coc, "settings")).campaignAiBasePrompts, {});
		await api(coc, "settings", {syncSoundEnabled:false}, "PATCH");
		assert.equal((await api(main,"settings")).syncSoundEnabled, false);
		for (const base of [main,coc]) {
			assert.deepEqual(await api(base, "campaigns"), []);
			const {slug} = await api(base, "campaigns", {name:"Arkham"});
			const root = "campaigns/" + slug;
			assert.deepEqual(await api(base, root + "/sessions"), []);
			await api(base, root + "/sessions", {name:base === main ? "Castle" : "Harbor", data:{scenes:[],notes:[]}});
			const form = new FormData();
			form.append("image", new Blob([base], {type:"image/png"}), "test.png");
			const upload = await fetch(base + "/api/" + root + "/images/tokens", {method:"POST", body:form});
			assert.equal(upload.status, 201);
			const {url} = await upload.json();
			assert.equal(await (await fetch(base + url)).text(), base);
			if (base === main) assert.notEqual(await (await fetch(coc + url)).text(), base);
			else assert.equal(await (await fetch(main + url)).text(), main);
		}
		assert.equal((await api(main,"campaigns/arkham/sessions"))[0].name,"Castle");
		assert.equal((await api(coc,"campaigns/arkham/sessions"))[0].name,"Harbor");
	} finally {
		child.kill();
		await exit;
		await rm(dir, {recursive:true, force:true, maxRetries:3});
	}
});
