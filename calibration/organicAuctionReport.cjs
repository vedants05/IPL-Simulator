// node calibration/organicAuctionReport.cjs <baseline> <paired> <holdout> <career> <baseline-career> <output-dir>
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

const [priorDir, pairedDir, holdoutDir, careerDir, priorCareerDir, output] = process.argv.slice(2);
if (!output) throw Error("Supply all five audit directories and an output directory");
function read(dir) {
  const rows = fs.readFileSync(path.join(dir, "auctions.jsonl"), "utf8").trim().split(/\r?\n/).map(JSON.parse);
  for (const r of rows) {
    assert.ok(r.local);
    assert.deepEqual(r.violations, []);
    assert.deepEqual(r.short, []);
    assert.equal(Object.keys(r.finances).length, 10);
    const clubs = Object.values(r.finances);
    assert.ok(clubs.every(t => t.remaining >= 0));
    assert.equal(clubs.reduce((s, t) => s + t.remaining, 0), r.economy.left);
    assert.equal(clubs.reduce((s, t) => s + t.opening - t.remaining, 0), r.economy.spent);
  }
  return rows;
}
const [prior, paired, holdout, careers, oldCareers] = [priorDir, pairedDir, holdoutDir, careerDir, priorCareerDir].map(read);
const opening = paired.concat(holdout);
const seeds = rows => rows.map(r => r.seedIndex);
assert.deepEqual(seeds(prior), seeds(paired));
assert.deepEqual(prior.map(r => r.marketSeed), paired.map(r => r.marketSeed));
assert.deepEqual(seeds(opening), opening.map((r, i) => i));
assert.ok(opening.every(r => r.economy.season === 2027 && r.economy.type === "mini"));
assert.ok([...careers, ...oldCareers].every(r => r.matches === 74));
for (const r of opening) {
  for (const s of Object.values(r.sales)) {
    if (s[0]) assert.ok(r.selection?.[s[8]], "No rotation result for " + s[8]);
  }
}
const reference = new Map();
for (const line of fs.readFileSync(path.join(__dirname, "results", "opening-auction-2027.csv"), "utf8").trim().split(/\r?\n/).slice(1)) {
  const [name, outcome, price] = line.split(",");
  if (outcome === "Sold") reference.set(name, Number(price));
}
assert.equal(reference.size, 68);
const sum = a => a.reduce((s, x) => s + x, 0);
const avg = a => a.length ? sum(a) / a.length : null;
const quantile = (arr, p = .5) => {
  if (!arr.length) return null;
  const a = arr.slice().sort((x, y) => x - y);
  const i = p * (a.length - 1), lo = Math.floor(i);
  return a[lo] + (i - lo) * (a[Math.ceil(i)] - a[lo]);
};
const fmt = v => v == null ? "—" : v.toFixed(2);
const pct = (n, d) => d ? (100 * n / d).toFixed(1) + "%" : "—";
const money = v => v == null ? "—" : fmt(v / 100);
const count = (a, fn) => a.filter(fn).length;
const profiles = rows => {
  const data = new Map();
  for (const r of rows) for (const [name, s] of Object.entries(r.sales)) {
    const key = s[8].startsWith("regen-") ? "Generated players (pooled)" : name;
    if (!data.has(key)) data.set(key, { prices: [], bidders: [], clubs: new Set(), wars: 0, selected: 0, lots: 0, base: 0, ask: [], age: s[3], role: s[9], origin: s[10] });
    const a = data.get(key);
    a.lots++;
    a.ask.push(r.reserves[s[8]]);
    if (!s[0]) continue;
    a.prices.push(s[0]);
    a.bidders.push(s[5]);
    a.clubs.add(s[2]);
    if (s[0] === r.reserves[s[8]]) a.base++;
    if (s[7] >= 2) a.wars++;
    if (r.selection?.[s[8]]?.rotation) a.selected++;
  }
  return data;
};
const old = profiles(prior), revised = profiles(paired), full = profiles(opening), unseen = profiles(holdout);
const common = [...reference.keys()].filter(k => [old, revised].every(m => m.get(k)?.prices.length));
const priceGap = data => common.every(k => data.get(k)?.prices.length)
  ? avg(common.map(k => Math.abs(quantile(data.get(k).prices) / 100 - reference.get(k)))) : null;
const sales = rows => rows.flatMap(r => Object.values(r.sales).filter(s => s[0]).map(s => ({ amount: s[0], ask: r.reserves[s[8]], bidders: s[5], war: s[7] >= 2, os: s[10] === "Overseas" })));
const teams = (rows, club) => rows.flatMap(r => club ? [r.finances[club]] : Object.values(r.finances));
const lines = [];
function table(header, rows) {
  for (const row of [header, header.map(() => "---"), ...rows]) lines.push("| " + row.join(" | ") + " |");
  lines.push("");
}

