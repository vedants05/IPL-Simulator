const assert = require("node:assert/strict");
require("./runBlockbusterTrial.cjs");
const { players } = require("./results/league-realism-input.json");
const { acceptsAssets, credibleReturn, isClubLegend, permitsDeparture, playingHorizon } = require("./trialTradeAssets.cjs");
const player = id => structuredClone(players.find(p => p.id === id));
const prime = (id, rating) => ({ ...player("heinrich-klaasen"), id, age: 26, currentBatting: rating, currentBowling: 0,
  potentialBatting: 99, reputation: 10, currentTeamId: "A", iplHistory: [] });
const owner = {id:"A"}, buyer = {id:"B"}, state = {currentSeason:2028,saveId:"trial"};
const noListing = () => undefined;
const deal = (pack, star) => acceptsAssets(pack,[star],buyer,owner,state,noListing);
const star = prime("star",91);
const packageOffer = [prime("lead",84), prime("extra",77)];
assert.equal(deal(packageOffer,star),false);
assert.equal(acceptsAssets([star],packageOffer,owner,buyer,state,noListing),false);
assert.equal(deal([prime("lead",88),prime("extra",84)],star),false);
assert.equal(deal([prime("peer",90)],star),true);
assert.equal(credibleReturn(star,[prime("lead",89),prime("extra",77)]),true);

const klaasen = {...player("heinrich-klaasen"),age:36};
const marsh = {...player("mitchell-marsh"),age:36,currentBatting:84};
const rohit = {...player("rohit-sharma"),age:41,currentBatting:80};
assert.equal(credibleReturn(klaasen,[marsh,rohit]),false);
assert.equal(playingHorizon(rohit),0);
assert.equal(isClubLegend(rohit,"MI",2028),true);
assert.equal(isClubLegend(player("virat-kohli"),"RCB",2028),true);
assert.equal(isClubLegend(player("jasprit-bumrah"),"MI",2028),true);
assert.equal(isClubLegend(rohit,"DCG",2028),false);
const rebuild = {kind:"club",reason:"The club is considering a trade as it looks to build a younger core around its veteran star."};
assert.equal(credibleReturn(klaasen,[{...prime("veteran",90),age:36},prime("extra",77)],rebuild),false);
assert.equal(credibleReturn(klaasen,[prime("younger-peer",90)],rebuild),true);
const rabada = {...player("kagiso-rabada"),age:34,currentBowling:91};
assert.equal(acceptsAssets([rabada],[{...klaasen,age:37,currentBatting:90}],{id:"GT"},{id:"SRH"},
  {...state,currentSeason:2029}, id=>id===klaasen.id ? rebuild : undefined),true);

const legend = {...prime("long-serving",87), reputation:7,
  iplHistory:Array.from({length:11},(_,i)=>({season:String(2018+i),teamId:"A"})),
  careerState:{ratingHistory:[{season:2020,batting:92,bowling:40}]}};
assert.equal(isClubLegend(legend,"A",2028),true);
assert.equal(isClubLegend(legend,"A",2027),false);
assert.equal(isClubLegend({...legend,careerState:{ratingHistory:[]}},"A",2028),false);
let exceptional = 0;
for(let seed=0;seed<2000;seed++) {
  const save = "legend-trial-"+seed;
  assert.equal(permitsDeparture(legend,"A",2028,save,()=>rebuild),false);
  const requested = () => ({kind:"player",reason:"The player has asked for a move."});
  if (permitsDeparture(legend,"A",2028,save,requested)) {
    exceptional++;
    assert.equal(acceptsAssets([legend],[prime("peer",89)],owner,buyer,{...state,saveId:save},requested),true);
    assert.equal(acceptsAssets([legend,prime("extra",77)],[prime("peer",89)],owner,buyer,{...state,saveId:save},requested),false);
  }
}
assert(exceptional>0 && exceptional<50);
console.log("Passed current-ability, both trade directions, retirement, rebuild and club-legend checks.");
