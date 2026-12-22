// node calibration/developmentReport.cjs tmp/ability-careers [--preview]
// The preview permits partial batches and only writes inside the run directory.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { gunzipSync } = require("node:zlib");
const root = process.argv[2] || "tmp/ability-careers";
const preview = process.argv.includes("--preview");
const candidate = process.env.DEV_CANDIDATE || "verified";
const folder = group => group === "recovery" && candidate !== "final" ? candidate + "-recovery" : group;
const destination = preview ? root : "calibration/results";
const sum = (items, fn) => items.reduce((total, row) => total + fn(row), 0);
const mean = (items, fn = x => x) => items.length ? sum(items, fn) / items.length : NaN;
const avg = (items, key) => mean(items, row => row[key]);
const fmt = (value, digits = 1) => Number.isFinite(value) ? value.toFixed(digits) : "—";
const pct = (items, fn) => items.length ? fmt(mean(items, fn) * 100) + "%" : "—";
const count = (items, fn) => items.filter(fn).length;
const ca = p => Math.max(p.bat, p.bowl);
const pa = p => Math.max(p.paBat, p.paBowl);
const next = p => Math.max(p.nextBat, p.nextBowl);
const delta = p => p.bat >= p.bowl ? p.nextBat - p.bat : p.nextBowl - p.bowl;
const balls = overs => Math.floor(overs) * 6 + Math.round(10 * (overs % 1));
const read = f => JSON.parse(gunzipSync(fs.readFileSync(f)));
const range = (first, last) => Array.from({length:last - first + 1}, (_, i) => first + i);
const years = range(2027, 2047);
const basic = range(0, 19), holdout = range(30, 33), resumed = range(4, 7);
const groups = [["baseline", basic], [candidate, basic], ["control-ext", holdout],
  [candidate + "-ext", holdout], ["recovery", resumed]];
const all = [], trajectories = {}, changes = {}, exits = {}, signatures = {};
const filename = (group, seed, year) => path.join(root, folder(group), seed + "-" + year + ".json.gz");
const collect = (map, key, value) => (map[key] ??= []).push(value);
const ageGroups = [[0,22], [23,26], [27,29], [30,31], [32,33], [34,35], [36,37], [38,Infinity]];
const ageLabel = ([start,end]) => start === 0 ? "22 or younger" : !Number.isFinite(end) ? "38+" : start + "–" + end;
const note = (group, label, p) => collect(changes[group], label, delta(p));
const formBands = ["Clearly below", "Below", "Met", "Above", "Clearly above"];
const formBand = score => formBands[score <= .85 ? 0 : score <= .95 ? 1 : score < 1.05 ? 2 : score < 1.15 ? 3 : 4];
const example = [];