lines.push("# Auction calibration", "",
  "The first " + paired.length + " opening auctions use the same market seeds as the preserved baseline. A further " + holdout.length + " consecutive seeds test the revised rules independently. The revised opening roster includes the approved change to Uday Saharan’s batting from 66/80 to 73/85, so the paired results capture both roster and bidding changes.",
  "", "Prices and purses are in ₹ Cr. The [official IPL 2027 auction](https://www.iplt20.com/auction/2027/sold) recorded 68 sales including 21 overseas players and ₹223.25 Cr spent. The reference prices come from the first three columns of the project's [historical comparison](opening-auction-2027.csv). They are used only for reporting. One auction is a point of comparison for a distribution.",
  "", "## Opening market", "");
const groups = [prior, paired, holdout, opening];
const descriptors = ["Previous", "Matched", "New seeds", "All revised"];
const metrics = groups.map(rows => {
  const a = sales(rows), t = teams(rows), balances = t.map(c => c.remaining), perAuction = fn => fmt(count(a, fn) / rows.length);
  return {
    "Auctions": rows.length,
    "League spend": money(avg(rows.map(r => r.economy.spent))),
    "Sales": fmt(a.length / rows.length),
    "Overseas sales": perAuction(s => s.os),
    "Sales at base": perAuction(s => s.ask === s.amount),
    "Sales at or below 0.50": perAuction(s => s.amount <= 50),
    "Sales above 10": perAuction(s => s.amount > 1000),
    "Two or more bidders at 10+": perAuction(s => s.war),
    "Sales at 20+": perAuction(s => s.amount >= 2000),
    "Average highest price": money(avg(rows.map(r => r.economy.highest))),
    "Average closing purse": money(avg(balances)),
    "Median closing purse": money(quantile(balances)),
    "90th percentile purse": money(quantile(balances, .9)),
    "Clubs left with at least 10": pct(count(balances, x => x >= 1000), t.length),
    "Clubs left with at least 20": pct(count(balances, x => x >= 2000), t.length),
    "Clubs left with at least 30": pct(count(balances, x => x >= 3000), t.length),
    "Clubs left with less than 2": pct(count(balances, x => x < 200), t.length),
    "Clubs naming an all-out target": pct(count(t, x => x.focus), t.length),
    "Signings at 10+ outside final rotation": fmt(sum(rows.map(r => r.excluded.length)) / rows.length),
    "Share of 10+ signings outside rotation": pct(sum(rows.map(r => r.excluded.length)), count(a, x=>x.amount>=1000)),
    "Average XI rating change": fmt(avg(rows.flatMap(r=>r.economy.xiChange))),
    "Mean absolute price difference": fmt(priceGap(profiles(rows))),
  };
});
table(["Per auction or club", ...descriptors], Object.keys(metrics[0]).map(k => [k, ...metrics.map(m => m[k])]));
lines.push("The price difference compares the median when sold with the reference, giving each of the same " + common.length + " players equal weight. A player must sell at least once in both matched samples. A dash for the smaller sample means at least one of those players did not sell. The player table also shows how often they sold. Rotation covers both toss plans and their Impact Players. It measures projected selection immediately after the auction.", "",
  "## Franchises", "");
const clubs = Object.keys(opening[0].finances).sort();
table(["Club", "Opening", "Previous left", "Matched left", "All revised left", "Median", "P90", "20+ left", "Avg squad", "All-out", "Won target"], clubs.map(k => {
  const t = teams(opening, k), cash = t.map(z => z.remaining);
  const targets = opening.filter(r => r.finances[k].focus);
  return [k, money(t[0].opening), ...[prior, paired, opening].map(a => money(avg(teams(a, k).map(z => z.remaining)))),
    money(quantile(cash)), money(quantile(cash, .9)), pct(count(cash, x => x >= 2000), cash.length),
    fmt(avg(t.map(z => z.squadSize))), pct(targets.length, t.length), targets.length ? pct(count(targets, r => r.reviews[k][4]), targets.length) : "—"];
}));
lines.push("## Continued careers", "",
  "The final build was checked through 2029 in two careers with 74 simulated IPL matches per season. Opening auctions are excluded from later mini averages. Earlier trials through 2035 exposed recurring high balances in later mini auctions. Those trials used earlier builds and are excluded here. Further long-term testing is needed. The same starting seeds diverge naturally after the first auction, so later seasons compare outcomes across different squads.", "");
