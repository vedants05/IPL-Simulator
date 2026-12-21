// node scripts/runCalibration.cjs calibration/adaptiveMarketVerification.cjs
const assert = require("node:assert/strict");
const { benchmarkMarket, contractYears, forecastContribution, similarity } = require("../lib/logic/auctionBenchmarks");
const { replacementEstimate } = require("../lib/logic/auctionEconomics");
const { players } = require("./results/league-realism-input.json");
assert.deepEqual([2027,2028,2029,2030,2031].map(contractYears),[1,3,2,1,3]);
const sample=players.filter(p=>p.role==="Pace Bowler").slice(0,24);
assert.equal(sample.length,24);
for(let i=0;i<50;i++){
  const ability=72+i%12;
  const p={...sample[0],currentBowling:ability,currentBatting:40,potentialBowling:90,
    age:21,basePrice:30,iplHistory:[],isIplRetired:false};
  const peers=sample.slice(1).map((q,j)=>({...q,currentBowling:ability+j%7-3,
    currentBatting:40,isIplRetired:false}));
  function rank(delta,count=peers.length){
    const world=[p,...peers.map(q=>({...q,currentBowling:q.currentBowling+delta}))];
    return benchmarkMarket(world,world.slice(0,count+1)).get(p.id);
  }
  const normal=rank(0);
  assert.ok(rank(4).quality<normal.quality);
  assert.ok(rank(-4).quality>normal.quality);
  assert.ok(rank(4,1).pool>rank(4).pool);
  const scale=.75+i/50;
  assert.ok(Math.abs(replacementEstimate(p,scale)-scale*replacementEstimate(p,1))<2);
  const prior=(price,purseLakhs)=>replacementEstimate({...p,iplHistory:[{price,purseLakhs}]},scale);
  assert.equal(prior(300,12000),prior(450,18000));
  assert.ok(forecastContribution(p,90,3,.8).runway>forecastContribution(p,90,1,.8).runway);
  assert.ok(forecastContribution(p,90,3,.8).expected>forecastContribution({...p,age:38},90,3,.8).expected);
  assert.ok(similarity(p,p)>similarity(p,{...p,deathBowling:(p.deathBowling??50)+10}));
}
console.log("50 controlled benchmark cases passed for stronger, weaker, scarce and variable-purse markets.");
