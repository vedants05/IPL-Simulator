// node calibration/opportunityReport.cjs tmp/impact-review3 tmp/batch15-open tmp/batch15-career
const fs=require("node:fs");
const path=require("node:path");
const assert=require("node:assert/strict");
const load=dir=>fs.readFileSync(path.join(dir,"auctions.jsonl"),"utf8").trim().split(/\r?\n/).map(JSON.parse);
const [previous,opening,career]=process.argv.slice(2).map(load);
const average=xs=>xs.length ? +(xs.reduce((s,v)=>s+v,0)/xs.length).toFixed(2) : null;
const median=xs=>{
  const a=xs.slice().sort((a,b)=>a-b);
  return a.length ? (a[Math.floor(a.length/2)]+a[Math.floor((a.length-1)/2)])/2 : null;
};
function summarize(rows,club){
  const teams=rows.flatMap(row=>Object.entries(row.finances).filter(([id])=>!club||club===id)
    .map(([id,t])=>({...t,won:t.focus && row.reviews[id][4]})));
  const cash=teams.map(t=>t.remaining/100);
  return {clubs:teams.length,mean:average(cash),median:median(cash),over10:cash.filter(v=>v>=10).length,
    over20:cash.filter(v=>v>=20).length,full:teams.filter(t=>t.squadSize===25).length,
    focus:teams.filter(t=>t.focus).length,won:teams.filter(t=>t.won).length,
    excluded:rows.flatMap(r=>r.excluded.filter(([team])=>!club||club===team)).length};
}
const matched=previous.map(a=>opening.find(b=>b.seedIndex===a.seedIndex && b.marketSeed===a.marketSeed));
assert(matched.every(Boolean));
assert.deepEqual(opening.map(r=>r.seedIndex),Array.from({length:100},(_,i)=>i));
for(const r of [...opening,...career]){
  assert.deepEqual(r.violations,[]);
  assert.deepEqual(r.short,[]);
}
for(const r of career) assert.equal(r.matches,74);
console.table({previous:summarize(previous),matched:summarize(matched),opening:summarize(opening),
  mini:summarize(career.filter(r=>r.economy.type==="mini")),mega:summarize(career.filter(r=>r.economy.type==="mega"))});
console.table(Object.fromEntries(Object.keys(opening[0].finances).map(id=>[id,summarize(opening,id)])));
for(const group of [previous,matched,opening]){
  console.log(group.length,"auctions, mean XI change",average(group.flatMap(x=>x.economy.xiChange)),
    "sales >=20 Cr",group.flatMap(r=>Object.values(r.sales).filter(v=>v[0]>=2000)).length);
}
for(const kind of ["fallback","settled"]){
  const events=opening.flatMap(r=>{
    const unique=new Map();
    for(const decision of r.decisions){
      if(decision[11]!==kind)continue;
      unique.set(decision[0]+"/"+decision[1],decision);
    }
    return [...unique.values()].map(decision=>{
      const [team,id]=decision;
      const sale=Object.values(r.sales).find(v=>v[8]===id&&v[2]===team);
      return {seed:r.seedIndex,team,id,limit:decision[3],purse:decision[12],paid:sale?.[0]};
    });
  });
  const full=events.filter(e=>e.limit===e.purse);
  console.log(kind,events.length,"decisions",events.filter(e=>e.paid).length,"won",full.length,"full ceilings",
    full.filter(e=>e.paid===e.purse).length,"spent entire purse");
  console.table(full.filter(e=>e.paid).sort((a,b)=>Math.abs(a.purse-700)-Math.abs(b.purse-700)).slice(0,3));
}
for(const name of ["Avesh Khan","Akash Deep","Deepak Chahar","Tushar Deshpande","Trent Boult","Sonny Baker","Nahid Rana"]){
  console.log(name,[previous,matched,opening].map(rows=>median(rows.map(r=>r.sales[name]?.[0]).filter(Boolean))/100));
}
