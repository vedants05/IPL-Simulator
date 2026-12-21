// node calibration/compareMegaPurses.cjs <before-directory> <after-directory>
const fs = require("node:fs");
const assert = require("node:assert/strict");
const path = require("node:path");

function read(dir) {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
  const rows = fs.readFileSync(path.join(dir, "auctions.jsonl"), "utf8").trim().split(/\r?\n/).map(JSON.parse);
  assert.equal(manifest.mode, "matches");
  assert.equal(rows.length, manifest.n * manifest.seasons);
  for (const row of rows) {
    assert.equal(row.matches, 74);
    assert.deepEqual(row.violations, []);
    assert.deepEqual(row.short, []);
  }
  return rows;
}
const [before, after] = process.argv.slice(2).map(read);
const key = row => row.seedIndex + "/" + row.economy.season;
const revised = new Map(after.map(row => [key(row), row]));
assert.equal(revised.size, after.length);
assert.equal(new Set(before.map(key)).size, before.length);
assert.equal(before.length, after.length);
assert(before.some(x => x.economy.season === 2028));
let sameMini = 0;
for (const row of before) {
  const other = revised.get(key(row));
  assert(other, "Missing " + key(row));
  if (row.economy.season === 2027) {
    assert.deepEqual(other, row, "Opening mini changed at " + key(row));
    sameMini++;
  }
  if (row.economy.season === 2028) {
    for (const [id, club] of Object.entries(row.finances)) {
      assert.equal(other.finances[id].opening, club.opening);
      assert.deepEqual(other.retention[id], row.retention[id]);
    }
  }
}
assert(sameMini > 0);
console.log("Identical complete opening minis", sameMini);
const mega = rows => rows.filter(row => row.economy.type === "mega");
const teams = Object.keys(before[0].finances);
function summarize(rows, team) {
  const clubs = mega(rows).flatMap(row => team ? [row.finances[team]] : Object.values(row.finances));
  const cash = clubs.map(c => c.remaining / 100).sort((a,b) => a-b);
  const total = field => clubs.reduce((s,c) => s+c[field], 0);
  const n = cash.length;
  assert(n > 0);
  return {
    n, spentPct: (100 * (1 - total("remaining") / total("opening"))).toFixed(2),
    meanCr: (total("remaining") / n / 100).toFixed(2),
    medianCr: ((cash[Math.floor((n-1)/2)] + cash[Math.floor(n/2)]) / 2).toFixed(2),
    under1: cash.filter(c => c < 1).length, under2: cash.filter(c => c < 2).length,
    over5: cash.filter(c => c > 5).length, over10: cash.filter(c => c > 10).length,
    over20: cash.filter(c => c > 20).length, maxCr: cash.at(-1),
  };
}
for (const [label, rows] of [["Before", before], ["After", after]]) {
  const auctions = mega(rows);
  console.log(label, {
    runs: auctions.length,
    bids: auctions.reduce((s,x) => s+x.called.bids, 0),
    smallestSquad: Math.min(...auctions.flatMap(x => x.sizes)),
    mostOverseas: Math.max(...auctions.flatMap(x => Object.values(x.finances).map(f => f.overseas))),
    supplemental: auctions.reduce((s,x) => s+x.supplemental, 0),
    expensiveOutsideRotation: auctions.reduce((s,x) => s+x.excluded.length, 0),
  });
  console.table(Object.fromEntries([["All", summarize(rows)], ...teams.map(t => [t, summarize(rows,t)])]));
}
