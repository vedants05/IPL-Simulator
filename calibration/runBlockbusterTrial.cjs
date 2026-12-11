// Run from the repository root with MINI_RUN set to the career number (1–4).
// Each run uses the same starting snapshot and seed as the earlier trade benchmark.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),ts=require('typescript'),Module=require('node:module');
const resolve = Module._resolveFilename;
Module._resolveFilename = function(request, parent, ...rest) {
  return resolve.call(this, request.startsWith("@/") ? path.join(process.cwd(), request.slice(2)) : request, parent, ...rest);
};
Module._extensions[".ts"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
}).outputText, filename);
const load=Module._load;
Module._load=function(request,...args){
 if(request==='uuid')return {v4:crypto.randomUUID};
 if(request.includes('storage/gameStateStorage'))return {gameStatePersistStorage:{getItem:async()=>null,setItem:async()=>{},removeItem:async()=>{}}};
 return load.call(this,request,...args);
};
globalThis.window={setTimeout};
require('./installBlockbusterTrial.cjs');
const {useGameStore:store}=require('../lib/store/gameStore');
const sim=require('../lib/logic/matchSimulation');
const ai=require('../lib/logic/aiLineupSelector');
const automatic=require('../lib/logic/automaticLineupBuilder');
const awards=require('../lib/logic/seasonAwards');
const pitchData=require('../lib/data/pitchCurator');
const ground=require('../lib/logic/stadiumManagement');
const schedule=require('../lib/logic/leagueSchedule');
const snapshot=JSON.parse(fs.readFileSync('calibration/results/league-realism-input.json','utf8'));
const source=fs.readFileSync('app/game/overview/page.tsx','utf8');
const ast=ts.createSourceFile('page.tsx',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function pageFunction(name,context){
 let expression;
 function visit(node){
  if(ts.isVariableDeclaration(node)&&node.name.getText(ast)===name&&node.initializer)expression=node.initializer.getText(ast);
  if(ts.isFunctionDeclaration(node)&&node.name?.text===name)expression=node.getText(ast);
  ts.forEachChild(node,visit);
 }
 visit(ast);if(!expression)throw Error('Missing page function '+name);
 const js=ts.transpileModule('const extracted = '+expression+';', {compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 return new Function(...Object.keys(context),js+'; return extracted;')(...Object.values(context));
}
const statsFromFixtures=pageFunction('deriveIplSeasonStatsRecord',{
 ...awards,
 oversFromBalls:sim.oversFromBalls,
 cricketOversToBalls:require('../lib/logic/careerLifecycle').cricketOversToBalls,
 bowlingPhaseExpectedRuns:require('../lib/logic/matchSimulationStorage').bowlingPhaseExpectedRuns,
});
const toPlan=pageFunction('toMatchLineupPlan',{worldRules:require('../lib/logic/worldRules').worldRules});
const legacy=pageFunction('simulationToLegacyScorecard',{});
function seeded(seed){let h=2166136261;for(const c of seed)h=Math.imul(h^c.charCodeAt(0),16777619);return ()=>{h+=0x6D2B79F5;let t=h;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
function runSeason(year,seed,leadership={}){
 const fixtures=[],players=store.getState().players,teams=store.getState().teams;
 const standings=pageFunction('calculateStandings',{teams,currentSeason:year,fixtureSeed:seed});
 const form=()=>({});
 let stats={};
 let date;
 const squad=(id)=>teams[id].squad.map(id=>players[id]).filter(p=>p&&!availability.isPlayerUnavailableForIpl(store.getState().activeInjuries,p.id,year,date,store.getState().availabilityPeriods));
 const tune=(startingXI,impactSubs)=>({startingXI,impactSubs});
 function plans(id,pitch){
  const available=squad(id);
  if(available.length<12)throw Error('Too few available '+id);
  const recommended=ai.buildAiMatchLineups(available,leadership[id]),selection=automatic.buildAutomaticLineupSelection(available,leadership[id]);
  const protectedIds=new Set([recommended.battingFirst.captainId,recommended.battingFirst.viceCaptainId,recommended.bowlingFirst.captainId,recommended.bowlingFirst.viceCaptainId].filter(Boolean));
  const bat=tune(selection.battingFirstXI,selection.battingFirstImpactSubs,'battingFirst',pitch,protectedIds);
  const bowl=tune(selection.bowlingFirstXI,selection.bowlingFirstImpactSubs,'bowlingFirst',pitch,protectedIds);
  const rec=ai.reconcileBowlingFirstImpactPlan(available,bowl.startingXI,bowl.impactSubs,protectedIds,{impactPlayerId:recommended.bowlingFirst.impactPlayerId,outgoingPlayerId:recommended.bowlingFirst.likelyOutgoingPlayerId,battingPosition:recommended.bowlingFirst.impactBattingPosition});
  const p=(v,r,impact,out,pos)=>toPlan(v.startingXI,v.impactSubs,impact,out,pos,r.captainId,r.viceCaptainId);
  return {teamId:id,isUserControlled:false,tactics:sim.createIntelligentAiTactics(teams[id],pitch,store.getState().careerStaff),
   battingFirst:p(bat,recommended.battingFirst,bat.impactSubs.includes(recommended.battingFirst.impactPlayerId)?recommended.battingFirst.impactPlayerId:null,bat.startingXI.includes(recommended.battingFirst.likelyOutgoingPlayerId)?recommended.battingFirst.likelyOutgoingPlayerId:null,recommended.battingFirst.impactBattingPosition),
   bowlingFirst:p(bowl,recommended.bowlingFirst,rec.impactPlayerId,rec.outgoingPlayerId,rec.battingPosition)};
 }
 function play(f){
  date=f.date;
  store.getState().reconcileInjuries(f.date);
  store.getState().processBackgroundInjuries({date:f.date,season:year,seed,generationEnabled:true});
  const stadium=pitchData.getHomeStadium(f.teamA),pitch=pitchData.getDefaultCuratorPitch(f.teamA),outfield=ground.getDefaultOutfieldSettings(f.teamA);
  const recent=form(f);
  const result=sim.simulateInstantMatch({fixtureId:f.id,matchNumber:f.matchNumber,date:f.date,time:f.time,seed:`${year}:${seed}:${f.id}`,teamA:teams[f.teamA],teamB:teams[f.teamB],players,
   teamAPlans:plans(f.teamA,pitch),teamBPlans:plans(f.teamB,pitch),seasonBattingStats:stats,battingFormAdjustments:recent.batting,bowlingFormAdjustments:recent.bowling,staffState:store.getState().careerStaff,stage:f.stage,isKnockout:!!f.stage,
   conditions:{homeTeamId:f.teamA,stadiumId:stadium.id,stadiumName:stadium.name,pitch,boundaries:stadium.defaultBoundaryDimensions,outfield,outfieldSpeedRating:ground.calculateOutfieldSpeedRating(f.teamA,outfield),adjustedExpectedScore:pitch.expectedFirstInningsScore,groundScoringModifier:ground.calculateGroundScoringImpact(f.teamA,stadium.defaultBoundaryDimensions,outfield).modifier,chasingScoringBonus:0}});
  for(const inn of result.innings){
   if(inn.batting.reduce((s,p)=>s+p.runs,0)+inn.extras.total!==inn.runs)throw Error('Run arithmetic');
   if(inn.bowling.reduce((s,p)=>s+p.balls,0)!==inn.legalBalls)throw Error('Ball arithmetic');
   if(inn.bowling.some(p=>p.balls>24))throw Error('Bowling quota');
  }
  const a=result.innings.find(i=>i.battingTeamId===f.teamA),b=result.innings.find(i=>i.battingTeamId===f.teamB);
  const played={...f,played:true,winner:result.winnerId,scoreA:{runs:a.runs,wickets:a.wickets,overs:a.overs},scoreB:{runs:b.runs,wickets:b.wickets,overs:b.overs},simulation:result,scorecard:legacy(result,f.teamA,f.teamB)};
  fixtures.push(played);
  const participants=Object.values(result.lineups).flatMap(l=>[...new Set([...l.startingXI,...l.finalXI])].map(id=>({player:players[id],teamId:l.teamId})));
  store.getState().processMatchInjuries({matchId:f.id,date:f.date,season:year,seed,teamIds:[f.teamA,f.teamB],participants});
  return result.winnerId;
 }
 const league=schedule.generateBalancedLeagueFixtures(Object.keys(teams),year,'RCB',seed);
 for(const f of league)play(f);
 const table=standings(fixtures),top=table.slice(0,4).map(t=>t.teamId),ko=schedule.generateKnockoutFixtures(league.at(-1).date,year,top);
 const q1=play(ko[0]),elim=play(ko[1]);
 const q2=play({...ko[2],teamA:top[0]===q1?top[1]:top[0],teamB:elim});
 play({...ko[3],teamA:q1,teamB:q2});
 if(fixtures.length!==74||table.some(t=>t.played!==14))throw Error('Incomplete season');
 stats=statsFromFixtures(fixtures,players);
 return {stats,fixtures,standings:standings(fixtures)};
}

const availability=require('../lib/logic/matchAvailability');
const international=require('../lib/logic/international');
async function main(){
 const n=Number(process.env.MINI_RUN||1), seed='mini-audit-career-'+n; Math.random=seeded(seed);
 const players=Object.fromEntries(snapshot.players.map(p=>[p.id,structuredClone(p)]));
 const teams=Object.fromEntries(snapshot.teams.map(t=>[t.id,{...structuredClone(t),squad:snapshot.players.filter(p=>p.currentTeamId===t.id).map(p=>p.id)}]));
 store.setState({players,teams,userTeamId:snapshot.teams[(n-1)%10].id,currentSeason:2027,currentDate:'2027-03-01',saveId:seed,fixtureSeed:seed,auction:null});
 let intl=null;
 const lastSeason = Number(process.env.TRIAL_LAST_SEASON ?? 2036);
 if (!Number.isInteger(lastSeason) || lastSeason < 2027 || lastSeason > 2036) throw Error("Invalid trial end season");
 for(let year=2027;year<=lastSeason;year++){
  const state=store.getState(), result=runSeason(year,seed), finalDate=result.fixtures.at(-1).date;
  intl=international.reconcileInternationalCareer(intl,international.internationalSeasonForDate(year,finalDate),finalDate,state.players,seed).state;
  store.setState({currentDate:finalDate}); store.getState().refreshSeasonAvailability(intl);
  await store.getState().archiveCareerSeason({season:year,fixtures:result.fixtures,standings:result.standings,playerStats:result.stats});
  const trades=[];
  const finalDateObj=new Date(finalDate+'T00:00:00Z');
  for(let day=1;day<=150;day++){
   const d=new Date(finalDateObj.getTime()+day*86400000).toISOString().slice(0,10);
   if(d.slice(5)>'10-31')break;
   const pre=store.getState();
   const snapshots=Object.fromEntries(Object.values(pre.players).map(p=>[p.id,{name:p.name,nationality:p.nationality,ability:Math.max(p.currentBatting,p.currentBowling),potential:Math.max(p.potentialBatting,p.potentialBowling)}]));
   const made=pre.processAITrades({date:d,finalDate,standingsTeamIds:result.standings.map(t=>t.teamId)});
   for(const record of made)trades.push({...record,fromName:pre.teams[record.fromTeamId]?.name,toName:pre.teams[record.toTeamId]?.name,players:Object.fromEntries([...record.outgoingPlayerIds,...record.incomingPlayerIds].map(id=>[id,snapshots[id]]))});
  }
  fs.writeFileSync('tmp/blockbuster-assets-'+n+'-'+year+'.json',JSON.stringify(trades,null,2));
  console.log('trades',n,year,trades.length);


  if(!await store.getState().beginNextSeasonRetention(undefined,undefined,undefined,undefined,intl))throw Error('Retention failed '+year);
  if(!await store.getState().completeOffseasonAutomatically())throw Error('Auction failed '+year);
  console.log('completed career',n,'season',year);
 }
}
if (require.main === module) main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports = { runSeason, seeded, store, snapshot };
