// node calibration/overseasPaceReport.cjs <auction batch directory> [number of seasons] [output.csv]
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const rows = fs.readFileSync(path.join(process.argv[2],"auctions.jsonl"),"utf8")
  .trim().split("\n").map(JSON.parse).filter(r=>r.economy.season===2027)
  .slice(0,Number(process.argv[3] || Infinity));
assert(rows.length && rows.every(r=>r.matches===74 && !r.violations.length));
const starts = rows.every(r=>r.starts);
const median = values => {
  const sorted = [...values].sort((a,b)=>a-b);
  const i = Math.floor(sorted.length/2);
  return sorted.length ? (sorted[i]+sorted[sorted.length-1-i])/200 : null;
};
const report = [];
for (const [name,sale] of Object.entries(rows[0].sales)) {
  const [, , ,age, , , , ,id,role,origin] = sale;
  if (role!=="Pace Bowler" || origin!=="Overseas" || id.startsWith("regen-")) continue;
  const sales = rows.map(r=>r.sales[name]);
  assert(sales.every(s=>s?.[8]===id));
  const prices = sales.map(s=>s[0]).filter(Boolean);
  const seasons = rows.filter(r=>r.sales[name][0]>0);
  const inXI = seasons.filter(r=>r.starts?.[id]>0);
  report.push({name,age,CA:rows[0].skills[id],baseCr:rows[0].reserves[id]/100,
    auctions:rows.length,sold:prices.length,contested:sales.filter(s=>s[5]>=2).length,
    multiAt5Cr:sales.filter(s=>s[1]>=2).length,lowCr:prices.length?Math.min(...prices)/100:null,
    medianCr:median(prices),highCr:prices.length?Math.max(...prices)/100:null,
    seasonsPlayed:seasons.filter(r=>r.appearances[id]>0).length,
    seasonsStarted:starts?inXI.length:null,starts:starts?inXI.reduce((sum,r)=>sum+r.starts[id],0):null});
}
console.table(report.sort((a,b)=>b.CA-a.CA));
if (process.argv[4]) {
  const csv = [Object.keys(report[0]),...report.map(row=>Object.values(row))];
  fs.writeFileSync(process.argv[4],csv.map(row=>row.map(v=>typeof v==="string"?'"'+v.replaceAll('"','""')+'"':v).join(",")).join("\n")+"\n");
}
