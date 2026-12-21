const assert = require("node:assert/strict");
const Module = require("node:module");
const load = Module._load;
Module._load = function(id,...args) {
  return id === "uuid" ? { v4: require("node:crypto").randomUUID } : load.call(this,id,...args);
};
const { buildBoards, recruitmentValue, reviewPlan } = require("../lib/logic/auctionRecruitment");
const { canAIBidAtAmount, resetAuctionQuirks } = require("../lib/logic/auctionEngine");
const { getNextBidAmount } = require("../lib/logic/auctionRules");
const { useGameStore: store } = require("../lib/store/gameStore");
const React = global.React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const tools = require("../lib/logic/developerTools");
const Review = require("../components/auction/RecruitmentReview").default;
Module._load = load;
const data = require("./results/league-realism-input.json");
const players = Object.fromEntries(data.players.map(p=>[p.id,p]));
const squad = data.players.filter(p=>p.nationality==="Indian" && p.currentBatting>=78 &&
  ["Batsman","WK-Batsman"].includes(p.role)).sort((a,b)=>Number(b.role==="WK-Batsman")-Number(a.role==="WK-Batsman")).slice(0,10)
  .concat(data.players.filter(p=>p.nationality==="Indian" && p.role==="Pace Bowler" && p.currentBowling>=74).slice(0,8)).map(p=>p.id);
assert.equal(squad.length,18);
const star=players.star={...data.players.find(p=>p.role==="Spin Bowler"),id:"star",name:"Spin ace",
  currentTeamId:null,currentBowling:90,age:29,basePrice:200,nationality:"Indian",isRetained:false};
players.other={...star,id:"other",name:"Backup",currentBowling:75};
const teams=Object.fromEntries(["RCB","KKR"].map((id,i)=>[id,{...data.teams[i],id,squad,
  remainingPurse:i?2800:2775,minSquadSize:18,maxSquadSize:25,overseasPlayersCurrent:0,overseasPlayersMax:8}]));