const later = (a, type) => a.filter(x => x.economy.type === type && x.economy.season > 2027);
const series = rows => {
  const t = teams(rows), cash = t.map(x => x.remaining);
  return [rows.length, fmt(avg(rows.map(x => x.economy.sold))), money(avg(rows.map(x => x.economy.spent))),
  money(avg(cash)), money(quantile(cash, .9)), money(Math.max(...cash)), pct(count(cash, v => v >= 2000), cash.length),
  pct(count(t, x => x.focus), t.length), sum(rows.map(x => x.excluded.length))];
};
table(["Sample", "Auctions", "Sold", "Spent", "Mean left", "P90 left", "Max left", "20+ left", "All-out", "Total 10+ out of rotation"],
  ["mini", "mega"].flatMap(kind => [["Previous " + kind, ...series(later(oldCareers, kind))], ["Revised " + kind, ...series(later(careers, kind))]]));
const appearances = (rows, threshold) => {
  const sample = rows.flatMap(r => Object.entries(r.sales)
    .filter(([,s]) => s[0] >= threshold)
    .map(([name,s]) => ({
      name, club: s[2], season: r.economy.season, seed: r.seedIndex, price: s[0],
      starts: r.starts[s[8]] ?? 0, matches: r.appearances[s[8]] ?? 0,
      projected: r.selection?.[s[8]]?.rotation,
    })));
  return [sample.length, count(sample, x => x.matches === 0), count(sample, x => x.matches >= 7),
    fmt(avg(sample.map(x => x.matches))), fmt(avg(sample.map(x => x.starts)))];
};
const careerGroups = [
  ["Opening mini", careers.filter(r => r.economy.season === 2027)],
  ["Later mini", later(careers, "mini")], ["Mega", later(careers, "mega")],
];
const usage = careerGroups.map(([label, rows]) => [label, ...appearances(rows, 1000)]);
lines.push("### Playing time after a purchase of at least ₹10 Cr", "",
  "This table uses actual lineups and match statistics during the season following each auction. An Impact Player can appear without starting. Injuries, availability and form can change both counts.", "");
table(["Auction", "Signings", "No matches", "7+ matches", "Mean appearances", "Mean starts"], usage);
const largeBalances = later(careers, "mini").flatMap(r => clubs.flatMap(club => {
  const account = r.finances[club];
  if (account.remaining < 2000) return [];
  const lots = new Map(Object.entries(r.sales).map(([name,s]) => [s[8], {name,s}]));
  const buys = [...lots.values()].filter(x => x.s[2]===club);
  const biggest = r.decisions.filter(d => d[0]===club && d[3]>0 &&
    lots.get(d[1])?.s[0] && lots.get(d[1]).s[2]!==club).sort((a,b)=>b[3]-a[3])[0];
  const bid = biggest && lots.get(biggest[1]);
  return [[r.seedIndex, r.economy.season, club, money(account.opening), money(account.remaining),
    account.startOverseas, buys.length, count(buys, x => r.selection[x.s[8]]?.rotation), account.squadSize,
    bid ? bid.name : "—", biggest ? money(biggest[3]) : "—", bid ? money(bid.s[0]) : "—"]];
}));
if (largeBalances.length) {
  lines.push("### Later mini auctions with at least ₹20 Cr left", "",
    "The missed player is the highest recorded ceiling for a rival purchase. A ceiling can be higher than the sale price and still fall short of the next legal bid. A dash means no qualifying offer was captured by the audit.", "");
  table(["Seed","Season","Club","Open","Left","Overseas at start","Bought","In rotation","Squad","Missed player","Ceiling","Sale"],largeBalances);
}
lines.push("## Players", "",
  "Medians and percentiles include only completed sales. A dash means the player did not register or did not sell in that sample. Selection is the percentage of signings in the team's final rotation. A bidding war here requires at least two franchises to actually bid at ₹10 Cr or higher. The [full player data](organic-auction-players.csv) also include unsold players, bidder counts and the separate samples.", "");

const names = [...new Set([...full.keys(), ...old.keys(), ...reference.keys()])].sort((a, b) =>
  (reference.get(b) ?? 0) - (reference.get(a) ?? 0) || (quantile(full.get(b)?.prices ?? []) ?? 0) - (quantile(full.get(a)?.prices ?? []) ?? 0) || a.localeCompare(b));