function summarize(group, result, players) {
  const {seed,year,rows,sales,clubs,auction,first,matches,retirements} = result;
  const isNew = group !== "baseline" && group !== "control-ext";
  assert.equal(matches, 74);
  assert.equal(clubs.length, 10);
  assert.equal(sum(rows, p => p.starts), matches * 22);
  assert.equal(new Set(rows.map(p => p.id)).size, rows.length);
  assert.equal(new Set(clubs.map(t => t.id)).size, clubs.length);
  assert.ok(clubs.every(t => t.purse >= 0 && t.size <= 25));
  const stats = rows.map(p => p.match).filter(Boolean);
  const runs = sum(stats, p => p.runs);
  const bowled = sum(stats, p => balls(p.oversBowled));
  const spells = stats.map(p=>p.bestBowling.split("/").map(Number));
  const atLeast = value => count(rows, p => ca(p) >= value);
  const upper = rows.filter(p => ca(p) >= 90);
  const audit = result.domesticAudit;
  const outcome = {
    group,seed,year,auction,matches,players:rows.length,at76:atLeast(76),at80:atLeast(80),at85:atLeast(85),
    at87:atLeast(87),at90:upper.length,at93:atLeast(93),at95:atLeast(95),at98:atLeast(98),
    maximum:Math.max(...rows.map(ca)), at93to94:atLeast(93)-atLeast(95),at99:atLeast(99),
    eliteBat:count(upper, p => p.bat >= p.bowl), eliteBowl:count(upper,p => p.bowl > p.bat),
    domestic90:count(upper,p => p.domestic), generated90:count(upper,p => p.gen),
    age35at85:count(rows,p => p.age >= 35 && ca(p) >= 85),age39at85:count(rows,p => p.age >= 39 && ca(p) >= 85),
    u27pa90:count(rows,p => p.age < 27 && pa(p) >= 90), pa95:count(rows,p => pa(p) >= 95),
    xi:sum(rows,p => p.starts * ca(p)) / (22 * matches), first,
    average:runs / sum(stats,p => p.dismissals), strike:100 * runs / sum(stats,p => p.balls),
    economy:6 * sum(stats,p => p.runsConceded) / bowled, wickets:sum(stats,p => p.wickets) / (2 * matches),
    topRuns:Math.max(...stats.map(p => p.runs)), topWickets:Math.max(...stats.map(p => p.wickets)),
    centurions:count(stats,p=>p.highestScore>=100),fiveWicketBowlers:count(spells,([w])=>w>=5),
    cheapBest:count(spells,([w,r])=>w>=3 && r<10),
    sold:sales.length, avgPrice:mean(sales,s => s[2]) / 100, sales20:count(sales,s => s[2] >= 2000),
    purse:avg(clubs,"purse") / 100, retained:mean(clubs,t => t.retained.length),squad:avg(clubs,"size"),
    uncontracted80:count(rows,p => p.domestic && !p.team && ca(p) >= 80),
    withdrawn80:audit?.filter(p=>p.withdrawn).length,unsold80:audit?.filter(p=>!p.withdrawn && p.unsold).length,
    otherUncontracted80:audit?.filter(p=>!p.withdrawn && !p.unsold).length,
    international:result.international ?? 0, domestic:result.domestic ?? 0,
  };
  if (audit) assert.equal(outcome.uncontracted80, audit.length);
  for (const v of Object.values(outcome)) if (typeof v === "number") assert.ok(Number.isFinite(v), group + " " + seed + " " + year);
  all.push(outcome);
  if (retirements && seed >= 2) for (const exit of retirements) {
    if (exit.reason === "natural") exits[group].push(exit.age);
  }
  for (const p of rows) {
    if (isNew) {
      assert.ok(p.nextBat <= p.nextPaBat && p.nextBowl <= p.nextPaBowl);
      assert.ok(p.nextBat >= 0 && p.nextBowl >= 0 && p.nextPaBat <= 99 && p.nextPaBowl <= 99);
      assert.ok(Object.values(p.development).every(x => typeof x === "boolean" || Number.isFinite(x)));
      assert.ok(p.evidence.confidence >= 0 && p.evidence.confidence <= 1 && Number.isFinite(p.evidence.score));
      assert.ok(p.longevity >= 1 && p.longevity <= 99);
      assert.equal(p.development.abilityChange,delta(p));
      if (group === candidate && seed === 5 && year <= 2032 && p.id === "vaibhav-suryavanshi") {
        example.push([year,p.age,p.match?.matches ?? 0,p.match?.runs ?? 0,p.match?.balls ?? 0,
          p.bat,p.nextBat,p.nextPaBat,formBand(p.evidence.score)]);
      }
      if (ca(p) >= 90 && p.age <= 32 && p.evidence.confidence >= .75) {
        note(group,formBand(p.evidence.score),p);
        if ((p.bat >= p.bowl ? p.paBat : p.paBowl) > ca(p)) note(group,formBand(p.evidence.score) + " with potential",p);
      }
    }
    const item = players[p.id] ??= { seed, age:p.age, year, gen:p.gen, pa:pa(p), first:ca(p), peak:ca(p),
      years:0, years95:0, run:0, longest:0, longevity:p.longevity };
    if (isNew) assert.equal(item.longevity, p.longevity, "Longevity changed " + p.id);
    item.years++;
    item.peak = Math.max(item.peak,ca(p),next(p));
    item.run = ca(p) >= 90 ? item.run + 1 : 0;
    item.longest = Math.max(item.run, item.longest);
    if (ca(p) >= 95) item.years95++;
    if (p.age === 30 && ca(p) >= 82) item.from30 = ca(p);
    if (item.from30 && p.age > 30 && p.age <= 38) {
      item.from30 = Math.max(item.from30, ca(p));
      if (ca(p) <= item.from30 - 2) item.downTwo ??= p.age;
      item.lastAge = p.age;
    }
    if (ca(p) >= 80) {
      const band = ageGroups.find(([min,max]) => p.age >= min && p.age <= max);
      if (band) note(group, ageLabel(band), p);
      if (p.age >= 32 && p.age <= 35) note(group, p.role, p);
    }
    if (ca(p) >= 90 && p.age <= 32) note(group,"90+, age 32 or younger",p);
    if (ca(p) >= 90 && p.age >= 33) note(group,"90+, age 33 or older",p);
    if (ca(p) >= 85 && ca(p) < 90 && p.age <= 32) note(group,"85–89, age 32 or younger",p);
    if (p.age <= 22 && ca(p) < 80) note(group,"Under 80, age 22 or younger",p);
  }
}