const rand=Math.random;
Math.random=()=>0.25;
const boards=buildBoards(teams,players,["star"],true);
const weak=buildBoards(teams,players,["other"],true);
assert.equal(boards.KKR.needs[0].desired,90);
assert.equal(weak.KKR.needs[0].desired,75);
assert.equal(boards.RCB.allOut,"star");
assert.equal(boards.KKR.allOut,"star");
assert.equal(recruitmentValue(boards.KKR,teams.KKR,players.other,players,new Set(),450),0);
assert.equal(recruitmentValue(boards.KKR,teams.KKR,players.other,players,new Set(["star"]),450),450);
const ctx={remainingPlayerIds:[],soldPlayerIds:[],currentLotIndex:0,totalLots:1,auctionType:"mini",recruitment:boards};
resetAuctionQuirks();
const can=(team,price)=>canAIBidAtAmount(team,star,price,"star",players,ctx);
let price=200,leader=null;
while(true){
  const team=leader==="RCB"?teams.KKR:teams.RCB;
  const next=leader?getNextBidAmount(price):price;
  if(!can(team,next)) break;
  leader=team.id;
  price=next;
}
assert.deepEqual([leader,price],["KKR",2800]);
assert(!can({...teams.KKR,squad:squad.slice(0,16)},2800));
assert(!can({...teams.KKR,remainingPurse:2799},2800));
{
  const {liveOffer}=require("../lib/logic/auctionRecruitment");
  const restored=JSON.parse(JSON.stringify(boards));
  const buyer=teams.KKR;
  const plan=restored.KKR;
  assert.deepEqual(plan.finance,boards.KKR.finance);
  for(const [key,value] of Object.entries(boards.KKR.assessments.star))
    assert.deepEqual(plan.assessments.star[key],value);
  assert.equal(Object.values(plan.finance.budget).reduce((s,v)=>s+v,0)+plan.finance.depth+plan.finance.flexible,plan.purse);
  const offer=(market,remaining)=>liveOffer(market,buyer,players.other,players,[],remaining,new Set(),450,false);
  assert.equal(offer(restored,["star"]),offer(boards,["star"]));
  plan.commitment="Unrestricted";
  plan.limit=buyer.remainingPurse;
  assert.equal(offer(restored,["star"]),0);
  assert(offer(restored,[])>0,"release the hold after the preferred lot leaves the market");
}
// A rare unrestricted signing remains possible above 40 Cr. The lower
// commitment levels must each keep a different amount unspent.
for (let i=0;i<100;i++) {
  const purse=4000+25*i;
  const buyer={...teams.KKR,remainingPurse:purse,dna:{...teams.KKR.dna,commitmentToTargets:80}};
  const limits=[];
  for(const [roll,tier] of [[0.1,"Unrestricted"],[0.55,"All-out"],[0.86,"Aggressive"]]){
    // Fix only the final conviction draw for aggressive cases.
    let calls=0;
    Math.random=()=> ++calls===4 ? roll : 0.1;
    const plan=buildBoards({KKR:buyer},players,["star"],true).KKR;
    assert.equal(plan.commitment,tier);
    limits.push(recruitmentValue(plan,buyer,star,players,new Set(),0));
  }
  assert.equal(limits[0],purse);
  assert(limits[1]>=purse*.7 && limits[1]<=purse*.9);
  assert(limits[2]>=purse*.5 && limits[2]<=purse*.7);
}
Math.random=rand;
// Identical observations, different staff quality. All teams share the same market.
{
  const contracts=Object.fromEntries(["KKR","RCB"].map((teamId,i)=>[teamId,{
    teamId,status:"contracted",coachingAttributes:{judging_ability:i?20:4,judging_potential:i?20:4}
  }]));
  Math.random=()=>.96;
  const plans=buildBoards(teams,players,["star","other"],true,{contracts});
  Math.random=rand;
  assert.deepEqual(plans.KKR.roleDemand,plans.RCB.roleDemand);
  assert.equal(plans.KKR.assessments.star.sentiment,plans.RCB.assessments.star.sentiment);
  assert(plans.KKR.assessments.star.opinion>plans.RCB.assessments.star.opinion);
  const late={...plans.KKR,commitment:undefined,allOut:undefined,prospects:[],
    needs:[{role:"Spin",first:true,before:0,desired:90,options:["star"],budget:1000}]};
  const missed=new Set(["star"]);
  assert(recruitmentValue(late,teams.KKR,players.other,players,missed,0,1)>
    recruitmentValue(late,teams.KKR,players.other,players,missed,0,0));
}
const winner={...teams.KKR,squad:[...squad,"star"],remainingPurse:0};
const sales=[{playerId:"star",teamId:"KKR",price,lot:1,bids:[{teamId:"KKR",amount:2800},{teamId:"RCB",amount:2775}]}];
const assessment=reviewPlan(boards.KKR,winner,players,sales);
assert.equal(assessment.rows[0].gain,1);
assert.equal(Object.keys(assessment.components).length,6);
assert(assessment.score>reviewPlan(boards.RCB,teams.RCB,players,sales).score);
assert.equal(reviewPlan(boards.RCB,{...teams.RCB,squad:[]},players,sales).grade,"F");
const auction={phase:"completed",saleHistory:sales,recruitment:JSON.parse(JSON.stringify(boards))};
const render=()=>renderToStaticMarkup(React.createElement(Review,{auction,teams:[winner,teams.RCB],players,user:"KKR"}));
assert.equal(render(),"");
tools.useDeveloperToolsEnabled=()=>true;
assert.match(render(),/Spin ace/);
assert.match(render(),/final offer .*27.75 Cr/);
assert(render().includes(assessment.grade));
auction.phase="live";
assert.equal(render(),"");
store.setState({teams,players,userTeamId:"RCB",auction:{...auction,season:2027,currentBid:200,currentPlayer:star,currentHighBidderTeamId:null,biddingHistory:[]}});
store.getState().placeBid("RCB",100);
assert.equal(store.getState().auction.biddingHistory.length,0);
store.getState().placeBid("RCB",200);
store.getState().placeBid("RCB",220);
assert.equal(store.getState().auction.biddingHistory.length,1);
console.log("Verified market goals, KKR/RCB full-purse duel, reserves, grades, developer visibility and bid validation.");