const median = (map, k) => money(quantile(map.get(k)?.prices ?? []));
const summaryRow = k => {
  const a = full.get(k);
  return [k, fmt(reference.get(k)), median(old, k), median(revised, k), median(unseen, k), a ? pct(a.prices.length, a.lots) : "—",
    money(quantile(a?.prices ?? [], .10)), median(full, k), money(quantile(a?.prices ?? [], .90)),
    a?.prices.length ? pct(a.wars, a.prices.length) : "—", a?.prices.length ? pct(a.selected, a.prices.length) : "—"];
};
const header = ["Player", "Reference", "Previous", "Matched", "New seeds", "Sold", "P10", "Median", "P90", "Wars", "Selected"];
table(header, names.filter(k => reference.has(k) || (quantile(full.get(k)?.prices ?? []) ?? 0) >= 200 || (quantile(old.get(k)?.prices ?? []) ?? 0) >= 200).map(summaryRow));
const csv = [[...header, "Lots", "Sales", "Base median", "At base", "Average bidders", "Winning clubs", "Average sold price", "Highest", "Expected spend per registration", "Role", "Origin", "Age"], ...names.map(k => {
  const a = full.get(k);
  return [...summaryRow(k), a?.lots ?? 0, a?.prices.length ?? 0, money(quantile(a?.ask ?? [])), a?.base ?? 0,
  fmt(avg(a?.bidders ?? [])), a?.clubs.size ?? 0, money(avg(a?.prices ?? [])), a?.prices.length ? money(Math.max(...a.prices)) : "—",
  a ? money(sum(a.prices) / a.lots) : "—", ...(a && !k.startsWith("Generated players (") ? [a.role, a.origin, a.age] : ["", "", ""])];
})];
fs.mkdirSync(output, { recursive: true });
fs.writeFileSync(path.join(output, "organic-auction-players.csv"), csv.map(row => row.map(v => '"' + String(v).replaceAll('"', '""') + '"').join(",")).join("\n") + "\n");
fs.writeFileSync(path.join(output, "organic-auction-calibration.md"), lines.join("\n") + "\n");
// Embed both the data and the game's fonts. The report opens offline,
// without a running game, network request or access to a career save.
const dashboard = {
  n: opening.length, paired: paired.length, common: common.length, metrics, usage,
  careerCount: careers.length, chains: new Set(seeds(careers)).size,
  clubs: clubs.map(name => {
    const t = teams(opening, name);
    const cash = t.map(x => x.remaining / 100);
    return {
      name, opening: t[0].opening / 100,
      before: avg(teams(prior, name).map(x => x.remaining / 100)),
      after: avg(cash), p90: quantile(cash, .9),
      large: pct(count(cash, v => v >= 20), cash.length),
      size: avg(t.map(x => x.squadSize)), os: avg(t.map(x => x.overseas)),
      focus: pct(count(t, x => x.focus), t.length),
    };
  }),
  years: [...new Set(careers.map(r => r.economy.season))].sort((a, b) => a - b).map(year => {
    const rows = careers.filter(r => r.economy.season === year);
    const values = series(rows);
    return [year, rows[0].economy.type, ...values.slice(0, 6), values.at(-1)];
  }),
  players: names.filter(k => full.has(k) && !k.startsWith("Generated players (")).map(k => {
    const a = full.get(k);
    const bins = [a.lots - a.prices.length, 0, 0, 0, 0, 0, 0];
    for (const v of a.prices) bins[1 + count([100, 200, 500, 1000, 2000], limit => v > limit)]++;
    assert.equal(sum(bins), a.lots);
    return {
      name: k, origin: a.origin, role: a.role, lots: a.lots, sold: a.prices.length,
      clubs: a.clubs.size, atBase: a.base, bins, base: money(quantile(a.ask)),
      previous: median(old, k), median: median(full, k), low: money(quantile(a.prices, .1)),
      high: money(quantile(a.prices, .9)), real: fmt(reference.get(k)),
      max: a.prices.length ? money(Math.max(...a.prices)) : "—",
      wars: pct(a.wars, a.prices.length), rotation: pct(a.selected, a.prices.length),
    };
  }),
};
const fonts = [
  ["Anton", 400, "anton"], ["Barlow", 400, "barlow-400"],
  ["Barlow", 700, "barlow-700"], ["Mono", 700, "space-mono-700"],
].map(([family, weight, filename]) => {
  const data = fs.readFileSync(path.join(__dirname, "../app/fonts", filename + "-latin.woff2")).toString("base64");
  return "@font-face{font-family:" + family + ";font-weight:" + weight + ";src:url(data:font/woff2;base64," + data + ") format('woff2')}";
}).join("\n");
const html = fs.readFileSync(path.join(__dirname, "organicAuctionDashboard.html"), "utf8")
  .replace("/* LOCAL_FONTS */", () => fonts)
  .replace("__AUCTION_DATA__", () => JSON.stringify(dashboard).replaceAll("<", "\\u003c"));
fs.writeFileSync(path.join(output, "organic-auction.html"), html);
console.log(lines.slice(0, 33).join("\n"));
