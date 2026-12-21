// node calibration/compareOpeningBids.cjs <baseline batch> <candidate batch>
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

function read(directory) {
  const lines = fs.readFileSync(path.join(directory, "auctions.jsonl"), "utf8").trim().split("\n");
  return lines.map(line => JSON.parse(line)).filter(row => row.economy.season === 2027);
}

const [before, after] = process.argv.slice(2).map(read);
assert(before.length && after.length);
assert.deepEqual(before.map(r => r.seedIndex), after.map(r => r.seedIndex));
for (const row of [...before, ...after]) {
  assert.equal(row.violations.length + row.short.length, 0);
}

function summarize(rows) {
  const sales = rows.flatMap(row => Object.values(row.sales));
  const young = sales.filter(r => r[10] === "Indian" && r[3] <= 24 && r[4] >= 87);
  const generated = young.filter(r => r[8].startsWith("regen-"));
  const clubs = rows.flatMap(row => Object.values(row.finances));
  const balances = clubs.map(c => c.remaining).sort((a,b) => a-b);
  const meanCr = values => values.length
    ? (values.reduce((a,b) => a+b, 0) / values.length / 100).toFixed(2) : null;
  // The audit records distinct bidders above each threshold, including
  // the winner. A large uncontested bid does not qualify as a contest.
  return {
    auctions: rows.length,
    sales20: sales.filter(r => r[0] >= 2000).length,
    auctionsWithout20: rows.filter(row => !Object.values(row.sales).some(r => r[0] >= 2000)).length,
    contests10: sales.filter(r => r[7] >= 2).length,
    youngLots: young.length,
    youngContests5: young.filter(r => r[1] >= 2).length,
    youngContests10: young.filter(r => r[7] >= 2).length,
    generatedLots: generated.length,
    generatedContests5: generated.filter(r => r[1] >= 2).length,
    generatedMeanIncludingUnsold: meanCr(generated.map(r => r[0])),
    remainingPerClub: meanCr(clubs.map(c => c.remaining)),
    p90RemainingCr: balances[Math.ceil(.9*balances.length)-1]/100,
    clubsUnder2: clubs.filter(c => c.remaining < 200).length,
    clubsWith10Left: clubs.filter(c => c.remaining >= 1000).length,
    clubsWith15Left: clubs.filter(c => c.remaining >= 1500).length,
    clubsWith20Left: clubs.filter(c => c.remaining >= 2000).length,
  };
}
console.table({before: summarize(before), after: summarize(after)});
