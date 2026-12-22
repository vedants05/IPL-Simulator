// node scripts/runCalibration.cjs calibration/auctionMarketVerification.cjs
const assert = require("node:assert/strict");
const { auctionDraw, auctionSeed } = require("../lib/logic/auctionRandom");
const { registerAuctionPlayers, registrationPrice } = require("../lib/logic/playerBasePrice");
const { getNextBidAmount, roundDownToLegalBid, buildAuctionSets, canTeamAffordBid } = require("../lib/logic/auctionRules");
const { buildBoards, displacedTarget, priorityStillUseful } = require("../lib/logic/auctionRecruitment");
const { priceAuctionLot } = require("../lib/logic/auctionPricing");
const { canAIBidAtAmount, getLotValuation, previewTeamValuation, resetAuctionQuirks, pickBiddingTeam } = require("../lib/logic/auctionEngine");
const data = require("./results/league-realism-input.json");
const players = Object.fromEntries(data.players.map(p => [p.id, p]));
const year = 2027;
const seed = auctionSeed("auction-test", year);
const json = x => JSON.parse(JSON.stringify(x));
const domestic = data.players.filter(p => p.nationality === "Indian");
const squad = domestic.filter(p => p.currentBatting >= 78 && ["Batsman","WK-Batsman"].includes(p.role))
  .sort((a,b)=>Number(b.role==="WK-Batsman")-Number(a.role==="WK-Batsman")).slice(0,10)
  .concat(domestic.filter(p => p.role === "Pace Bowler" && p.currentBowling >= 74).slice(0,8)).map(p=>p.id);
assert.equal(squad.length,18);
function candidate(id, bowling, extra={}) {
  return players[id] = {
    ...data.players.find(p => p.role === "Spin Bowler"),
    id, name:id, role:"Spin Bowler", currentTeamId:null, nationality:"Indian",
    basePrice:125, age:26, currentBowling:bowling, potentialBowling:bowling+2,
    currentBatting:28, potentialBatting:35, isCapped:true, iplHistory:[],
    isRetained:false, isIplRetired:false, reputation:7, ...extra,
  };
}
const star = candidate("star",90,{iplStats:{matches:10},t20iStats:{matches:12}});
const backup = candidate("backup",73);
const similar = candidate("similar",89);
const elite = candidate("elite",96);
const cheap = candidate("cheap",68,{basePrice:30,isCapped:false});
const ids = [star,backup,similar,elite,cheap].map(p=>p.id);
const teams = Object.fromEntries(["RCB","KKR"].map((id,i)=>[id,{
  ...data.teams[i], id, squad, minSquadSize:18, maxSquadSize:25, totalPurse:13000,
  remainingPurse:2700+i*100, overseasPlayersCurrent:0, overseasPlayersMax:8,
}]));
const club=teams.RCB;

// A high-reputation 77 must not crowd a stronger current player out of
// the first rebuild set just because their reputation multipliers differ.
const rebuildPool = Array.from({length:14}, (_,i) => ({
  ...backup, id:"rebuild-"+i, reputation:7, currentBowling:i===13 ? 80 : 77,
  potentialBowling:80, auctionRating:77,
}));
const rebuildSets = buildAuctionSets(rebuildPool,false,seed,true);
assert(rebuildSets[0].playerIds.includes("rebuild-13"));
assert.equal(new Set(rebuildSets.flatMap(s=>s.playerIds)).size,rebuildPool.length);
const marqueePool = Array.from({length:35}, (_,i) => ({
  ...rebuildPool[0], id:"marquee-test-"+i, currentBowling:i<30 ? 85 : 80,
}));
const marqueeSets = buildAuctionSets(marqueePool,false,seed,true);
assert.equal(marqueeSets[0].id,"marquee");
assert.deepEqual(new Set(marqueeSets[0].playerIds),new Set(marqueePool.slice(0,30).map(p=>p.id)));
assert.deepEqual(marqueeSets.slice(1).flatMap(s=>s.playerIds).sort(),marqueePool.slice(30).map(p=>p.id));

// Every reachable bid must be reported exactly, including when crossing 195 and 485.
for (const base of [30,40,50,75,100,125,150,200]) {
  let bid = base;
  for (let requested=base;requested<=6000;requested++) {
    if (getNextBidAmount(bid)<=requested) bid=getNextBidAmount(bid);
    assert.equal(roundDownToLegalBid(base,requested),bid);
  }
}
assert.equal(roundDownToLegalBid(125,135),135);
assert.equal(roundDownToLegalBid(125,200),195);
assert.equal(roundDownToLegalBid(125,206),205);

