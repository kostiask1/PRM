import test from "node:test";
import assert from "node:assert/strict";
import { checkLevel, isPercentile, percentile, percentileDistribution } from "../src/features/dice/percentile.ts";

test("CoC thresholds and fumble boundary",()=>{
	for (const [skill,roll,result] of [
		[49,95,"failure"],[49,96,"fumble"],[50,96,"failure"],[50,100,"fumble"],
		[65,1,"critical"],[65,13,"extreme"],[65,14,"hard"],[65,32,"hard"],
		[65,33,"regular"],[65,65,"regular"],[65,66,"failure"],
	]) assert.equal(checkLevel(skill,roll),result);
	assert.deepEqual(["D100","1d100","2d100","1d100+2","1d3"].map(isPercentile),[true,true,false,false,false]);
});

test("extra tens share units and double zero is 100",()=>{
	for (const m of [-2,-1,0,1,2]) {
		const rolls=[0,0.9];
		const result=percentile(30,50,m,()=>rolls.shift());
		assert.deepEqual(result.candidates,[30,100,90].slice(0,1+Math.abs(m)));
		assert.equal(result.total,m<0?100:30);
		const graph=percentileDistribution(m);
		assert.ok(Math.abs(graph.outcomes.reduce((sum,x)=>sum+x.probability,0)-1)<1e-10);
		assert.equal(graph.outcomes[0].probability,m===2?0.0271:m===1?0.019:m===0?0.01:m===-1?0.001:0.0001);
	}
	assert.equal(percentile(73,50,2,()=>0.2).total,23);
	assert.equal(percentile(100,50,1,()=>0.1).total,10);
});
