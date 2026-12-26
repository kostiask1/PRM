export const isPercentile = (value:string) => /^1?d100$/i.test(value.trim());
export const thresholds = (skill:number) => ({
	regular:skill, hard:Math.floor(skill/2), extreme:Math.floor(skill/5),
	fumble:skill < 50 ? 96 : 100,
});

export function checkLevel(skill:number, roll:number) {
	const limits = thresholds(skill);
	if (roll === 1) return "critical";
	if (roll >= limits.fumble) return "fumble";
	if (roll <= limits.extreme) return "extreme";
	if (roll <= limits.hard) return "hard";
	if (roll <= skill) return "regular";
	return "failure";
}

// The original percentile die supplies the shared units digit, including 00 + 0 = 100.
export function percentile(first:number, skill:number, modifier:number, random = Math.random) {
	const candidates = [first];
	for (let i=0; i<Math.abs(modifier); i++) {
		candidates.push((Math.floor(random()*10)*10 + first%10) || 100);
	}
	const total = modifier < 0 ? Math.max(...candidates) : Math.min(...candidates);
	return {skill, modifier, candidates, total, level:checkLevel(skill,total)} as const;
}

export type Check = ReturnType<typeof percentile>;

export function percentileDistribution(modifier:number) {
	const count = Math.abs(modifier)+1;
	const outcomes = Array.from({length:100},(_,index)=>{
		// For fixed units there are ten ordered options. Count combinations by their maximum or minimum.
		const rank = Math.floor(index/10);
		const n = modifier<0 ? rank+1 : 10-rank;
		const probability = (n**count-(n-1)**count)/10**(count+1);
		return {value:index+1,probability};
	});
	return {
		formula:"1d100 · "+Math.abs(modifier)+(modifier>0?"B":"P"),
		outcomes, min:1, max:100,
		maxProbability:Math.max(...outcomes.map(o=>o.probability)),
		average:outcomes.reduce((sum,o)=>sum+o.value*o.probability,0),
	};
}