for (const [group,seeds] of groups) {
  changes[group] = {};
  trajectories[group] = [];
  exits[group] = [];
  const manifest = path.join(root,folder(group),"manifest.json");
  if (preview && !fs.existsSync(manifest)) continue;
  const info = JSON.parse(fs.readFileSync(manifest,"utf8"));
  // The original IPL-only batch was frozen before the extra calendars were added.
  assert.equal(info.extended ?? false,group.endsWith("-ext"));
  assert.equal(Boolean(info.resume),group === "recovery");
  signatures[group] = Object.fromEntries(info.inputs);
  for (const seed of seeds) {
    const byId = {};
    for (const year of years) {
      if (group === "recovery" && year < 2037) continue;
      const file = filename(group,seed,year);
      if (preview && !fs.existsSync(file)) break;
      const result = read(file);
      assert.deepEqual([result.seed,result.year],[seed,year]);
      if (group === "recovery" && year === 2037) {
        const original = read(filename("baseline",seed,year));
        const identity = r => Object.fromEntries(r.rows.map(p => [p.id,[p.bat,p.bowl,p.match]]));
        assert.deepEqual(identity(result),identity(original), "Check original ratings and match stats");
      }
      summarize(group,result,byId);
    }
    trajectories[group].push(...Object.values(byId));
  }
}
if (!preview) {
  assert.equal(all.length, 1052);
  for (const [group] of groups) {
    for (const [file,sha] of Object.entries(signatures.baseline)) {
      if (file === "page.tsx" || file === "source.gz") continue;
      assert.equal(signatures[group][file], sha, "Input drift " + file);
    }
    const engine = group === "control-ext" || group === "baseline" ? "baseline" : candidate;
    assert.equal(signatures[group]["source.gz"], signatures[engine]["source.gz"]);
  }
}