// Identical public records always produce the same reserve, independent of
// identity, save, season, hidden skill and registration order.
const prospect = {...cheap,age:21,reputation:4,iplStats:{matches:0},t20iStats:{matches:0},careerStats:undefined};
const regular = {...star,careerStats:undefined,careerState:undefined};
const veteran = {...regular,nationality:"Overseas",age:37,reputation:9,
  iplStats:{matches:124},t20iStats:{matches:59},isT20IRetired:true};
const active = {...regular,iplHistory:[{teamId:"GT",season:"2026",price:1400,seasonStats:{matches:14,wickets:20,runs:60}}]};
const benched = {...active,iplHistory:[{...active.iplHistory[0],seasonStats:{matches:0,runs:0,wickets:0}}]};
const saved = registerAuctionPlayers({regular,prospect,veteran},year);
const loaded = json(saved);
loaded.regular.reputation = 1;
loaded.veteran.basePrice = 125; // Keep prices already advertised in a live save.
assert.deepEqual(registerAuctionPlayers(loaded,year),loaded);
assert.equal(registerAuctionPlayers(loaded,year+1).veteran.basePrice,200);
assert.equal(registerAuctionPlayers(loaded,year+1,new Set(["veteran"])).veteran.basePrice,150);
assert.equal(registrationPrice({...veteran,iplStats:{matches:0}},year),200);
assert.equal(registrationPrice({...veteran,t20iStats:undefined},year),200);
assert.equal(registrationPrice({...veteran,careerState:{unsoldAuctionStreak:1}},year),150);
assert.equal(registrationPrice({...veteran,careerState:{unsoldAuctionStreak:2}},year),100);
assert.equal(registrationPrice({...veteran,careerState:{unsoldAuctionStreak:3}},year),75);
assert.equal(registrationPrice(prospect,year),30);
assert.equal(registrationPrice({...prospect,isCapped:true},year),75);
assert.equal(registrationPrice(active,year),200);
assert.ok(registrationPrice(benched,year)<registrationPrice(active,year));
assert.ok(registrationPrice(regular,year)<registrationPrice(benched,year));
assert.equal(registrationPrice({...active,careerState:{unsoldAuctionStreak:1}},year),200);
assert.equal(registrationPrice({...veteran,iplHistory:[{season:"2026",teamId:"UNSOLD",price:0}]},year),200);
for (const profile of [regular,prospect,veteran,active,benched]) {
  const expected = registrationPrice(profile,year);
  const renamed = {...profile,id:"another-player",name:"Another player",potentialBowling:99,currentBowling:68,auctionRating:15};
  assert.equal(registrationPrice(renamed,year),expected);
  assert.equal(registrationPrice({...renamed,iplHistory:profile.iplHistory.map(h=>({...h,season:"2027"}))},year+1),expected);
  const batch = registerAuctionPlayers({renamed,profile},year);
  assert.equal(batch.renamed.basePrice,expected);
  assert.equal(batch.profile.basePrice,expected);
}

