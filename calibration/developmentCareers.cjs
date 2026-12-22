// node calibration/developmentCareers.cjs <output folder> [runs=20] [workers=2] [lastSeason=2047] [firstSeed=0]
// DEV_EXTENDED=1 runs international and SMAT calendars and feeds in competition awards.
// DEV_RESUME=<prior output folder> resumes isolated pre-season 2037 checkpoints for seeds 4-7.
// Each seed has a private in-memory store. Uses the game auction, season archive,
// postseason, retention and generated-player paths, plus the existing fixture runner.
const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { gzipSync, gunzipSync } = require("node:zlib");
const { createHash } = require("node:crypto");
const source = process.env.DEV_RUN_DIR;
const resume = process.env.DEV_RESUME;
const extended = process.env.DEV_EXTENDED === "1";
const startSeason = resume ? 2037 : 2027;
const digest = data => createHash("sha256").update(data).digest("hex");
const read = file => fs.readFileSync(file, "utf8");
const outFile = (dir, seed, year) => path.join(dir, seed + "-" + year + ".json.gz");

async function batch() {
  const [folder, runs = "20", workers = "2", end = "2047", offset = "0"] = process.argv.slice(2);
  assert(folder && [+runs,+workers,+end,+offset].every(Number.isSafeInteger));
  assert(+runs > 0 && +workers > 0 && +workers <= 6 && +end >= startSeason && +offset >= 0);
  const dir = path.resolve(folder);
  fs.mkdirSync(dir, {recursive:true});
  const snapshot = path.join(dir, "source.gz");
  if (!fs.existsSync(snapshot)) {
    const files = fs.readdirSync("lib", {recursive:true}).filter(f => /\.tsx?$/.test(f)).map(f => path.join("lib", f));
    fs.writeFileSync(snapshot, gzipSync(JSON.stringify(Object.fromEntries(files.map(f => [f,read(f)])))));
  }
  const inputs = [snapshot, "app/game/overview/page.tsx", "calibration/consecutiveMegaCareers.cjs",
    "lib/data/auction2027ReviewedPlayers.json", "calibration/results/league-realism-input.json",
    "tmp/trade-opening-roster.json", "tmp/mi-staff-verification.json"].filter(f => fs.existsSync(f));
  const manifest = JSON.stringify({node:process.version, end:+end, resume, extended, inputs:inputs.map(f => [path.basename(f),digest(fs.readFileSync(f))])});
  const signature = path.join(dir,"manifest.json");
  if (fs.existsSync(signature)) assert.equal(read(signature),manifest,"Run inputs changed");
  else fs.writeFileSync(signature,manifest);
  let next = +offset;
  async function worker() {
    while(next < +offset + +runs) {
      const seed = next++;
      if (fs.existsSync(outFile(dir,seed,+end))) continue;
      const child = spawn(process.execPath, ["scripts/runCalibration.cjs","calibration/developmentCareers.cjs"], {
        stdio:"inherit",env:{...process.env, DEV_RUN_DIR:dir, DEV_SEED:String(seed), DEV_END:end}
      });
      const code = await new Promise((resolve,reject) => {child.on("error",reject);child.on("exit",resolve);});
      assert.equal(code,0,"Failed career "+seed);
    }
  }
  await Promise.all(Array.from({length:+workers},worker));
  for (let seed=+offset;seed<+offset + +runs;seed++) for (let year=startSeason;year<=+end;year++) {
    const r = JSON.parse(gunzipSync(fs.readFileSync(outFile(dir,seed,year))));
    assert.deepEqual([r.seed,r.year,r.matches],[seed,year,74]);
  }
  console.log("Verified", +runs*(+end-startSeason+1),"seasons");
}

