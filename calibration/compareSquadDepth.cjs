// node calibration/compareSquadDepth.cjs tmp/batch15-open tmp/depth-open
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const [before,after]=process.argv.slice(2).map(dir=>fs.readFileSync(path.join(dir,"auctions.jsonl"),"utf8").trim().split(/\r?\n/).map(JSON.parse));
assert.deepEqual(after.map(r=>[r.seedIndex,r.marketSeed]),before.map(r=>[r.seedIndex,r.marketSeed]));
function summary(rows,id){
  const teams=rows.flatMap(r=>Object.entries(r.finances).filter(([k])=>!id||k===id).map(([,v])=>v));
  const count=fn=>teams.filter(fn).length;
  const avg=fn=>+(teams.reduce((sum,t)=>sum+fn(t),0)/teams.length).toFixed(2);
  return {
    left:avg(t=>t.remaining/100),over20:count(t=>t.remaining>=2000),
    size:avg(t=>t.squadSize),full:count(t=>t.squadSize===25),
    unresolved:count(t=>t.unresolved.length),focus:count(t=>t.focus),
    excluded:rows.flatMap(r=>r.excluded.filter(([k])=>!id||k===id)).length
  };
}
for(const rows of [before,after]){
  const output={league:summary(rows)};
  for(const id of Object.keys(rows[0].finances)) output[id]=summary(rows,id);
  console.table(output);
  for(const name of ["Nahid Rana","Sonny Baker"]){
    const sales=rows.map(r=>r.sales[name]).filter(Boolean);
    const sold=sales.filter(s=>s[0]).sort((a,b)=>a[0]-b[0]);
    const median=(sold[Math.floor((sold.length-1)/2)][0]+sold[Math.floor(sold.length/2)][0])/200;
    console.log(name,{median,sold:sold.length,clubs:new Set(sold.map(s=>s[2])).size,
      targeted:sales.filter(s=>s[6]>0).length,
      highOutside:rows.filter(r=>r.excluded.some(([,id])=>id===r.sales[name]?.[8])).length});
  }
}
