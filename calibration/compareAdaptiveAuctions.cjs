// node calibration/compareAdaptiveAuctions.cjs tmp/pace-v7 tmp/adaptive-opening1 tmp/adaptive-career1
const fs=require("node:fs");
const path=require("node:path");
const assert=require("node:assert/strict");
const [baseline,candidate,...careers]=process.argv.slice(2);
function load(dir) {
  const rows=fs.readFileSync(path.join(dir,"auctions.jsonl"),"utf8").trim().split(/\r?\n/).map(JSON.parse);
  for(const r of rows) {
    assert.equal(r.matches,74);
    assert.deepEqual(r.violations,[]);
    assert.deepEqual(r.short,[]);
    assert.equal(Object.keys(r.finances).length,10);
  }
  return rows;
}
function summary(rows) {
  const clubs=rows.flatMap(r=>Object.values(r.finances));
  const left=clubs.map(c=>c.remaining);
  return {auctions:rows.length,meanLeftCr:(left.reduce((s,v)=>s+v,0)/clubs.length/100).toFixed(2),
    maxLeftCr:Math.max(...left)/100,left10Cr:left.filter(v=>v>=1000).length,
    sales20Cr:rows.flatMap(r=>Object.values(r.sales)).filter(s=>s[0]>=2000).length,
    outsideRotation10Cr:rows.flatMap(r=>r.excluded).length,
    outsideRotationNoStarts10Cr:rows.flatMap(r=>r.excluded.filter(t=>!r.starts[t[1]])).length};
}
const opening=d=>load(d).filter(r=>r.economy.season===2027);
const before=opening(baseline), after=opening(candidate);
assert.deepEqual(before.map(r=>r.seedIndex),after.map(r=>r.seedIndex));
assert.equal(new Set(after.map(r=>r.seedIndex)).size,after.length);
console.table({baseline:summary(before),candidate:summary(after)});
for(const dir of careers){
  const rows=load(dir);
  console.table(Object.fromEntries(["mini","mega"].map(type=>[type,rows.filter(r=>r.economy.type===type)])
    .filter(([,group])=>group.length).map(([type,group])=>[type,summary(group)])));
}
