import test from "node:test";
import assert from "node:assert/strict";
import {afterArmor,armor,dexOrder} from "../src/pages/encounter/model/cocEncounter.ts";

test("CoC armor reduces individual damage, never healing or absolute HP",()=>{
	const p = {coc7:{armor:1},armor_class:15};
	assert.equal(afterArmor("-5",armor(p)),"-4");
	assert.equal(afterArmor("-1",armor(p)),"-0");
	assert.equal(afterArmor("-2",armor(p,4)),"-0");
	assert.equal(afterArmor("-5",armor(p,0)),"-5");
	for(const v of ["+4","10","0"]) assert.equal(afterArmor(v,1),v);
});

test("CoC combat order uses DEX, keeps ties stable and preserves current turn",()=>{
	const monsters = [{name:"A",initiative:80,coc7:{stats:{DEX:50}}},{name:"B",dex:70},{name:"C",initiative:50},{name:"D"}];
	const result = dexOrder({monsters,currentTurnId:"A"});
	assert.deepEqual(result.monsters.map(m=>[m.name,m.initiative]),[["B",70],["A",50],["C",50],["D",undefined]]);
	assert.equal(result.currentTurnId,"A");
	assert.equal(monsters[0].initiative,80);
});
