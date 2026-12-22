const assert = require("node:assert/strict");
const { decideAIRetentions, projectMegaRetention } = require("../lib/logic/auctionEngine");
const { getPlayerRetentionCost } = require("../lib/logic/auctionRules");
const { benchmarkMarket } = require("../lib/logic/auctionBenchmarks");
const { isPlayerAuctionEligible } = require("../lib/logic/auctionMarket");
const data = require("./results/league-realism-input.json");
const world = Object.fromEntries(data.players.map(p => [p.id,p]));
for (const team of data.teams) {
  const squad = data.players.filter(p => p.currentTeamId === team.id).map(p => p.id);
  const ids = decideAIRetentions({...team,squad}, world, 2028);
  console.log(team.id, ids.join(", "));
  assert.ok(ids.length <= 6);
  assert.deepEqual(ids, decideAIRetentions({...team,squad:squad.reverse()},world,2028));
}
const team = data.teams[0];
function pacer(id,skill,pa,wickets,local=false) {
  return {...world["jasprit-bumrah"], id, age:23, nationality:local?"Indian":"Overseas",
    isCapped:!local, auctionRating:undefined, currentBowling:skill, potentialBowling:pa,
    reputation:6, basePrice:100, iplHistory:[{season:2027,price:1100,purseLakhs:13000,
    seasonStats:{matches:14,wickets,oversBowled:50}}]};
}
const stars = [pacer("a",94,94,24,true),pacer("b",91,91,21,true)].map(p=>({...p,isCapped:true}));
function check(squad) {
  const players = {...world,...Object.fromEntries(squad.map(p=>[p.id,p]))};
  const ids = decideAIRetentions({...team,squad:squad.map(p=>p.id)},players,2028);
  const ranks = benchmarkMarket(Object.values(players).filter(isPlayerAuctionEligible),squad);
  const p = squad.at(-1);
  const v = projectMegaRetention(p,team,2028,ranks.get(p.id));
  console.log(ids,p.id,Math.round(v.typical),Math.round(v.competitive),Math.round(v.worth));
  for (const id of ids) if (!players[id].megaTradeRetentionSeason) assert.ok(projectMegaRetention(players[id],team,2028,ranks.get(id)).competitive >= getPlayerRetentionCost(id,ids,players));
  return ids;
}
const poor = pacer("prospect",80,88,4);
assert.deepEqual(check([...stars,poor]),["a","b"]);
assert.deepEqual(check([poor]),[]);
assert.deepEqual(check([...stars,pacer("breakout",80,88,23)]),["a","b"]);
assert.deepEqual(check([...stars,pacer("local-breakout",80,88,23,true)]),["a","b","local-breakout"]);
assert.deepEqual(check([{...poor, lastTradedToTeamId:team.id, megaTradeRetentionSeason:2028}]),["prospect"]);
check([...stars,pacer("uncapped",80,88,4,true)]);
assert.deepEqual(check([...stars,pacer("ready",84,88,18)]),["a","b","ready"]);
