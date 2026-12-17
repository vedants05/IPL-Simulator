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
async function run(){
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  const teams=await fetchTeamsFromSupabase();
  const base = local ? require(snapshot("trade-opening-roster")) : require("./results/league-realism-input.json").players;
  const staff = local ? require(snapshot("mi-staff-verification")) : {members:[],assignments:[]};
  const reviewed = mapRowsToPlayers(require("../lib/data/auction2027ReviewedPlayers.json").map(p=>p.row));
  const roster = withOpeningRoster([...new Map([...base,...reviewed].map(p=>[p.id,p])).values()]);
  global.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
  global.window={localStorage,setTimeout};
  global.fetch=async url=>Response.json({"/api/players":roster,"/api/teams":teams,"/api/staff":staff}[url]);
  if(process.env.BOARDS){
    seed=1234567;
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
      const boards=buildBoards(teams,players,auction.allPlayerIds,true,initial.careerStaff);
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
  if(process.env.TAIL){
    // Same retained rosters and available pool throughout. Randomise boards,
    // set order and bidding. Only play out runs that could reach the threshold.
    seed=1234567;
    await get().initNewGame("GT");
    get().confirmRetentions();
    const initial=get();
    const {buildBoards}=require("../lib/logic/auctionRecruitment");
    const {buildAuctionSets}=require("../lib/logic/auctionRules");
    const result={seeds:Number(process.env.TAIL),contests:0,sales:[],tiers:{}};
    for(let i=0;i<result.seeds;i++){
      seed=1234567+i*99991;
      engine.resetAuctionQuirks();
      const {auction,teams,players}=initial;
      const a={...auction,recruitment:buildBoards(teams,players,auction.allPlayerIds,true,initial.careerStaff)};
      assert(a.type==="mini" && a.phase==="live");
      assert(Object.values(teams).every(t=>t.totalPurse<=13000 && t.rtmCardsTotal===0));
      assert(require("../lib/logic/worldRules").worldRules().aiBiddingAggressionPercent===100);
      // With 100% aggression the ordinary limit after compression is at most
      // 13000 * .29 * 1.08 * .80 + 80 = 3338. Shortlist uplift <= 2607,
      // prospect <= 82% of 5060. Only prospects or commitment limits can cross 3975.
      const candidates=new Map();
      for(const b of Object.values(a.recruitment)){
        assert(b.purse<=5060);
        if(b.commitment) result.tiers[b.commitment]=(result.tiers[b.commitment]||0)+1;
        const ceilings = new Map(b.prospects.map(p=>[p.id,p.limit]));
        if(b.limit){
          const id=b.allOut || b.needs[0].options[0];
          ceilings.set(id,Math.max(b.limit,ceilings.get(id)||0));
        }
        for(const [id,limit] of ceilings){
          if(limit<3975)continue;
          if(!candidates.has(id))candidates.set(id,[]);
          candidates.get(id).push(limit);
        }
      }
      if(![...candidates.values()].some(v=>v.length>=2 && Math.max(...v)>=4000))continue;
      result.contests++;
      store.setState({...initial,auction:{...a,sets:buildAuctionSets(a.allPlayerIds.map(id=>players[id]))}});
      get().startAuction();
      await get().skipAllAuction();
      assert.equal(get().auction.phase,"completed");
      for(const sale of get().auction.saleHistory.filter(s=>s.price>=4000)){
        result.sales.push({i,id:sale.playerId,team:sale.teamId,price:sale.price});
      }
    }
    console.log(JSON.stringify(result));
    return;
  }
  for(let i=0;i<Number(process.env.RUNS||30);i++){
    const index = i + Number(process.env.OFFSET || 0);
    seed=1234567+99991*index;
    engine.resetAuctionQuirks();
    await get().initNewGame("GT");
    for(let year=0;year<Number(process.env.AUCTION_YEARS||1);year++){
      if(year) assert(await get().beginNextSeasonRetention());
      assert(await get().completeOffseasonAutomatically());
      const {auction:a,teams:t,players}=get();
      const result={i:index,local,short:[],plans:{},sales:{},reviews:{}};
      const sold=a.saleHistory;
      result.details=sold.map(s=>[s.price,players[s.playerId].basePrice,s.playerId]);
      result.sizes=Object.values(t).map(team=>team.squad.length);
      const sum=values=>values.reduce((s,x)=>s+x,0);
      result.economy={season:get().currentSeason,type:a.type,sold:sold.length,
        unsold:a.allPlayerIds.filter(id=>!sold.some(s=>s.playerId===id)).length,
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
          const review=require("../lib/logic/auctionRecruitment").reviewPlan(plan,team,players,a.saleHistory);
          result.economy.xiChange.push(review.afterXI.strength-review.beforeXI.strength);
          result.economy.bench+=sold.filter(s=>s.teamId===team.id && s.price>=1000 && !review.afterXI.ids.includes(s.playerId)).length;
          result.plans[team.id]=[plan.allOut,plan.prospects.map(p=>p.id)];
          result.reviews[team.id]=[review.grade,review.rows.length,review.rows.filter(n=>n.gain>=1).length,review.rows.filter(n=>n.gain>0).length,team.squad.includes(plan.allOut),team.remainingPurse];
        }
      }
      for(const id of a.allPlayerIds){
        const p=players[id];
        const sale=a.saleHistory.find(s=>s.playerId===id);
        result.sales[p.name]=[sale?.price||0,new Set(sale?.bids.filter(b=>b.amount>=500).map(b=>b.teamId)).size,sale?.teamId,p.age,Math.max(p.potentialBatting,p.potentialBowling)];
        result.sales[p.name].push(new Set(sale?.bids.map(b=>b.teamId)).size,
          Object.values(a.recruitment).filter(b=>b.allOut===id||b.specialistTarget===id||b.commitment==="Aggressive"&&b.needs[0]?.options[0]===id).length);
      }
      fs.writeSync(1,JSON.stringify(result)+"\n");
    }
  }
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1)});