const panel = group => all.filter(row => row.group === group);
const original = panel("baseline"), updated = panel(candidate), oldSaves = panel("recovery");
const byYear = (records, year) => records.filter(r => r.year === year);
const late = rows => rows.filter(r => r.year >= 2037);
const revisedForm = band => changes[candidate][band] ?? [];
const span = (rows, key) => {
  const sorted = rows.map(r => r[key]).sort((a,b) => a-b);
  return sorted.length ? fmt(avg(rows,key)) + " (" + sorted[0] + "–" + sorted.at(-1) + ")" : "—";
};
const lines = [];
const line = (...parts) => lines.push(parts.join(" "));
function table(headers, rows) {
  line("");
  line("| " + headers.join(" | ") + " |");
  line("| " + headers.map(() => "---").join(" | ") + " |");
  for (const row of rows) {
    assert.equal(row.length, headers.length);
    line("| " + row.join(" | ") + " |");
  }
  line("");
}
function yearRows(first, second, dates) {
  table(["Season","Old 90+","New 90+","Old 93–94","New 93–94","Old 95+","New 95+","Old peak","New peak"],
    dates.map(year => {
      const a = byYear(first,year), b = byYear(second,year);
      return [year,span(a,"at90"),span(b,"at90"),fmt(avg(a,"at93to94")),fmt(avg(b,"at93to94")),
        fmt(avg(a,"at95"),2),fmt(avg(b,"at95"),2),fmt(avg(a,"maximum")),fmt(avg(b,"maximum"))];
    }));
}
function paired(label, records, minYear = 2037) {
  const subset = records.filter(r => r.year >= minYear);
  return [label,subset.length,fmt(avg(subset,"at90")),pct(subset,r => r.at90 >= 5 && r.at90 <= 10),
    pct(subset,r => r.at90 > 10),pct(subset,r => r.at95 > 0),pct(subset,r => r.at95 > 1),
    pct(subset,r => r.at98 > 0),pct(subset,r => r.at99 > 0),fmt(avg(subset,"maximum"))];
}
function movement(key) {
  return [key,...["baseline",candidate].flatMap(group => {
    const rows = changes[group][key] ?? [];
    return [rows.length,fmt(mean(rows),2),pct(rows,v => v < 0),pct(rows,v => v > 0)];
  })];
}
function changeTable(labels) {
  table(["Group","Old n","Old Δ","Old down","Old up","New n","New Δ","New down","New up"],labels.map(movement));
}
const compare = (metrics, a, b) => table(["Measure","Old","New","Change"],metrics.map(([label,key,digits = 2]) => {
  const x = avg(a,key), y = avg(b,key);
  return [label,fmt(x,digits),fmt(y,digits),fmt(y-x,digits)];
}));

line("# Player development and ageing across 20 IPL careers");
line("");
if (preview) line("**Partial progress only. Batches may have different numbers of completed careers.**");
line("The main comparison covers",original.length,"original seasons and",updated.length,
  "revised seasons. Separate runs include international and domestic matches plus reloads from inflated careers.");