const originalRandom=Math.random;
Math.random=()=>{throw Error("A seeded decision drew ambient random state")};
try {
  const order = (channel) => buildAuctionSets(ids.map(id=>players[id]),false,channel).flatMap(s=>s.playerIds);
  const boards = buildBoards(teams,players,ids,true,undefined,seed);
  const original=json(boards);
  const firstOrder=order(seed);
  assert.equal(new Set(firstOrder).size,ids.length);
  for(let i=0;i<40;i++) auctionDraw(seed,"independent-preview",i);
  assert.deepEqual(order(seed),firstOrder);
  assert.deepEqual(json(buildBoards(teams,players,ids,true,undefined,seed)),original);
  const different=Array.from({length:20},(_,i)=>seed+"/"+i);
  assert(different.some(s=>order(s).join()!==firstOrder.join()));
  assert.deepEqual(json(boards),original);
  const changed=buildBoards(teams,players,ids,true,undefined,different[0]);
  assert.notDeepEqual(changed.RCB.assessments,boards.RCB.assessments);
  assert.deepEqual(order(seed),firstOrder);
  const decide=(b,p=star,t=club,rest=ids.filter(id=>id!==p.id),mini=true)=>{
    return priceAuctionLot(b,t,p,{...players,[p.id]:p},{
      soldPlayerIds:[],remainingPlayerIds:rest,auctionType:mini?"mini":"mega",totalLots:ids.length,currentLotIndex:0,
    },65,1);
  };
  // The same secondary skill is worth less when the bowler is rarely used.
  const neutral=json(boards);
  Object.assign(neutral.RCB,{needs:[],prospects:[],allOut:undefined,specialistTarget:undefined,commitment:undefined});
  const developing={...club,squad:squad.slice(0,14)};
  const dualPlayer={...backup,role:"All-Rounder",currentBatting:78,currentBowling:73,bowlingUsage:"regular"};
  const regular=decide(neutral,dualPlayer,developing,[]).willingness;
  const partTime=decide(neutral,{...dualPlayer,bowlingUsage:"part_time"},developing,[]).willingness;
  assert(regular>partTime && regular<partTime*1.15,JSON.stringify({regular,partTime}));
  const localQuick={...backup,role:"Pace Bowler",currentBowling:80,age:30,powerplayBowling:50,deathBowling:50};
  const lone=decide(neutral,localQuick,{...developing,squad:squad.slice(0,10)},[]);
  const foreign=decide(neutral,{...localQuick,nationality:"Overseas"},{...developing,squad:squad.slice(0,10)},[]);
  assert(lone.willingness>=foreign.willingness,"no domestic pace discount without alternatives");

  const first=decide(boards,star,club,[]);
  assert(first.ceiling>=star.basePrice,JSON.stringify({first,limit:boards.RCB.limit,commitment:boards.RCB.commitment}));
  assert.deepEqual(first,decide(json(boards),star,club,[]));
  assert.deepEqual(first,decide(boards,{...star,name:"Entirely different name"},club,[]));
  const privateChange=json(boards);
  Object.assign(privateChange.KKR,{allOut:"star",specialistTarget:"star",needs:[],prospects:[],assessments:{}});
  assert.deepEqual(first,decide(privateChange,star,club,[]));
  assert.equal(decide(boards,star,{...club,remainingPurse:99}).ceiling,0);
  assert.equal(decide(boards,star,{...club,maxSquadSize:squad.length}).ceiling,0);
  assert.equal(priceAuctionLot(boards,club,star,players,{soldPlayerIds:[],remainingPlayerIds:ids,auctionType:"mini"},65,0).ceiling,0);

  const target=json(boards);
  const b=target.RCB;
  Object.assign(b,{allOut:star.id,specialistTarget:star.id,commitment:"All-out",limit:2000});
  const last={...club,maxSquadSize:squad.length+1};
  const reserve=displacedTarget(b,last,squad.map(id=>players[id]),backup,players,new Set(["star"]),2500);
  assert.equal(reserve,"star");
  assert.equal(decide(target,backup,last,["star"]).reason,"waiting");
  assert.notEqual(decide(target,backup,last,[]).reason,"waiting");
  assert.notEqual(decide(target,elite,last,["star"]).reason,"waiting");
  const osStar={...star,nationality:"Overseas"},osBackup={...backup,nationality:"Overseas"};
  const roster={...players,star:osStar,backup:osBackup};
  const finalOs={...club,overseasPlayersCurrent:7};
  assert.equal(displacedTarget(b,finalOs,squad.map(id=>players[id]),osBackup,roster,new Set(["star"]),2500),"star");
  assert.equal(displacedTarget(b,finalOs,squad.map(id=>players[id]),backup,roster,new Set(["star"]),2500),undefined);
  assert.equal(displacedTarget(b,finalOs,squad.map(id=>players[id]),osBackup,roster,new Set(["star"]),50),undefined);
  const dual={...b, specialistTarget:undefined, prospects:[], needs:[
    {role:"Spin",first:true,desired:88,options:["star"]},
    {role:"Finishing",first:true,desired:90,options:["star"]},
  ]};
  assert(priorityStillUseful(dual,[elite],star),"a single signing still leaves the second job open");
  assert(!priorityStillUseful(dual,[elite,{...elite,id:"finisher",isFinisher:true,currentBatting:92}],star));
  assert(!priorityStillUseful({...dual,needs:dual.needs.slice(0,1)},[elite],star));
  const early=decide(target,star,club,[similar.id,elite.id]);
  const late=decide(target,star,club,[]);
  assert(early.alternatives>late.alternatives);
  assert(late.ceiling>=early.ceiling);
  const built={...club,squad:squad.slice(0,14),remainingPurse:275};
  const mega=buildBoards({RCB:built},players,ids,false,undefined,seed);
  assert(decide(mega,star,built,[],false).ceiling<=125);

  // In a mega rebuild the same role becomes more valuable if early
  // purchases cost less than expected. A full squad still cannot bid.
  const core = { ...club, squad:squad.slice(0,10), remainingPurse:2600 };
  const savedFunds = { ...core, remainingPurse:5200 };
  const rebuildingQuick = {...backup,currentBowling:79,basePrice:75};
  const standard = decide(neutral,rebuildingQuick,core,[],false);
  const surplus = decide(neutral,rebuildingQuick,savedFunds,[],false);
  assert(surplus.willingness > standard.willingness,JSON.stringify({standard,surplus}));
  assert(surplus.ceiling <= savedFunds.remainingPurse - 7*50);
  assert.equal(decide(neutral,rebuildingQuick,{...savedFunds,maxSquadSize:10},[],false).ceiling,0);

  // There are enough physical places and cash to buy a reserve today.
  // A preferred squad of 24 should not make every one of those slots unaffordable.
  const reservePacer=candidate("cover",74,{role:"Pace Bowler",age:22,basePrice:30});
  const thin={...club,remainingPurse:190};
  const rebuilding=buildBoards({RCB:thin},players,[reservePacer.id],false,undefined,seed);
  const board=rebuilding.RCB;
  Object.assign(board,{allOut:undefined,specialistTarget:undefined,needs:[],prospects:[]});
  board.finance.preferredSize=24;
  Object.assign(board.assessments.cover,{opinion:2,sentiment:1});
  const firstBackup=decide(rebuilding,reservePacer,thin,[],false);
  assert(firstBackup.willingness>=30 && firstBackup.ceiling>=30,JSON.stringify(firstBackup));

  const reserves=Object.fromEntries(squad.map(id=>[id,{...players[id],currentBatting:70}]));
  assert(!canTeamAffordBid(thin,30,reserves,"accelerated-5-plus-5",reservePacer));
  assert(canTeamAffordBid(thin,30,reserves,"planned",reservePacer),"unattainable quality must not block physical cover");
  const shortAttack={...thin,remainingPurse:65,squad:squad.slice(0,14),minSquadSize:14};
  assert(!canTeamAffordBid(shortAttack,30,reserves,"planned",{...cheap,role:"Batsman"}),"keep the fifth bowler's place funded");
  assert(canTeamAffordBid(shortAttack,30,reserves,"planned",reservePacer));
  assert(!canTeamAffordBid({...thin,squad:squad.slice(0,13)},30,reserves,"planned",reservePacer));
  const existing={...board.assessments.cover};
  const below=decide(rebuilding,reservePacer,{...thin,squad:squad.slice(0,14),minSquadSize:14},[],false);
  assert(below.willingness>firstBackup.willingness,"an uncovered attack is a higher priority");
  assert.deepEqual(board.assessments.cover,existing);

  const ctx={remainingPlayerIds:[],soldPlayerIds:[],currentLotIndex:0,totalLots:ids.length,auctionType:"mini",recruitment:boards,unsold:[]};
  const limit = getLotValuation(star.id,club,star,players,ctx);
  assert.equal(previewTeamValuation(club,star,players,ctx).base,limit);
  resetAuctionQuirks();
  assert.equal(getLotValuation(star.id,club,star,players,json(ctx)),limit);
  assert.equal(canAIBidAtAmount(club,star,limit+1,star.id,players,ctx),false);
  // No planned opening bid: an eligible 80 can still be bought at reserve.
  // The fallback cannot chase a counteroffer or relax the squad rules.
  const bargain = {...backup,id:"bargain",role:"Pace Bowler",age:36,currentBowling:80,potentialBowling:80,basePrice:200};
  const bargainPlayers = {...players,bargain};
  const bargainClub = {...club,remainingPurse:210};
  const open = (team,player,amount=200) => {
    resetAuctionQuirks();
    return canAIBidAtAmount(team,player,amount,player.id,bargainPlayers,ctx);
  };
  assert(open(bargainClub,bargain));
  assert.equal(getLotValuation(bargain.id,bargainClub,bargain,bargainPlayers,ctx),0);
  assert(!open(bargainClub,bargain,210));
  assert(!open({...bargainClub,remainingPurse:199},bargain));
  assert(!open({...bargainClub,maxSquadSize:squad.length},bargain));
  const overseas = {...bargain,nationality:"Overseas"};
  assert(open(bargainClub,overseas));
  assert(!open({...bargainClub,overseasPlayersCurrent:8},overseas));
  const imports = Array.from({length:4},(_,i)=>"import-"+i);
  for (const id of imports) bargainPlayers[id]={...overseas,id,currentBowling:84,potentialBowling:84};
  const covered = {...bargainClub,overseasPlayersCurrent:4,squad:[...squad,...imports]};
  assert(!open(covered,overseas));
  assert(open(covered,bargain));
  function runLot(buyers) {
    resetAuctionQuirks();
    let high, next=star.basePrice;
    const bids=[];
    while (true) {
      const eligible=buyers.filter(t=>t.id!==high && canAIBidAtAmount(t,star,next,star.id,players,ctx));
      if (!eligible.length) break;
      high=pickBiddingTeam(eligible,star,star.id,players,ctx,next).id;
      bids.push([high,next]);
      next=getNextBidAmount(next);
      assert(bids.length<300);
    }
    return bids;
  }
  assert.deepEqual(runLot([{...club,remainingPurse:99}]),[]);
  assert.deepEqual(runLot([club]),[[club.id,star.basePrice]]);
  const contest=runLot(Object.values(teams));
  assert(contest.length>=2);
  assert.deepEqual(runLot(Object.values(teams)),contest);
  assert.deepEqual(json(boards),original);
} finally {Math.random=originalRandom;}
console.log("Verified registration, legal increments, independent seeded decisions, coverage, priority switches, budget, replay and genuine bidding.");
