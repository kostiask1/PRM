import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {referenceTable} from "../src/widgets/rules-reference-modal/model/referenceTable.ts";

const catalog = JSON.parse(readFileSync(new URL("../server/modules/gameSystems/catalog/reference.json",import.meta.url),"utf8"));
for(const language of ["uk","en"]) {
	test("CoC result tables preserve die order in "+language,()=>{
		const tables = catalog.map(r=>referenceTable(r.name,r[language],language==="uk")).filter(Boolean);
		assert.deepEqual(tables.map(t=>t.rows.length),[10,6,6]);
		assert.match(tables[0].rows[8],/phobia|фобії/i);
		assert.match(tables[0].rows[9],/mania|манії/i);
		assert.match(tables[1].rows[5],/insects|комах/i);
		assert.match(tables[2].rows[0],/count doors|рахувати двері/i);
	});
}
test("A modified entry without a complete table falls back to its own text",()=>{
	assert.equal(referenceTable("Bouts of Madness","1. One. 3. Three.",false),null);
	assert.equal(referenceTable("Manias","Custom notes",false),null);
});