line("Across all panels the simulation played",sum(all,r => r.matches).toLocaleString("en-US"),"IPL fixtures.");
line("");
if (!preview) {
  const old37 = byYear(original,2037), new37 = byYear(updated,2037);
  line("## Findings");
  line("");
  line("- In 2037 the mean number of players at 90+ fell from",fmt(avg(old37,"at90")),"to",fmt(avg(new37,"at90")) +
    ". At 95+ the mean fell from",fmt(avg(old37,"at95"),2),"to",fmt(avg(new37,"at95"),2) + ".");
  line("- Over 2037–2047 the revised mean highest rating was",fmt(avg(late(updated),"maximum")) +
    ". The highest rating across those seasons was",Math.max(...late(updated).map(r=>r.maximum)) +
    ". There were",count(late(updated),r=>r.at95>1),"seasons with more than one 95+ player out of",late(updated).length + ".");
  line("- A clearly below-expectation season led to a visible drop in",pct(revisedForm("Clearly below"),v=>v<0),
    "of well-sampled reviews for players aged 32 or younger starting at 90+. A clearly above-expectation season led to an increase in",
    pct(revisedForm("Clearly above with potential"),v=>v>0),"of reviews with room to grow.");
  const fall = group => pct(trajectories[group].filter(p=>p.lastAge>=35),p=>p.downTwo<=35);
  line("- Among established players rated at least 82 at age 30 and still active at 35, the share who had fallen at least two points from their peak since 30 rose from",
    fall("baseline"),"to",fall(candidate) + ".");
  line("- The four reloaded games kept all existing current ratings on load. After two annual reviews their average count of players at 90+ went from",
    fmt(avg(byYear(oldSaves,2037),"at90")),"to",fmt(avg(byYear(oldSaves,2039),"at90")) + ".");
  line("");
}
line("## What changed in a season review");
line("");
line("- Batting and bowling have separate standards. As a rating rises, the same scorecard earns less credit. For example, the neutral batting score rises from 1.135 at 90 to 1.510 at 99 before adjustments for the league scoring environment. In bowling the corresponding standards are 1.110 and 1.530.");
line("- Batting position, bowling phase, pitch and opposition help put performances in context. The scoring environment uses the current season and up to two earlier seasons. Small samples get less weight. International and SMAT results can help players who get few IPL opportunities, with separate standards for each competition.");
line("- For an established player with complete evidence, the latest three seasons normally contribute 55%, 30% and 15%, newest first. Teenagers and the very highest ratings put more weight on the current season. Earlier form can soften a reversal but cannot erase it.");
line("- Increasing ability slows down as the rating climbs. Potential can change with evidence, including sustained exceptional performances. Coaches, consistency, opportunities, age, injuries and world settings still affect development. Whole points display on the profile and the fraction carries into the next review.");
line("- Each player has a stable ageing profile. Physical decline starts gradually, varies by playing role and pace, and becomes increasingly difficult to offset in the mid to late 30s. The review discounts overlapping losses from age, inactivity and performance.");
line("- Auction and retention projections now use the same age, skill and growth curves. A young player's potential is a ceiling for a projection, with only an attainable share of the improvement valued over a contract.");
line("- Loading an older career preserves current ability. When old data has a potential below current ability, the game raises that invalid potential to the current value. Earlier ratings and past match totals are preserved.");
line("");
line("## How many players reach the top?");
line("");
line("Each count includes all active IPL players in the world database, including free agents. A player counts once, using the higher of batting and bowling current ability at the start of the season. Each column shows the mean across careers. Parentheses show the observed range. Peak is the best player in each save, averaged across saves.");
yearRows(original,updated,years);
line("### Long-run distribution from 2037 through 2047");
line("");
line("The design aim is a typical best player in the low 90s, with exceptional players above that. The 5–10 range is a calibration check. The engine has no headcount limits. The percentages below describe seasons within simulated careers, so adjacent years are correlated.");
table(["Engine","Seasons","Mean 90+","5–10 at 90+",">10 at 90+","Any 95+","Multiple 95+","Any 98+","Any 99","Mean peak"],
  [paired("Old",original),paired("New",updated)]);
