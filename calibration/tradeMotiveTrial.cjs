const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { runSeason, seeded, store, snapshot } = require("./runBlockbusterTrial.cjs");
const { addDaysToDateKey } = require("../lib/logic/careerCalendar");
const { getTradeWindowDates } = require("../lib/logic/tradeEngine");
const { appointAiTeamLeadership } = require("../lib/logic/aiLeadership");
const { captaincySuccessor } = require("../lib/logic/captaincyReview");
const { getAuctionTypeForSeason } = require("../lib/logic/auctionCycle");
const { buildLeagueHistoryTeamOutcomes } = require("../lib/data/leagueHistory");
const intl = require("../lib/logic/international");

function describe(state,id) {
  const p = state.players[id];
  const seasons = (p.iplHistory ?? []).filter(h=>h.teamId===p.currentTeamId && +h.season<=state.currentSeason)
    .sort((a,b)=>b.season-a.season).slice(0,4).map(h=>{
      const archive=state.careerSeasonArchives.find(a=>a.season===+h.season)?.playerStats?.[id];
      const s=archive?.matches ? archive : h.seasonStats;
      if (!s) return {year:h.season};
      return {year:h.season,matches:s.matches,runs:s.runs,balls:s.balls,wickets:s.wickets,overs:s.oversBowled,conceded:s.runsConceded};
    });
  return {name:p.name,team:p.currentTeamId,rating:Math.max(p.currentBatting,p.currentBowling),role:p.role,age:p.age,seasons};
}

async function run(career,lastYear) {
  const seed="trade-motive-"+career;
  Math.random=seeded(seed);
  const players=Object.fromEntries(snapshot.players.map(p=>[p.id,structuredClone(p)]));
  const teams=Object.fromEntries(snapshot.teams.map(t=>[t.id,{...structuredClone(t),squad:snapshot.players.filter(p=>p.currentTeamId===t.id).map(p=>p.id)}]));
  const user=snapshot.teams[career-1].id;
  store.setState({players,teams,userTeamId:user,currentSeason:2027,currentDate:"2027-03-01",saveId:seed,fixtureSeed:seed,auction:null});
  const directory=require("../tmp/mi-staff-verification.json");
  store.getState().initializeCareerStaff(directory.members,directory.assignments);
  let international=null;
  for(let year=2027;year<=lastYear;year++) {
    const start=store.getState();
    const leadership=Object.fromEntries(Object.values(start.teams).map(t=>[t.id,appointAiTeamLeadership(t,t.squad.map(id=>start.players[id]).filter(Boolean),year)]));
    const captainIdsByTeam=Object.fromEntries(Object.entries(leadership).map(([id,l])=>[id,l.captainId]));
    const result=runSeason(year,seed,leadership), final=result.fixtures.at(-1), finalDate=final.date;
    const honour=key=>{const player=Object.values(result.stats).sort((a,b)=>b[key]-a[key])[0];return {name:player.name,teamId:player.teamId};};
    start.recordSimulatedLeagueSeason({season:year,championTeamId:final.winner,runnerUpTeamId:final.winner===final.teamA?final.teamB:final.teamA,
      orangeCap:honour("runs"),purpleCap:honour("wickets"),source:"career",standings:result.standings,teamOutcomes:buildLeagueHistoryTeamOutcomes(result.standings,result.fixtures)});
    international=intl.reconcileInternationalCareer(international,intl.internationalSeasonForDate(year,finalDate),finalDate,start.players,seed).state;
    store.setState({currentDate:finalDate});
    start.refreshSeasonAvailability(international);
    await start.archiveCareerSeason({season:year,fixtures:result.fixtures,standings:result.standings,playerStats:result.stats,captainIdsByTeam});
    const opened=store.getState();
    const reviews=Object.values(opened.teams).filter(t=>t.id!==user).map(t=>{
      const r=t.captainReview;
      return {team:t.id,captain:r?.captainId,season:r?.season,replace:r?.replace,poorSeasons:r?.poorSeasons,
        successor:r?.replace?captaincySuccessor(t,opened.players,year)?.name:undefined};
    });
    assert(reviews.every(r=>r.season===year),"Missing AI captain reviews");
    const trades=[],listings=new Map();
    function observe(s) {
      for(const row of globalThis.blockbusterTrial.listings(s)) if(!listings.has(row.playerId)) listings.set(row.playerId,{...row,player:describe(s,row.playerId)});
    }
    observe(opened);
    const { startsOn, endsOn } = getTradeWindowDates(finalDate,year);
    for(let date=startsOn;date<=endsOn;date=addDaysToDateKey(date,1)) {
      const pre=store.getState();
      const records=pre.processAITrades({date,finalDate,standingsTeamIds:result.standings.map(t=>t.teamId)});
      for(const t of records) {
        const post=store.getState();
        const players=Object.fromEntries([...t.outgoingPlayerIds,...t.incomingPlayerIds].map(id=>[id,describe(pre,id)]));
        const appointments=[[t.fromTeamId,t.incomingPlayerIds],[t.toTeamId,t.outgoingPlayerIds]].filter(([team,ids])=>
          ids.includes(post.teams[team].captainContinuityId) && pre.teams[team].captainContinuityId!==post.teams[team].captainContinuityId)
          .map(([team])=>({team,player:post.teams[team].captainContinuityId}));
        trades.push({...t,players,appointments});
      }
      if(records.length) observe(store.getState());
    }
    const searches=store.getState().developerActivity.filter(e=>e.season===year && e.id.startsWith("captain-targets:"));
    const outputDir=process.argv[4] ?? "tmp";
    fs.mkdirSync(outputDir,{recursive:true});
    const file=path.join(outputDir,"trade-motives-"+career+"-"+year+".json");
    fs.writeFileSync(file,JSON.stringify({career,year,user,startsOn,endsOn,auction:getAuctionTypeForSeason(year+1),reviews,searches,listings:[...listings.values()],trades,
      history:store.getState().simulatedLeagueHistory.map(h=>[h.season,h.championTeamId,h.runnerUpTeamId])},null,2));
    console.log(career,year,trades.length,"trades");
    if(year<lastYear) {
      assert(await store.getState().beginNextSeasonRetention(undefined,undefined,undefined,undefined,international));
      assert(await store.getState().completeOffseasonAutomatically());
    }
  }
}
run(Number(process.argv[2]),Number(process.argv[3])).catch(e=>{console.error(e);process.exitCode=1;});
