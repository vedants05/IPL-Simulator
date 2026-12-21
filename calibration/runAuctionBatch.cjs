// node calibration/runAuctionBatch.cjs <directory> <runs> <workers> [years] [matches|control|no-slots|legacy-offer|legacy-with-slots] [seedOffset]
const fs=require("node:fs"),path=require("node:path"),{spawn}=require("node:child_process");
const [dir,count,parallel="4",years="1",mode,first="0"]=process.argv.slice(2);
const seedOffset=Number(first);
const modes=["matches","control","no-slots","legacy-offer","legacy-with-slots"];
if (mode && !modes.includes(mode)) throw Error("Expected one of "+modes.join(", "));
if(!Number.isSafeInteger(seedOffset)||seedOffset<0)throw Error("Invalid starting seed index");
const n=Number(count), workers=Number(parallel), seasons=Number(years);
if(!dir || ![n,workers,seasons].every(x=>Number.isSafeInteger(x)&&x>0) || workers>8) throw Error("Invalid batch arguments");
const root=path.resolve(dir);
fs.mkdirSync(root,{recursive:true});
const crypto=require("node:crypto");
const files=["lib/logic/auctionEngine.ts","lib/logic/auctionRecruitment.ts","lib/logic/auctionEconomics.ts","lib/logic/miniAuctionRetention.ts","lib/store/gameStore.ts","calibration/auctionRecruitmentAudit.cjs","calibration/consecutiveMegaCareers.cjs","tmp/trade-opening-roster.json","tmp/mi-staff-verification.json","lib/data/auction2027ReviewedPlayers.json"];
files.push("lib/logic/aiLineupSelector.ts","lib/logic/worldRules.ts","lib/logic/auctionRandom.ts","lib/logic/auctionPricing.ts","lib/supabase/fetchPlayers.ts","lib/logic/playerBasePrice.ts","lib/logic/auctionRules.ts","lib/logic/auctionMarket.ts");
files.push("calibration/runAuctionBatch.cjs", "scripts/runCalibration.cjs", "lib/types/index.ts", "lib/logic/playerHistory.ts", "lib/data/removedPlayingProfiles.ts", "lib/data/openingRatings.ts", "lib/data/personDynamicsSeeds.ts");
files.push("lib/logic/auctionBenchmarks.ts","lib/logic/abilityAging.ts","lib/logic/paceExperience.ts","lib/logic/miniAuctionDemand.ts","lib/logic/miniAuctionValuation.ts");
const signature=JSON.stringify({n,workers,seasons,mode,seedOffset,node:process.version,files:Object.fromEntries(files.map(f=>[f,crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex")]))});
const manifest=path.join(root,"manifest.json");
if(fs.existsSync(manifest)&&fs.readFileSync(manifest,"utf8")!==signature)throw Error("Use a new output directory for changed inputs");
fs.writeFileSync(manifest,signature);
function complete(i){
 for(let year=2027;year<2027+seasons;year++){
  try{
   const row=JSON.parse(fs.readFileSync(path.join(root,i+"-"+year+".json"),"utf8"));
   if(row.i!==i || row.seedIndex!==i+seedOffset || row.economy.season!==year || !row.local || (mode==="matches"&&row.matches!==74))return false;
  }catch{return false}
 }
 return true;
}
async function worker(k){
 const start=Math.floor(n*k/workers),end=Math.floor(n*(k+1)/workers);
 let offset=start;
 while(offset<end&&complete(offset))offset++;
 if(offset===end)return;
 const child=spawn(process.execPath,["scripts/runCalibration.cjs","calibration/auctionRecruitmentAudit.cjs"],{
   stdio:"inherit",env:{...process.env,TAIL:"",BOARDS:"",RESERVE_REPORT:"",AUCTION_REPLAY:"",AUDIT_MODE:mode??"control",AUDIT_DIR:root,SEED_OFFSET:String(seedOffset),OFFSET:String(offset),RUNS:String(end-offset),AUCTION_YEARS:years,MATCHES:mode==="matches"?"1":"0"}});
 const code=await new Promise((resolve,reject)=>{child.on("exit",resolve);child.on("error",reject)});
 if(code!==0)throw Error("Worker failed at range "+offset+".."+(end-1));
}
Promise.all(Array.from({length:workers},(_,k)=>worker(k))).then(()=>{
 const rows=[];
 for(let i=0;i<n;i++){
  if(!complete(i))throw Error("Incomplete seed "+i);
  for(let y=2027;y<2027+seasons;y++) rows.push(fs.readFileSync(path.join(root,i+"-"+y+".json"),"utf8"));
 }
 fs.writeFileSync(path.join(root,"auctions.jsonl"),rows.join("\n")+"\n");
 const parsed=rows.map(JSON.parse);
 const invalid=parsed.filter(r=>r.violations.length || r.short.length || Object.keys(r.plans).length!==10);
 if(invalid.length) throw Error("Audit failures: "+JSON.stringify(invalid.slice(0,4).map(x=>[x.seedIndex,x.economy.season,x.violations,x.short])));
 console.log("Verified",rows.length,"auction records");
}).catch(e=>{console.error(e);process.exitCode=1});