table(["Career seed","2037 old 90+","2037 new 90+","2047 old 90+","2047 new 90+","Highest old CA","Highest new CA","New seasons with 95+","New seasons with 98+"],basic.map(seed => {
  const a = original.filter(r => r.seed === seed), b = updated.filter(r => r.seed === seed);
  const peak = records => records.length ? Math.max(...records.map(r=>r.maximum)) : "—";
  return [seed,...[2037,2047].flatMap(y=>[a,b].map(rows=>rows.find(r=>r.year===y)?.at90 ?? "—")),peak(a),peak(b),
    count(b,r=>r.at95>0),count(b,r=>r.at98>0)];
}));
line("## Age and rating movement");
line("");
line("Each observation is a single player-season. Δ is the average annual change in the stronger skill at the start of that review. Down and up count visible whole-point changes. The remaining share stayed at the same displayed rating. Fractional progress carries forward.");
changeTable(["Under 80, age 22 or younger","85–89, age 32 or younger","90+, age 32 or younger","90+, age 33 or older"]);
line("### Do performances move elite ratings?");
line("");
line("The next table uses revised reviews for 90+ players through age 32 with at least 75% evidence confidence. The score compares one season with the standard for the player's skill, rating and conditions. The review also weighs previous seasons, age and injuries. The outer groups are at least 0.15 from the standard of 1.00. The middle group is within 0.05. The final two columns count only players whose potential for the reviewed skill was above their current ability going into the season.");
table(["Current season","Reviews","Mean Δ","Down","Unchanged","Up","Room to grow","Up with room"],formBands.map(band=>{
  const rows = revisedForm(band), room = revisedForm(band + " with potential");
  return [band,rows.length,fmt(mean(rows),2),pct(rows,v=>v<0),pct(rows,v=>v===0),pct(rows,v=>v>0),room.length,pct(room,v=>v>0)];
}));
if (example.length) {
  line("One illustrative run follows Vaibhav Suryavanshi in career 5. He has scope to improve and his early run totals are exceptional. A high potential rating still leaves room for his current ability to fall. The example was selected after seeing the results and is included in the full sample.");
  table(["Year","Age","Matches","Runs","Balls","Batting before","Batting after","Potential after","Season"],example);
}
line("### Players starting the season at 80 or higher");
changeTable(ageGroups.map(ageLabel));
line("### Players aged 32–35 starting at 80 or higher");
changeTable(["Batsman","WK-Batsman","All-Rounder","Pace Bowler","Spin Bowler"]);
line("### When decline becomes visible");
line("");
line("For players observed at 82+ at age 30, each checkpoint counts those who have fallen at least two points below their highest rating since age 30. Only players still observable at that checkpoint enter the denominator. Earlier retirements therefore make late-career decline look milder.");
table(["By age","Old n","Old down 2+","New n","New down 2+"],[32,33,34,35,36,37,38].map(age =>
  [age,...["baseline",candidate].flatMap(group=>{
    const sample=trajectories[group].filter(p=>p.lastAge>=age);
    return [sample.length,pct(sample,p=>p.downTwo<=age)];
  })]));
line("Natural retirement averaged",fmt(mean(exits.baseline)),"years in the old engine and",fmt(mean(exits[candidate])),
  "in the revision. This comparison uses seeds 2–19 because the first two baseline careers did not log retirement events.");
line("");
line("## Depth, potential and player generation");
compare([["Active players","players"],["76+","at76"],["80+","at80"],["85+","at85"],["87+","at87"],
  ["90+ led by batting","eliteBat"],["90+ led by bowling","eliteBowl"],["90+ Indian","domestic90"],
  ["90+ generated","generated90"],["Age 35+ at 85+","age35at85"],["Age 39+ at 85+","age39at85"],
  ["Under 27 with 90+ potential","u27pa90"],["Players with 95+ potential","pa95"]],late(original),late(updated));