const {priceForSquad,readyForAuction}=require("../lib/logic/auctionRecruitment");
const {youngProspectAuctionStrength}=require("../lib/logic/auctionEngine");
const {canTeamBidOnPlayer}=require("../lib/logic/auctionRules");
const young={...star,id:"young",age:20,role:"Batsman",currentBatting:70,currentBowling:20,potentialBatting:97,potentialBowling:30,nationality:"Overseas",basePrice:50};
const local={...young,id:"local",nationality:"Indian"};
const squadTeam={...teams.KKR,totalPurse:13000};
assert(readyForAuction(young)); // Listed, but the AI must still justify the overseas place.
assert(readyForAuction(local));
assert.equal(youngProspectAuctionStrength(young),0);
assert(youngProspectAuctionStrength(local)>0);
assert(canTeamBidOnPlayer(squadTeam,young,players,false).canBid);
assert.equal(priceForSquad(1800,squadTeam,young,players,[]),0);
assert(!canAIBidAtAmount(squadTeam,young,50,young.id,{...players,young},ctx));
assert(readyForAuction({...young,currentBatting:80}));
assert(priceForSquad(1800,squadTeam,{...young,currentBatting:76},players,[])<=75);
const quick={...star,id:"quick",age:30,role:"Pace Bowler",currentBowling:82,powerplayBowling:50,deathBowling:52,basePrice:150};
const openTeam={...squadTeam,squad:[]};
const market={...players,quick,backup:{...quick,id:"backup"}};
const competitive=priceForSquad(1500,openTeam,quick,market,["backup"]);
assert(competitive<500);
// An explicit commitment must survive the replacement-cost discount. The
// legal purse and squad reserve are enforced by the caller and bid rules.
assert.equal(priceForSquad(1500,openTeam,quick,market,["backup"],[],undefined,true),1500);
assert(competitive<priceForSquad(1500,openTeam,quick,market,["backup"],["backup"]));
assert.equal(priceForSquad(1500,openTeam,{...quick,deathBowling:65},market,["backup"]),1500);
// Same player, different auction assessments and live squad constraints.
{
const hot={sentiment:2,opinion:2,projection:83};
const cold={sentiment:-2,opinion:-2,projection:81};
const price=(report,team=openTeam,unavailable=[],limit=1500)=>
  priceForSquad(limit,team,quick,market,["backup"],unavailable,report);
assert(price(cold)<competitive);
assert(price(hot)>competitive);
// Maximum conviction can already exhaust the original valuation with one backup.
const warm={...hot,opinion:0};
assert(price(warm,openTeam,["backup"])>price(warm));
assert.equal(price(hot,openTeam,["backup"]),1500);
assert(price(hot,openTeam,[],275)<=275);
const coveredTeam={...openTeam,squad:["backup","second"]};
market.second={...quick,id:"second"};
assert(price(hot,coveredTeam)<price(hot));
assert.equal(price(JSON.parse(JSON.stringify(hot))),price(hot));
}
console.log("Verified overseas readiness, manual bids, domestic potential, pace alternatives and scarcity.");

// A supplementary acquisition must be affordable and visible in the same ledger.
const {ensureMinimumSquadSizes}=require("../lib/store/gameStore");
const {findRTMEligibleTeam}=require("../lib/logic/auctionRules");
const reservePlayer={...quick,id:"reserve",basePrice:100,currentTeamId:null,isRetained:false,
  nationality:"Indian",isCapped:true,iplHistory:[{season:"2027",teamId:"KKR"}]};
const pool={reserve:reservePlayer};
const short={...teams.KKR,squad:[],minSquadSize:1,remainingPurse:20,spentAmount:0};
const ledger={allPlayerIds:["reserve"],soldPlayerIds:[],unsoldPlayerIds:["reserve"],saleHistory:[]};
ensureMinimumSquadSizes({KKR:short},pool,ledger);
assert.deepEqual(short.squad,[]);
assert.equal(short.remainingPurse,20);
short.remainingPurse=100;
ensureMinimumSquadSizes({KKR:short},pool,ledger);
ensureMinimumSquadSizes({KKR:short},pool,ledger);
assert.deepEqual(ledger.soldPlayerIds,["reserve"]);
assert.deepEqual(ledger.unsoldPlayerIds,[]);
assert.equal(ledger.saleHistory.length,1);
assert.equal(ledger.saleHistory[0].price,short.spentAmount);
assert.equal(short.remainingPurse,0);
const retainedPlayers=squad.slice(0,5);
const club={...teams.KKR,squad:retainedPlayers,retainedPlayers,rtmCardsTotal:1,rtmCardsUsed:0};
const protectedPool=Object.fromEntries(retainedPlayers.map(id=>[id,{...players[id],isCapped:true}]));
assert.equal(findRTMEligibleTeam(reservePlayer,{KKR:club},"MI",100,2028,protectedPool),null);
assert.equal(findRTMEligibleTeam({...reservePlayer,isCapped:false},{KKR:club},"MI",100,2028,protectedPool),"KKR");
console.log("Verified supplemental sales, affordability and combined retention/RTM limits.");
