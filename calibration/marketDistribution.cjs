const fs=require('node:fs');
const path=require('node:path');
const [input,...baseline]=process.argv.slice(2);
const read=f=>fs.readFileSync(f,'utf8').trim().split(/\r?\n/).map(JSON.parse);
const rows=read(input);
const before=baseline.flatMap(read);
const out=path.dirname(input);
const round=x=>+x.toFixed(3);
const mean=a=>round(a.reduce((s,v)=>s+v,0)/a.length);
const thresholds=[5,10,15,20,25,30,35,40];
function stats(a){
 a.sort((x,y)=>x-y);
 if(!a.length)return {};
 const avg=mean(a);
 const q=p=>{const i=p*(a.length-1);return round(a[Math.floor(i)]+(i%1)*(a[Math.ceil(i)]-a[Math.floor(i)]))};
 return {min:a[0],p10:q(.1),median:q(.5),mean:avg,p90:q(.9),p95:q(.95),p99:q(.99),max:a.at(-1),sd:round(Math.sqrt(mean(a.map(x=>(x-avg)**2)))),above:thresholds.map(t=>a.filter(x=>x>t).length)};
}
function summarize(r){
 const avg=fn=>mean(r.map(fn));
 const sales=r.flatMap(x=>x.details);
 const grades={};
 for(const x of r.flatMap(x=>Object.values(x.reviews)))grades[x[0]]=(grades[x[0]]||0)+1;
 const players={};
 for(const name of new Set(r.flatMap(x=>Object.keys(x.sales)))){
 const lots=r.map(x=>x.sales[name]).filter(Boolean),prices=lots.filter(x=>x[0]).map(x=>x[0]/100);
 players[name]={listed:lots.length,sold:prices.length,unsoldPct:round(100*(1-prices.length/lots.length)),...stats(prices),meanBidders:mean(lots.map(x=>x[5])),priority:lots.filter(x=>x[6]).length,wars:lots.filter(x=>x[1]>=2).length,wars10:lots[0].length>7?lots.filter(x=>x[7]>=2).length:undefined};
 }
 const clubs={};
 for(const id of Object.keys(r[0].reviews)){
  const cash=r.map(x=>x.reviews[id][5]/100);
  const plans=r.filter(x=>x.plans[id][0]);
  const f=r.map(x=>x.finances?.[id]).filter(Boolean);
  clubs[id]={purse:stats(cash),below2:cash.filter(x=>x<2).length,atLeast10:cash.filter(x=>x>=10).length,
   over20:cash.filter(x=>x>20).length,allOut:plans.length,wins:plans.filter(x=>x.reviews[id][4]).length,
   missed:mean(f.map(x=>x.missed)),alternatives:mean(f.map(x=>x.alternatives)),unresolved:mean(f.map(x=>x.unresolved.length)),
   savingsCr:mean(f.map(x=>x.savings/100)),balanceOutOf15:mean(f.map(x=>x.balance))};
 }
 const retained=r.flatMap(x=>Object.values(x.retention??{}));
 const generated=r.flatMap(x=>Object.values(x.sales).filter(v=>v[8]?.startsWith("regen-")));
 return {clubs,thresholds,rotationExclusions:r[0].excluded?r.flatMap(x=>x.excluded).length:undefined,
 violations:r.flatMap(x=>(x.violations??[]).map(v=>[x.i,v])),matches:r.reduce((s,x)=>s+(x.matches??0),0),
 retainedPct:retained.length?round(100*mean(retained.map(([a,b])=>b?a/b:0))):undefined,
 generated:{listed:generated.length,sold:generated.filter(v=>v[0]).length,prices:stats(generated.filter(v=>v[0]).map(v=>v[0]/100))},
 runs:r.length,distinctSeeds:new Set(r.map(x=>x.i)).size,spent:avg(x=>x.economy.spent/100),sold:avg(x=>x.economy.sold),overseas:avg(x=>x.economy.Overseas[0]),unsoldPct:avg(x=>100*x.economy.unsold/(x.economy.sold+x.economy.unsold)),left:Object.fromEntries(Object.keys(r[0].reviews).map(k=>[k,avg(x=>x.reviews[k][5]/100)])),base:mean(r.map(x=>x.details.filter(([p,b])=>p===b).length)),cheap:avg(x=>x.details.filter(([p])=>p<=50).length),above:thresholds.map(t=>sales.filter(([p])=>p>100*t).length),highest:stats(r.map(x=>x.economy.highest/100)),xi:mean(r.flatMap(x=>x.economy.xiChange)),bench:r.reduce((s,x)=>s+x.economy.bench,0),short:r.flatMap(x=>x.short).length,size:mean(r.flatMap(x=>x.sizes)),grades,players};
}
for(const year of new Set(rows.map(x=>x.economy.season))){
 const sample=rows.filter(x=>x.economy.season===year).sort((a,b)=>a.i-b.i);
 if(sample.some((x,i)=>x.i!==i))throw Error("Missing or repeated seed for "+year);
 const result=summarize(sample);
 if(year===2027)delete result.retainedPct;
 if(before.length && year===2027){
  before.sort((a,b)=>a.i-b.i);
  if(before.length!==sample.length||before.some((x,i)=>x.i!==i||x.economy.season!==year||x.local!==sample[i].local||
    x.economy.left+x.economy.spent!==sample[i].economy.left+sample[i].economy.spent))throw Error("Unmatched baseline");
  const paired=sample.map((x,i)=>(x.economy.spent-before[i].economy.spent)/100);
  result.spendingDeltaCr=stats(paired);
  fs.writeFileSync(path.join(out,"baseline.json"),JSON.stringify(summarize(before),null,2));
 }
 fs.writeFileSync(path.join(out,"market-"+year+".json"),JSON.stringify(result,null,2));
 console.log(year,result.runs,result.spent,result.sold,result.overseas,result.cheap,result.short,result.violations.length);
 if(result.short||result.violations.length)process.exitCode=1;
}