line("The depth table uses 2037–2047. The next table follows generated players first seen at age 22 or younger with 90+ potential and at least six observed seasons. Peaks include the last review. Some players still have years to develop.");
table(["Engine","Prospects","Mean initial CA","Mean initial PA","Reached 87+","Reached 90+","Reached initial PA"],["baseline",candidate].map(group => {
  const rows=trajectories[group].filter(p=>p.gen && p.age<=22 && p.pa>=90 && p.years>=6);
  return [group==="baseline"?"Old":"New",rows.length,fmt(avg(rows,"first")),fmt(avg(rows,"pa")),
    pct(rows,p=>p.peak>=87),pct(rows,p=>p.peak>=90),pct(rows,p=>p.peak>=p.pa)];
}));
line("Across all observed players who reached 90+, the following are uninterrupted runs starting at 90+ each season. Careers already under way in 2027 and still active in 2047 can have longer real runs.");
table(["Engine","Players at 90+","Mean longest run","At least 5 years","At least 10 years"],["baseline",candidate].map(group=>{
  const rows=trajectories[group].filter(p=>p.longest);
  return [group==="baseline"?"Old":"New",rows.length,fmt(avg(rows,"longest")),pct(rows,p=>p.longest>=5),pct(rows,p=>p.longest>=10)];
}));
line("A handful of exceptional players can account for many seasons at the top. The next table counts each player once per career across 2027–2047, even if they leave and return to 95+. The last column includes every observed year they started at that level.");
table(["Engine","Careers with 95+","Players at 95+","Generated at 95+","Mean seasons at 95+"],["baseline",candidate].map(group=>{
  const rows=trajectories[group].filter(p=>p.years95);
  return [group==="baseline"?"Old":"New",new Set(rows.map(p=>p.seed)).size,rows.length,count(rows,p=>p.gen),fmt(avg(rows,"years95"))];
}));
line("## Matches and auctions");
line("");
line("The opening season provides a reference for how much the game drifts as the original players retire. Averages here give each season equal weight.");
table(["Years","Old XI","New XI","Old innings 1","New innings 1","Old bat avg","New bat avg","Old SR","New SR","Old economy","New economy"],
  [[2027,2027],[2028,2032],[2033,2036],[2037,2047]].map(([from,to])=>{
    const periods = [original,updated].map(group=>group.filter(row=>row.year>=from && row.year<=to));
    return [from===to?from:from+"–"+to,...["xi","first","average","strike","economy"].flatMap(k=>
      periods.map(records=>fmt(avg(records,k),k==="economy"?2:1)))];
  }));
line("These are season averages for 2037–2047. Starting XI ability is weighted by starts. Batting average uses dismissals, strike rate uses balls faced, and economy uses legal balls. These checks capture the effect of different rosters and selections. They do not isolate an individual parameter.");
compare([["Starting XI ability","xi"],["First innings runs","first"],["Batting average","average"],
  ["Batting strike rate","strike"],["Bowling economy","economy"],["Bowler wickets per innings","wickets"],
  ["Leading run scorer","topRuns"],["Leading wicket taker","topWickets"],["Players scoring a century","centurions"],
  ["Players taking five wickets in an innings","fiveWicketBowlers"],
  ["Players with a season best of 3+ wickets for under 10","cheapBest"]],late(original),late(updated));
line("The final three rows count players per season using the best innings in their records. A higher wicket haul can supersede a cheaper spell, so the last row is a lower bound on the number of these spells.");
line("");
line("Auction figures cover the same seasons. Purse and retentions are per franchise. Prices are in crore rupees. Uncontracted Indian players include unavailable players and therefore do not directly measure unsold lots.");
for (const type of ["mini","mega"]) {
  const select = records => late(records).filter(r=>r.auction===type);
  line(type==="mini"?"### Mini auctions":"### Mega auctions");
  compare([["Sales","sold"],["Average price","avgPrice"],["Sales at ₹20 Cr or more","sales20"],
    ["Remaining purse","purse"],["Retentions","retained"],["Squad size","squad"],
    ["Uncontracted Indian players rated 80+","uncontracted80"]],select(original),select(updated));
}
line("### Registration check");
line("");
line("The last four paired careers include a direct check of the auction ledger and full-season withdrawals before matches begin. These counts are totals across 2037–2047 for seeds 16–19. Earlier pairs lack this diagnostic for one or both engines. Blank CSV fields indicate missing data.");
table(["Engine","Seasons","Indian 80+ without contract","Withdrawn","Available and unsold","Other"],[original,updated].map((panel,i)=>{
  const records = late(panel).filter(r=>r.seed>=16 && r.withdrawn80 !== undefined);
  if (!preview) assert.equal(records.length,44);
  return [i ? "New" : "Old",records.length,...["uncontracted80","withdrawn80","unsold80","otherUncontracted80"].map(key=>sum(records,r=>r[key]))];
}));
line("## Additional competition runs");
line("");
line("Four further careers per engine use seeds 30–33. International and SMAT calendars are reconciled at the IPL final, with player updates, player-of-the-match counts and cap winners. The revised engine uses separate scoring benchmarks for each competition. The average season supplies evidence from",
  fmt(avg(panel(candidate+"-ext"),"international")),"international players and",fmt(avg(panel(candidate+"-ext"),"domestic")),"domestic players. Some players appear in both groups.");