async function career() {
  // Freeze the engine across workers, so later tuning cannot mix experiments.
  const ts = require("typescript");
  const files = JSON.parse(gunzipSync(fs.readFileSync(path.join(source,"source.gz"))));
  const original = require.extensions[".ts"];
  require.extensions[".ts"] = require.extensions[".tsx"] = (m, filename) => {
    const code = files[path.relative(process.cwd(),filename)];
    if (code == null) return original(m,filename);
    m._compile(ts.transpileModule(code, {fileName:filename,compilerOptions:{
      module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true,jsx:ts.JsxEmit.React
    }}).outputText,filename);
  };
  const seed = +process.env.DEV_SEED;
  let state = 1234567 + 99991 * seed;
  Math.random = () => (state = (Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
  const Module = require("node:module"), load = Module._load;
  Module._load = function(id,...args) {
    if (id==="uuid") return {v4:()=> "development-"+state};
    if (id.includes("storage/gameStateStorage")) return {gameStatePersistStorage:{getItem:async()=>null,setItem:async()=>{},removeItem:async()=>{}}};
    return load.call(this,id,...args);
  };
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  const {withOpeningRoster,mapRowsToPlayers} = require("../lib/supabase/fetchPlayers");
  const teams = await require("../lib/supabase/fetchTeams").fetchTeamsFromSupabase();
  const local = fs.existsSync("tmp/trade-opening-roster.json") && fs.existsSync("tmp/mi-staff-verification.json");
  const base = local ? require("../tmp/trade-opening-roster.json") : require("./results/league-realism-input.json").players;
  const staff = local ? require("../tmp/mi-staff-verification.json") : {members:[],assignments:[]};
  const reviewed = mapRowsToPlayers(require("../lib/data/auction2027ReviewedPlayers.json").map(p=>p.row));
  const roster = withOpeningRoster([...new Map([...base,...reviewed].map(p=>[p.id,p])).values()]);
  const {useGameStore:store,getSeasonDates} = require("../lib/store/gameStore");
  const get = store.getState;
  const {runSeason} = require("./consecutiveMegaCareers.cjs");
  const context = files[path.join("lib","logic","developmentContext.ts")]
    ? require("../lib/logic/developmentContext").buildDevelopmentContext : undefined;
  global.localStorage = {getItem:()=>null,setItem(){},removeItem(){}};
  global.window = {localStorage,setTimeout};
  global.fetch = async url => {
    const data = {"/api/players":roster,"/api/teams":teams,"/api/staff":staff}[url];
    assert(data,"Unexpected API request "+url);
    return Response.json(data);
  };
  if (resume) {
    const checkpoint = JSON.parse(gunzipSync(fs.readFileSync(path.join(resume,seed+"-checkpoint.gz"))));
    // Use the normal save compatibility pass, with storage still stubbed out.
    const restored = store.persist.getOptions().merge(checkpoint.game, get());
    for (const [id, before] of Object.entries(checkpoint.game.players)) {
      const after = restored.players[id];
      assert(after, "Lost player on load " + id);
      assert.deepEqual([after.currentBatting,after.currentBowling],[before.currentBatting,before.currentBowling], id);
    }
    store.setState(restored);
    state = checkpoint.state;
    assert.equal(get().currentSeason,2037);
    console.log("Verified unchanged current ability on load",seed,Object.keys(restored.players).length);
  } else await get().initNewGame("GT");
  let international = null, smat = null;
  for(let year=startSeason;year<=+process.env.DEV_END;year++) {
    const start=Date.now();
    if(year>startSeason) assert(await get().beginNextSeasonRetention());
    if(!resume || year>startSeason) assert(await get().completeOffseasonAutomatically());
    if (!resume && year===2037 && seed>=4 && seed<8) {
      fs.writeFileSync(path.join(source,seed+"-checkpoint.gz"),gzipSync(JSON.stringify({state,game:get()})));
    }
    const {auction,players,teams:clubs}=get();
    assert.equal(auction.season,year);
    assert.equal(auction.phase, "completed");
    // The auction ledger distinguishes a rejected player from a withdrawal.
    // Capture it before playing any matches or reconciling availability.
    const {isIplAuctionWithdrawn} = require("../lib/logic/matchAvailability");
    const domesticAudit = Object.values(players).filter(p => p.nationality === "Indian"
      && !p.isIplRetired && !p.currentTeamId && Math.max(p.currentBatting,p.currentBowling) >= 80).map(p => ({
        id:p.id, withdrawn:isIplAuctionWithdrawn(p.id, year, get().availabilityPeriods),
        listed:auction.allPlayerIds.includes(p.id), unsold:auction.unsoldPlayerIds.includes(p.id),
      }));
    const auctionTime=(Date.now()-start)/1000;
    const played=runSeason(year,"development-"+seed+"-"+year);
    const starts={};
    for(const f of played.fixtures) for(const side of Object.values(f.simulation.lineups)) {
      assert.equal(new Set(side.startingXI).size,11);
      for (const id of side.startingXI) starts[id]=(starts[id]??0)+1;
    }
    const fixtures = played.fixtures.map(({simulation,scorecard,...fixture})=>fixture);
    let reputationAchievements;
    if (extended) {
      const date = fixtures.at(-1).date;
      const review = require("../lib/logic/international").reconcileInternationalCareer(
        international,year,date,players,"development-"+seed);
      international = review.state;
      store.setState({players:{...get().players,...review.playerUpdates}});
      smat = require("../lib/logic/smat").reconcileSmatCareer(
        smat,year,getSeasonDates(year).retentionDate,date,players,undefined,undefined,international);
      const leading = key => Object.values(played.stats).sort((a,b)=>b[key]-a[key])[0].id;
      const playerOfMatchCounts = {};
      for (const f of played.fixtures) {
        const player = f.simulation.playerOfTheMatchId;
        playerOfMatchCounts[player] = (playerOfMatchCounts[player]??0)+1;
      }
      reputationAchievements = {orangeCapPlayerId:leading("runs"), purpleCapPlayerId:leading("wickets"), playerOfMatchCounts};
    }
    const developmentContext = context?.(year,played.fixtures,players,smat?.activeSeason,international);
    await get().archiveCareerSeason({season:year,fixtures:context ? fixtures.filter(f=>f.stage) : fixtures,timelineFixtures:fixtures,
      standings:played.standings,playerStats:played.stats,developmentContext,reputationAchievements});
    store.setState({currentDate:played.fixtures.at(-1).date});
    const rows = Object.values(players).filter(p=>!p.isIplRetired).map(p=>{
      const after = get().players[p.id];
      assert.equal(after?.careerState?.lastDevelopmentSeason,year,p.id);
      if (context) {
        for (const [ca,pa] of [[after.currentBatting,after.potentialBatting],[after.currentBowling,after.potentialBowling]]) {
          assert(Number.isInteger(ca) && Number.isInteger(pa) && ca>=0 && ca<=pa && pa<=99, p.id+" ability bounds");
        }
        const reviews = after.careerState.developmentEvidence;
        assert(reviews.length<=2 && reviews.at(-1).season===year);
        assert(!p.careerState?.longevity || p.careerState.longevity===after.careerState.longevity);
      }
      const skill = p.currentBatting>=p.currentBowling ? "batting":"bowling";
      const d=after.careerState.latestDevelopment?.[skill];
      return {id:p.id,age:p.age,role:p.role,domestic:p.nationality==="Indian",gen:p.careerState?.origin==="generated",
        bat:p.currentBatting,bowl:p.currentBowling,paBat:p.potentialBatting,paBowl:p.potentialBowling,
        nextBat:after.currentBatting,nextBowl:after.currentBowling,nextPaBat:after.potentialBatting,nextPaBowl:after.potentialBowling,
        team:p.currentTeamId,starts:starts[p.id]??0,match:played.stats[p.id],development:d,longevity:after.careerState.longevity,
        evidence:after.careerState.developmentEvidence?.at(-1)?.[skill]};
    });
    const result={seed,year,local,domesticAudit,matches:played.fixtures.length,first:played.summary.firstAverage,
      auction:auction.type,sales:auction.saleHistory.map(s=>[s.playerId,s.teamId,s.price]),
      clubs:Object.values(clubs).map(t=>({id:t.id,size:t.squad.length,retained:t.retainedPlayers,purse:t.remainingPurse})),
      international:Object.values(developmentContext??{}).filter(p=>p.international).length,
      domestic:Object.values(developmentContext??{}).filter(p=>p.domestic).length,
      retirements:get().careerRetirementHistory.filter(p=>p.season===year),rows};
    const file=outFile(source,seed,year);
    fs.writeFileSync(file+".partial",gzipSync(JSON.stringify(result)));
    fs.renameSync(file+".partial",file);
    const ratings=rows.map(p=>Math.max(p.bat,p.bowl));
    console.log(seed,year,auction.type,"90/95/max",ratings.filter(r=>r>=90).length,ratings.filter(r=>r>=95).length,Math.max(...ratings),
      "1st",result.first.toFixed(1),"seconds",auctionTime,(Date.now()-start)/1000,"MB",Math.round(process.memoryUsage().rss/1048576));
  }
}
(source ? career() : batch()).then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1);});
