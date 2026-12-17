const fs=require('node:fs');
const rows=process.argv.slice(2).flatMap(f=>fs.readFileSync(f,'utf8').split(/\r?\n/).filter(Boolean).map(JSON.parse));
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
 players[name]={listed:lots.length,sold:prices.length,unsoldPct:round(100*(1-prices.length/lots.length)),...stats(prices),meanBidders:mean(lots.map(x=>x[5])),priority:lots.filter(x=>x[6]).length,wars:lots.filter(x=>x[1]>=2).length};
 }
 return {runs:r.length,distinctSeeds:new Set(r.map(x=>x.i)).size,spent:avg(x=>x.economy.spent/100),sold:avg(x=>x.economy.sold),overseas:avg(x=>x.economy.Overseas[0]),unsoldPct:avg(x=>100*x.economy.unsold/(x.economy.sold+x.economy.unsold)),left:Object.fromEntries(Object.keys(r[0].reviews).map(k=>[k,avg(x=>x.reviews[k][5]/100)])),base:mean(r.map(x=>x.details.filter(([p,b])=>p===b).length)),cheap:avg(x=>x.details.filter(([p])=>p<=50).length),above:thresholds.map(t=>sales.filter(([p])=>p>100*t).length),highest:stats(r.map(x=>x.economy.highest/100)),xi:mean(r.flatMap(x=>x.economy.xiChange)),bench:r.reduce((s,x)=>s+x.economy.bench,0),short:r.flatMap(x=>x.short).length,size:mean(r.flatMap(x=>x.sizes)),grades,players};
}
for(const year of new Set(rows.map(x=>x.economy.season))){
 const result=summarize(rows.filter(x=>x.economy.season===year));
 fs.writeFileSync('tmp/market-'+year+'.json',JSON.stringify(result,null,2));
 console.log(year,result.runs,result.spent,result.players['Avesh Khan'],result.players['Tushar Deshpande']);
}
