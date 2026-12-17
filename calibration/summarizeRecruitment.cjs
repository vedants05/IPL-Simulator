// Usage: node calibration/summarizeRecruitment.cjs before.jsonl after1.jsonl after2.jsonl
const fs = require("node:fs");
const assert = require("node:assert/strict");
const read = file => fs.readFileSync(file,"utf8").trim().split(/\r?\n/).map(JSON.parse);
const [original,...files] = process.argv.slice(2);
const before = read(original);
const after = files.flatMap(read).sort((a,b)=>a.i-b.i);
assert.equal(new Set(after.map(r=>r.i)).size,after.length);
assert(after.every(r=>Object.keys(r.plans).length===10));
const matched = after.filter(r=>before.some(b=>b.i===r.i));
assert.equal(matched.length,before.length);
const isYouth = sale => sale[3]<=23 && sale[4]>=88;
const war = sale => sale[1]>=2;
const sum = ns => ns.reduce((a,b)=>a+b,0);
function lotStats(lots){
  const prices = lots.map(s=>s[0]).filter(Boolean).sort((a,b)=>a-b);
  return {
    listed:lots.length, sold:prices.length, wars:lots.filter(war).length,
    meanSaleCr:prices.length ? +(sum(prices)/prices.length/100).toFixed(2) : null,
    maxCr:Math.max(0,...prices)/100,
    atLeast10Cr:prices.filter(p=>p>=1000).length, atLeast20Cr:prices.filter(p=>p>=2000).length,
    atLeast28Cr:prices.filter(p=>p>=2800).length
  };
}
function summarize(runs) {
  const lots = runs.map(r=>Object.values(r.sales));
  const plans = runs.map(r=>Object.values(r.plans));
  const reviews = runs.flatMap(r=>Object.values(r.reviews||{}));
  const grades={};
  for(const [grade] of reviews) grades[grade]=(grades[grade]||0)+1;
  const watched = {};
  for(const name of ["Siddharth Joon","Matheesha Pathirana","Ben Stokes"]){
    const id=name.toLowerCase().replace(" ","-");
    const overlap=runs.filter(r=>Object.values(r.plans).filter(([main,prospects])=>
      name==="Siddharth Joon" ? prospects.includes(id) : main===id).length>=2);
    watched[name]={...lotStats(runs.map(r=>r.sales[name]).filter(Boolean)),
      ...(reviews.length ? {twoOrMoreShortlistsForJoonOrAllOutForSeniors:lotStats(overlap.map(r=>r.sales[name]))} : {})};
  }
  return {
    auctions:runs.length, squadsBelowMinimum:runs.flatMap(r=>r.short).length,
    auctionsWithYouthWar:lots.filter(list=>list.some(s=>isYouth(s)&&war(s))).length,
    auctionsWith28CrSale:lots.filter(list=>list.some(s=>s[0]>=2800)).length,
    youth:lotStats(lots.flat().filter(isYouth)),watched,
    ...(reviews.length ? {
      allOutPlans:plans.flat().filter(p=>p[0]).length,
      allOutWins:reviews.filter(r=>r[4]).length,
      sharedAllOutAuctions:plans.filter(ps=>ps.some(([id])=>id&&ps.filter(([other])=>id===other).length>=2)).length,
      roleGoals:sum(reviews.map(r=>r[1])), met:sum(reviews.map(r=>r[2])), improved:sum(reviews.map(r=>r[3])),grades
    } : {})
  };
}
console.log(JSON.stringify({
  setup:"2027 opening mini auction, local roster and staff snapshots plus reviewed players, GT delegated, seed 1234567 + index * 99991",
  definitions:"War = at least two franchises bid at or above 5 Cr in the recorded sale trail. Youth = age <= 23, batting or bowling potential >= 88. Means exclude unsold lots. All frequencies are observed counts.",
  before:summarize(before), sameSeeds:summarize(matched), expanded:summarize(after)
},null,2));
