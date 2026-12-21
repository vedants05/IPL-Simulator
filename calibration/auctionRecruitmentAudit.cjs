// node scripts/runCalibration.cjs calibration/auctionRecruitmentAudit.cjs
// AUCTION_YEARS rolls forward through retention and auctions without simulating matches.
// RUNS controls sample size. Prefer local opening snapshots, with the checked-in
// league fixture as a fallback. Compare only results using the same input.
const fs = require("node:fs");
const path = require("node:path");
const snapshot = name => path.join(__dirname,"../tmp",name+".json");
const local = fs.existsSync(snapshot("trade-opening-roster")) && fs.existsSync(snapshot("mi-staff-verification"));
const assert = require("node:assert/strict");
const Module = require("node:module");
const load = Module._load;
let seed = 1;
function random(){return (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296}
Math.random = random;
// finance-v1 created a save ID after choosing nine CPU squad sizes. The game
// now keys those choices by save ID instead. Preserve the original ID and
// future random stream for each paired index, independent of worker count.
function openingSeed(index) {
  seed=1234567+99991*index;
  for(let i=0;i<9;i++) random();
}
Module._load = function(id,...args){
  if(id==="uuid") return {v4:()=> "auction-"+seed};
  if(id.includes("storage/gameStateStorage")) return {gameStatePersistStorage:{getItem:async()=>null,setItem:async()=>{},removeItem:async()=>{}}};
  return load.call(this,id,...args);
};
const {withOpeningRoster,mapRowsToPlayers}=require("../lib/supabase/fetchPlayers");
const {fetchTeamsFromSupabase}=require("../lib/supabase/fetchTeams");
const {useGameStore:store}=require("../lib/store/gameStore");
const engine=require("../lib/logic/auctionEngine");
const get=store.getState;
const pricing=require("../lib/logic/auctionPricing");
// Isolate price and slot protection on the same seeded boards and order.
// These switches live only in the detached Node audit.
const recruitment=require("../lib/logic/auctionRecruitment");
const mode=process.env.AUDIT_MODE;
if(mode==="no-slots") recruitment.displacedTarget=()=>undefined;
function legacyOffer(boards,team,p,players,ctx) {
  if(mode==="legacy-with-slots"){
    const squad=team.squad.map(id=>players[id]);
    const funds=team.remainingPurse-Math.max(0,team.minSquadSize-squad.length-1)*50;
    const pool=ctx.remainingPlayerIds.filter(id=>{
      const q=players[id];
      return q && !q.currentTeamId && id!==p.id && q.basePrice<=funds &&
        canTeamBidOnPlayer(team,q).canBid && recruitment.readyForAuction(q);
    });
    const target=recruitment.displacedTarget(boards[team.id],team,squad,p,players,new Set(pool),funds);
    if(target) return {reason:"waiting",ceiling:0,target};
  }
  return {reason:"legacy",ceiling:engine.legacyLotValuation(team,p,players,ctx)};
}
const originalOffer=["legacy-offer","legacy-with-slots"].includes(mode) ? legacyOffer : pricing.priceAuctionLot;
const {getNextBidAmount,roundDownToLegalBid,canTeamAffordBid,canTeamBidOnPlayer}=require("../lib/logic/auctionRules");
const {getRawAuctionRating}=require("../lib/logic/auctionMarket");
let decisions=[],monitor;
store.subscribe(state=>{
  const a=state.auction;
  if (monitor && !monitor.open && a?.phase==="live" && a.recruitment) {
    monitor.open={ids:[...a.allPlayerIds],sets:a.sets.flatMap(s=>s.playerIds),players:state.players};
  }
});
// Observe every call by the real automatic workflow. Do not infer complete
// bid ladders from storage, which deliberately compacts long bid histories.
const canBid=engine.canAIBidAtAmount, chooseBidder=engine.pickBiddingTeam;
engine.canAIBidAtAmount=(...args)=>{
  const allowed=canBid(...args);
  if(!monitor) return allowed;
  const [team,p,next,,players,ctx]=args;
  const key=ctx.isAcceleratedPhase?"recall":"regular";
  monitor[key].add(p.id);
  const plan=ctx.recruitment?.[team.id];
  const ref=team.id+"/"+p.id;
  const offer=monitor.offers.get(ref);
  if(!allowed && offer?.role==="starter" && offer.ceiling<next) monitor.passed.set(ref,offer);
  else monitor.passed.delete(ref);
  if (plan && (plan.allOut===p.id || plan.specialistTarget===p.id || plan.needs[0]?.options[0]===p.id)) {
    const valid=canTeamBidOnPlayer(team,p);
    const reason=allowed ? "eligible" : !valid.canBid ?
      team.squad.length>=team.maxSquadSize ? "squad full" : "overseas full" :
      team.remainingPurse<next ? "purse" :
      !canTeamAffordBid(team,next,players,ctx.recruitment?.[team.id]?.marketSeed?"planned":"accelerated-5-plus-5",p) ? "reserve" :
      (monitor.offers.get(team.id+"/"+p.id)?.ceiling ?? 0)>=next ? "composition" :
      monitor.offers.get(team.id+"/"+p.id)?.reason ?? "composition";
    const id=team.id+"/"+p.id, previous=monitor.constraints[id];
    if (!previous || previous[0]!==key || previous[2]==="eligible")
      monitor.constraints[id]=[key,next,reason,team.remainingPurse,team.overseasPlayersCurrent,team.squad.length];
  }
  return allowed;
};
engine.pickBiddingTeam=(...args)=>{
  const team=chooseBidder(...args);
  if(monitor && team){
    const [,p,,players,ctx,amount]=args;
    const key=(ctx.isAcceleratedPhase?"a/":"r/")+p.id, last=monitor.last.get(key);
    if (amount!==(last?getNextBidAmount(last.amount):p.basePrice) || team.id===last?.team ||
        !canTeamBidOnPlayer(team,p).canBid || !canTeamAffordBid(team,amount,players,ctx.recruitment?.[team.id]?.marketSeed?"planned":"accelerated-5-plus-5",p))
      monitor.violations.push("invalid bid "+key+" "+team.id+" "+amount);
    monitor.last.set(key,{team:team.id,amount});
    monitor.bids++;
  }
  return team;
};
pricing.priceAuctionLot=(...args)=>{
  const [boards,team,p]=args;
  let breakdown;
  if(process.env.TRACE_PLAYER===p.id) args[7]=details=>{breakdown=details};
  const d=originalOffer(...args);
  if(process.env.TRACE_PLAYER===p.id) process.stderr.write(JSON.stringify({player:p.id,team:team.id,decision:d,breakdown})+"\n");
  if(monitor) monitor.offers.set(team.id+"/"+p.id,d);
  if(d.opportunity || d.reason==="waiting" || boards[team.id].allOut===p.id || d.ceiling>=1000)
    decisions.push([team.id,p.id,d.reason,d.ceiling,d.willingness,d.role,d.hold,d.target,team.squad.length,team.overseasPlayersCurrent,d.alternatives,d.opportunity,team.remainingPurse]);
  return d;
};
async function run(){
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  const teams=await fetchTeamsFromSupabase();
  const base = local ? require(snapshot("trade-opening-roster")) : require("./results/league-realism-input.json").players;
  const staff = local ? require(snapshot("mi-staff-verification")) : {members:[],assignments:[]};
  const reviewed = mapRowsToPlayers(require("../lib/data/auction2027ReviewedPlayers.json").map(p=>p.row));
  const roster = withOpeningRoster([...new Map([...base,...reviewed].map(p=>[p.id,p])).values()]);
  function checkRatings(players) {
    assert(!players["daryl-mitchell"]);
    assert(!Object.values(players).some(p=>p.name==="Daryl Mitchell"));
    if (!local) return;
    const p=players["rachin-ravindra"];
    assert.deepEqual([players["uday-saharan"].currentBatting,players["uday-saharan"].potentialBatting],[73,85]);
    assert.deepEqual([p.currentBatting,p.potentialBatting,p.currentBowling,p.potentialBowling,players["ben-stokes"].captaincy],[78,88,73,78,92]);
  }
  checkRatings(Object.fromEntries(roster.map(p=>[p.id,p])));
  global.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
  global.window={localStorage,setTimeout};
  global.fetch=async url=>Response.json({"/api/players":roster,"/api/teams":teams,"/api/staff":staff}[url]);
  if (process.env.RESERVE_REPORT) {
    openingSeed(0);
    await get().initNewGame("GT");
    get().confirmRetentions();
    const {auction,players}=get();
    return require("./auctionReserveDistribution.cjs")(auction.allPlayerIds.map(id=>players[id]),auction.season);
  }
  if (process.env.AUCTION_REPLAY === "1") {
    openingSeed(0);
    await get().initNewGame("GT");
    get().confirmRetentions();
    return require("./auctionPlaybackChecks.cjs")(store);
  }
  if(process.env.BOARDS){
    openingSeed(0);
    await get().initNewGame("GT");
    get().confirmRetentions();
    const {auction,teams,players}=get();
    const initial=get();
    const replay=new Set((process.env.REPLAY_BOARDS||"").split(",").filter(Boolean).map(Number));
    const {buildBoards}=require("../lib/logic/auctionRecruitment");
    const tracked=auction.allPlayerIds.filter(id=>["Sonny Baker","Nahid Rana","Avesh Khan","Ollie Peake"].includes(players[id].name));
    for(let i=0;i<Number(process.env.BOARDS);i++){
      if(replay.size && !replay.has(i)) continue;
      seed=1234567+i*99991;
      engine.resetAuctionQuirks();
      const boards=buildBoards(teams,players,auction.allPlayerIds,true,initial.careerStaff,"board-test/"+i);
      const plans=Object.values(boards);
      if(replay.size){
        store.setState({...initial,auction:{...auction,recruitment:boards}});
        get().startAuction();
        await get().skipAllAuction();
        assert.equal(get().auction.phase,"completed");
        for(const sale of get().auction.saleHistory.filter(s=>tracked.includes(s.playerId))){
          console.log(JSON.stringify({i,name:players[sale.playerId].name,price:sale.price,winner:sale.teamId,
            bids:Object.fromEntries([...sale.bids].sort((a,b)=>a.amount-b.amount).map(b=>[b.teamId,b.amount]))}));
        }
      }
      if(!i) {
        const saved=JSON.parse(JSON.stringify(boards));
        for(const [team,plan] of Object.entries(boards)){
          for(const id of tracked){
            const report=plan.assessments[id];
            if(!report) continue;
            const restored=saved[team].assessments[id];
            for(const key of ["sentiment","opinion","projection","specialty","alternatives","bid"])
              assert.equal(restored[key],report[key]);
            if(report.bid) assert(report.bid<=plan.purse-plan.reserve && plan.specialistTarget===id);
          }
        }
      }
      for(const id of tracked){
        const reports=plans.map(b=>b.assessments[id]).filter(Boolean);
        assert(new Set(reports.map(r=>r.sentiment)).size<=1);
        console.log(JSON.stringify([i,players[id].name,reports[0]?.specialty,reports.map(r=>r.bid).filter(Boolean).sort((a,b)=>b-a)]));
      }
    }
    return;
  }
  if(process.env.TAIL) throw Error("The old price-bound shortcut is invalid. Use unselected RUNS.");
  const seasonRunner=process.env.MATCHES==="1" ? require("./consecutiveMegaCareers.cjs").runSeason : null;
  for(let i=0;i<Number(process.env.RUNS||30);i++){
    const index = i + Number(process.env.OFFSET || 0);
    const seedIndex=index+Number(process.env.SEED_OFFSET || 0);
    openingSeed(seedIndex);
    engine.resetAuctionQuirks();
    await get().initNewGame("GT");
    for(let year=0;year<Number(process.env.AUCTION_YEARS||1);year++){
      if (!year && local) {
        const expected = {CSK:"ruturaj-gaikwad", DC:"kl-rahul", GT:"shubman-gill", LSG:"nicholas-pooran",
          MI:"rohit-sharma", PBKS:"shreyas-iyer", RR:"riyan-parag", RCB:"rajat-patidar", SRH:"pat-cummins"};
        for (const [id, captain] of Object.entries(expected)) assert.equal(get().teams[id].captainContinuityId, captain);
      }
      decisions=[];
      monitor={open:null,regular:new Set(),recall:new Set(),last:new Map(),offers:new Map(),passed:new Map(),constraints:{},bids:0,violations:[]};
      const prior=get().players;
      const previous=Object.fromEntries(Object.values(get().teams).map(t=>[t.id,[...t.squad]]));
      if(year) assert(await get().beginNextSeasonRetention());
      assert(await get().completeOffseasonAutomatically());
      const {auction:a,teams:t,players}=get();
      if (!year && a.saleHistory.some(s=>s.playerId==="ben-stokes" && s.teamId==="KKR")) {
        assert.equal(t.KKR.captainContinuityId,"ben-stokes");
        assert.equal(players["ben-stokes"].isOpener,true);
        const state=get();
        const merge=store.persist.getOptions().merge;
        const oldSave={...state,playerMigrationVersion:1,players:{...players,
          "ben-stokes":{...players["ben-stokes"],isOpener:false},
          "sunil-narine":{...players["sunil-narine"],onlyOpensOrBenched:true,hasBattedAt7:false}}};
        const restored=merge(oldSave,state);
        assert.equal(restored.players["ben-stokes"].isOpener,true);
        assert.equal(restored.players["sunil-narine"].onlyOpensOrBenched,false);
        assert.equal(restored.players["sunil-narine"].hasBattedAt7,true);
        const overridden=merge({...oldSave,playerOverrides:{"ben-stokes":{isOpener:false}}},state);
        assert.equal(overridden.players["ben-stokes"].isOpener,false);
        const side = require("../lib/logic/aiLineupSelector").buildAiMatchLineups(t.KKR.squad.map(id=>players[id]),{captainId:"ben-stokes"});
        assert.ok(side.battingFirst.startingXI.slice(0,2).includes("ben-stokes"));
        assert.ok(side.battingFirst.startingXI.slice(0,2).includes("finn-allen"));
        for (const lineup of [side.battingFirst,side.bowlingFirst]) {
          assert.ok(lineup.startingXI.includes("sunil-narine"),JSON.stringify(lineup.startingXI));
        }
        if (side.battingFirst.impactPlayerId)
          assert.notEqual(side.battingFirst.likelyOutgoingPlayerId,"cameron-green");
      }
      if (!year) {
        checkRatings(players);
        if (local) assert.equal(players["fazalhaq-farooqi"].currentBowling,78);
      }
      assert(!players["daryl-mitchell"] && !a.allPlayerIds.includes("daryl-mitchell"));
      const result={i:index,seedIndex,local,decisions,short:[],plans:{},sales:{},reviews:{}};
      const sold=a.saleHistory;
      result.finances={};
      result.retention={};
      result.excluded=[];
      result.selection={};
      result.rotationChanges=[];
      result.passedStarters={};
      const {open,regular,recall}=monitor;
      assert(open);
      result.violations=monitor.violations;
      result.constraints=monitor.constraints;
      result.called={regular:regular.size,recall:recall.size,bids:monitor.bids,listed:open.ids.length,
        notCalled:open.ids.filter(id=>!regular.has(id)),
        retired:open.ids.filter(id=>!a.allPlayerIds.includes(id))};
      result.skills=Object.fromEntries(open.ids.map(id=>[id,getRawAuctionRating(open.players[id])]));
      const check=(valid,reason)=>{if(!valid)result.violations.push(reason)};
      check(a.phase==="completed","phase");
      check(open.sets.length===open.ids.length && new Set(open.sets).size===open.ids.length && open.ids.every(id=>open.sets.includes(id)),"initial pool");
      check(a.soldPlayerIds.length+a.unsoldPlayerIds.length===a.allPlayerIds.length && new Set([...a.soldPlayerIds,...a.unsoldPlayerIds]).size===a.allPlayerIds.length,"outcomes");
      check(regular.size===open.ids.length && monitor.bids>0,"missing auction calls");
      check(Array.from(recall).every(id=>regular.has(id)),"invalid recall");
      check(result.called.retired.every(id=>get().lastCareerRetirements.some(r=>r.playerId===id)),"unexplained removal");
      check(Object.keys(a.recruitment).length===10,"missing board");
      result.buybacks=[];
      result.returningTargets=0;
      for (const [club,board] of Object.entries(a.recruitment)) {
        result.returningTargets+=board.returningTargets?.length??0;
        const releases=board.releases??{};
        if(a.type==="mega") check(!Object.keys(releases).length,"mega release penalty");
        check(!releases[board.allOut] && !releases[board.specialistTarget],"released primary target");
        for(const sale of sold.filter(s=>s.teamId===club && releases[s.playerId])){
          const {salary,reason}=releases[sale.playerId];
          result.buybacks.push([club,sale.playerId,salary,sale.price,reason]);
          check(!salary || sale.price<=salary*1.15,"buyback above exception limit");
        }
      }
      const auctionSeeds=new Set(Object.values(a.recruitment).map(b=>b.marketSeed));
      check(auctionSeeds.size===1 && !auctionSeeds.has(undefined),"auction seed");
      result.marketSeed=Array.from(auctionSeeds)[0];
      result.rtm=sold.filter(s=>players[s.playerId].iplHistory.some(h=>h.isRtm&&Number(h.season)===a.season)).length;
      result.supplemental=sold.filter(s=>!s.bids.length).length;
      result.registrations={};
      result.reserves={};
      for (const id of open.ids) {
        const p=open.players[id];
        check(p.registrationSeason===a.season,"stale reserve "+p.id);
        result.reserves[id]=p.basePrice;
        const bands=p.isCapped ? [75,100,125,150,200] : [30,40,50];
        check(bands.includes(p.basePrice),"invalid reserve "+id);
        const group=(p.isCapped?"Capped ":"Uncapped ")+p.nationality;
        const band=result.registrations[group]??={};
        band[p.basePrice]=(band[p.basePrice]??0)+1;
      }
      if (!year && local) {
        // Livingstone's IPL retirement releases his 600 lakh CSK contract.
        check(a.recruitment.CSK.purse===3405,"CSK opening purse");
        check(open.players["trent-boult"].basePrice===200,"Boult opening reserve");
        check(Object.values(a.recruitment).reduce((s,b)=>s+b.purse,0)===31340,"opening purse");
        for (const id of ["wanindu-hasaranga","matt-henry","riley-meredith","liam-livingstone"])
          check(!open.ids.includes(id),"unavailable player listed: "+id);
      }
      const ledger=new Set(sold.map(s=>s.playerId));
      check(ledger.size===sold.length && ledger.size===a.soldPlayerIds.length && a.soldPlayerIds.every(id=>ledger.has(id)),"sale ledger");
      const owners=Object.values(t).flatMap(team=>team.squad);
      check(new Set(owners).size===owners.length,"duplicate squad member");
      for(const id of a.unsoldPlayerIds) check(!ledger.has(id)&&!owners.includes(id),"unsold "+id);
      for(const s of sold){
        const p=players[s.playerId];
        check(t[s.teamId].squad.includes(p.id)&&p.currentTeamId===s.teamId,"owner "+p.id);
        check(p.iplHistory.some(h=>Number(h.season)===Number(a.season)&&h.teamId===s.teamId&&h.price===s.price),"contract "+p.id);
        check(s.price>=p.basePrice,"below base "+p.id);
        check(roundDownToLegalBid(p.basePrice,s.price)===s.price,"illegal hammer "+p.id);
        if(s.bids.length) {
          const final=monitor.last.get("a/"+p.id)??monitor.last.get("r/"+p.id);
          check(final?.amount===s.bids[0].amount && final?.team===s.bids[0].teamId && final.amount<=s.price,"lost high bid "+p.id);
        }
      }
      result.details=sold.map(s=>[s.price,players[s.playerId].basePrice,s.playerId]);
      result.sizes=Object.values(t).map(team=>team.squad.length);
      const sum=values=>values.reduce((s,x)=>s+x,0);
      result.economy={season:get().currentSeason,type:a.type,sold:sold.length,
        unsold:open.ids.filter(id=>!ledger.has(id)).length,
        spent:sum(sold.map(s=>s.price)),left:sum(Object.values(t).map(team=>team.remainingPurse)),
        highest:Math.max(0,...sold.map(s=>s.price)),bench:0,xiChange:[],
        premiums:[1000,2000,3000,4000].map(v=>sold.filter(s=>s.price>=v).length)};
      for(const origin of ["Indian","Overseas"]){
        const prices=sold.filter(s=>players[s.playerId].nationality===origin).map(s=>s.price);
        result.economy[origin]=[prices.length,sum(prices)];
      }
      for(const team of Object.values(t)){
        assert(team.remainingPurse>=0 && team.squad.length<=team.maxSquadSize && team.overseasPlayersCurrent<=team.overseasPlayersMax);
        if(team.squad.length<team.minSquadSize) result.short.push(team.id);
        const plan=a.recruitment?.[team.id];
        if(plan){
          const cards=sold.filter(s=>s.teamId===team.id && players[s.playerId].iplHistory.some(h=>h.isRtm && Number(h.season)===a.season)).length;
          check(cards===team.rtmCardsUsed && cards<=team.rtmCardsTotal,"RTM "+team.id);
          const review=require("../lib/logic/auctionRecruitment").reviewPlan(plan,team,players,a.saleHistory);
          (result.batting??={})[team.id]=review.afterXI.ids.map(id=>players[id].currentBatting).sort((a,b)=>b-a);
          result.finances[team.id]={...review.financialReview,opening:plan.purse,
            focus:plan.allOut,commitment:plan.commitment,preferred:plan.finance?.preferredSize,
            balance:review.components.Balance,overseas:team.overseasPlayersCurrent};
          const acquired=review.buys.reduce((v,b)=>v+b.price,0);
          check(plan.purse-acquired===team.remainingPurse,"purse "+team.id);
          check(team.squad.every(id=>plan.openingSquad.includes(id)||ledger.has(id)),"unrecorded "+team.id);
          check(team.squad.filter(id=>players[id].nationality==="Overseas").length===team.overseasPlayersCurrent,"overseas "+team.id);
          result.finances[team.id].squadSize=team.squad.length;
          result.finances[team.id].startOverseas=team.overseasPlayersMax-plan.finance.overseas;
          result.retention[team.id]=[plan.openingSquad.filter(id=>previous[team.id].includes(id)).length,previous[team.id].length];
          result.excluded.push(...review.buys.filter(b=>b.price>=1000&&!review.afterXI.rotation.includes(b.playerId)).map(b=>[team.id,b.playerId,b.price]));
          // Separate a deliberate reserve purchase from a starter who
          // lost his position as subsequent lots changed the combination.
          for (const b of review.buys) {
            const offer=monitor.offers.get(team.id+"/"+b.playerId);
            result.selection[b.playerId]={
              role:offer?.role, rotation:review.afterXI.rotation.includes(b.playerId),
              initial:plan.opportunities?.some(x=>x.id===b.playerId)??false,
            };
          }
          // Pinpoint the lot, if any, that moved a premium signing out of
          // the first team. Do not infer that he was a reserve when purchased.
          const {projectedRotation}=require("../lib/logic/auctionRecruitment");
          for(const high of review.buys.filter(b=>b.price>=1000&&!review.afterXI.rotation.includes(b.playerId))){
            const squad=plan.openingSquad.map(id=>players[id]);
            let before=null;
            for(const added of review.buys){
              squad.push(players[added.playerId]);
              if(squad.length<11 || !squad.some(p=>p.id===high.playerId)) continue;
              const after=projectedRotation(squad);
              if(before?.has(high.playerId) && !after.has(high.playerId))
                result.rotationChanges.push([team.id,high.playerId,added.playerId,added.price,
                  [...after].filter(id=>!before.has(id)).map(id=>[id,recruitment.currentSkill(players[id])]),
                  [...before].filter(id=>!after.has(id)).map(id=>[id,recruitment.currentSkill(players[id])]),
                  monitor.offers.get(team.id+"/"+added.playerId)]);
              before=after;
            }
          }
          // Count affordable missed starts at the time a club stopped bidding.
          // Even winning bids need one further increment to change the winner.
          if(team.remainingPurse>=1000) {
            const affordable=[];
            for(const id of open.ids) {
              const offer=monitor.passed.get(team.id+"/"+id);
              if(!offer) continue;
              const sale=sold.find(s=>s.playerId===id);
              if(sale?.teamId===team.id) continue;
              const cost=sale ? getNextBidAmount(sale.price) : open.players[id].basePrice;
              if(cost<=team.remainingPurse) affordable.push([id,cost,offer.ceiling,offer.reason,sale?.teamId]);
            }
            result.passedStarters[team.id]=affordable;
          }
          result.economy.xiChange.push(review.afterXI.strength-review.beforeXI.strength);
          result.economy.bench+=sold.filter(s=>s.teamId===team.id && s.price>=1000 && !review.afterXI.ids.includes(s.playerId)).length;
          result.plans[team.id]=[plan.allOut,plan.prospects.map(p=>p.id)];
          result.reviews[team.id]=[review.grade,review.rows.length,review.rows.filter(n=>n.gain>=1).length,review.rows.filter(n=>n.gain>0).length,team.squad.includes(plan.allOut),team.remainingPurse];
        }
      }
      for(const id of open.ids){
        const p=open.players[id];
        const sale=a.saleHistory.find(s=>s.playerId===id);
        const key=Object.hasOwn(result.sales,p.name)?p.name+" ("+id+")":p.name;
        result.sales[key]=[sale?.price||0,new Set(sale?.bids.filter(b=>b.amount>=500).map(b=>b.teamId)).size,sale?.teamId,p.age,Math.max(p.potentialBatting,p.potentialBowling)];
        result.sales[key].push(new Set(sale?.bids.map(b=>b.teamId)).size,
          Object.values(a.recruitment).filter(b=>b.allOut===id||b.specialistTarget===id||b.commitment==="Aggressive"&&b.needs[0]?.options[0]===id).length,
          new Set(sale?.bids.filter(b=>b.amount>=1000).map(b=>b.teamId)).size,id,p.role,p.nationality);
      }
      monitor=null;
      if(seasonRunner){
        const season=get().currentSeason;
        const played=seasonRunner(season,"market-"+seedIndex+"-"+season);
        result.champion=played.fixtures.at(-1).winner;
        result.table=played.standings.map(s=>s.teamId);
        result.injuredFixtures=played.injuredFixtures;
        result.replacements=Object.values(get().players).filter(p=>p.iplHistory.some(h=>h.isInjuryReplacement && Number(h.season)===season)).map(p=>p.id);
        result.appearances=Object.fromEntries(Object.entries(played.stats).map(([id,s])=>[id,s.matches]));
        result.lifecycle=Object.fromEntries(Object.entries(players).map(([id,p])=>[id,[p.age,p.reputation,p.currentBatting,p.currentBowling,p.currentTeamId,p.role,p.nationality]]));
        if(year)for(const [id,p] of Object.entries(players))if(prior[id]&&!p.isIplRetired)
          check(p.age===prior[id].age+1,"age "+id);
        result.matches=played.fixtures.length;
        result.starts={};
        for (const fixture of played.fixtures) {
          for (const side of Object.values(fixture.simulation.lineups)) {
            assert.equal(new Set(side.startingXI).size,11);
            for (const id of side.startingXI) result.starts[id]=(result.starts[id]??0)+1;
          }
        }
        await get().archiveCareerSeason({season,fixtures:played.fixtures,standings:played.standings,playerStats:played.stats});
        const archive=get().careerSeasonArchives.find(a=>a.season===season);
        for(const [id,stats] of Object.entries(played.stats)){
          const saved=archive?.playerStats[id];
          const history=get().players[id]?.iplHistory.find(h=>Number(h.season)===season && h.seasonStats)?.seasonStats;
          for(const key of ["matches","runs","wickets"]) {
            check((saved?.[key]??0)===(stats[key]??0),"archive "+id+" "+key);
            if(get().players[id])check((history?.[key]??0)===(stats[key]??0),"profile "+id+" "+key);
          }
        }
        store.setState({currentDate:played.fixtures.at(-1).date});
      }
      if(process.env.AUDIT_DIR) fs.writeFileSync(path.join(process.env.AUDIT_DIR,index+"-"+a.season+".json"),JSON.stringify(result));
      else fs.writeSync(1,JSON.stringify(result)+"\n");
    }
  }
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});