yearRows(panel("control-ext"),panel(candidate+"-ext"),[2027,2030,2034,2037,2040,2043,2047]);
line("## Previously inflated careers");
line("");
line("The test restored four independent baseline saves after the 2037 mega auction, before that season’s matches. The normal save compatibility pass preserved every current rating. The identical 2037 player scorecards were checked against the original run. Later seasons can diverge through player development, auctions, selections and retirements.");
yearRows(original.filter(r=>resumed.includes(r.seed)),oldSaves,range(2037,2047));
line("## Method and limits");
line("");
line("- The main panel pairs seeds 0–19 with the same opening roster and staff. Each game used GT with automatic decisions, home venue defaults, real simulated innings, in-season injuries, 70 league fixtures, four playoff fixtures, a postseason review and the next retention and auction cycle. The final year ends after its review.");
line("- The fixture runner uses the game's standings, form, scorecard and season statistics functions. Each game checked the number of fixtures, legal balls, bowling quotas, innings run arithmetic and eleven distinct starters per side.");
line("- The main panel isolates IPL development. The separate competition runs include the additional calendars. The simulation does not reproduce manual trades, user decisions or a full interactive calendar. No personal save or online database was read or written.");
line("- The tests use frozen engine snapshots. Raw compressed season records remain in the local run directory. The CSV contains one summary per career and season. Original and revised simulation paths can diverge after the first auction. The recovery panel repeats the same opening 2037 fixtures and is reported separately.");
line("- The original source snapshot begins with `" + signatures.baseline["source.gz"].slice(0,12) + "` and the revised snapshot begins with `" + signatures[candidate]["source.gz"].slice(0,12) + "`. The harness checks matching simulation inputs and engine versions across panels.");
line("");
line("### Repeating the checks");
line("");
line("Run `npm run test:player-growth` for deterministic development and profile tests. Run `node calibration/developmentCareers.cjs <new-folder> 20 2 2047` for a fresh main panel. Use a new output folder after changing the engine. Set `DEV_EXTENDED=1` and use arguments `<folder> 4 1 2047 30` for the additional calendars. For recovery set only `DEV_RESUME` to the baseline folder and use arguments `<folder> 4 1 2047 4`.");
line("");
line("To aggregate the five batches, use folders `baseline`, `verified`, `control-ext`, `verified-ext` and `verified-recovery` under one root and run `node calibration/developmentReport.cjs <root>`. The baseline and control-ext batches require the original source snapshot. Local roster and staff snapshots are used together when present. Without them the runner falls back to the checked-in league fixture and an empty staff input, so numeric results may differ.");
const output = path.join(destination,"player-development");
fs.mkdirSync(destination,{recursive:true});
fs.writeFileSync(output + ".md",lines.join("\n")+"\n");
const keys=Object.keys(all[0]);
const csv = [keys.join(","),...all.map(row => keys.map(key => {
  const value = row[key];
  return typeof value === "number" && !Number.isInteger(value) ? Number(value.toFixed(5)) : value;
}).join(","))];
fs.writeFileSync(output + ".csv",csv.join("\n")+"\n");
for (const [group] of groups) {
  const rows=panel(group);
  console.log(group,rows.length,"seasons. 2037 / 2047 averages for 90+, 95+, maximum",
    [2037,2047].map(y=>["at90","at95","maximum"].map(k=>fmt(avg(byYear(rows,y),k),2)).join(" ")).join(" / "));
}
console.log("Checked",all.length,"season records and",sum(all,r=>r.matches),"IPL fixtures.");
