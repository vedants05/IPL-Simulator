const fs=require("node:fs");
const assert=require("node:assert/strict");
const windows=[];
for(let career=1;career<=3;career++)for(let year=2027;year<=2031;year++)
  windows.push(JSON.parse(fs.readFileSync("tmp/trade-motives-"+career+"-"+year+".json","utf8")));
function motive(reason) {
  if(reason.includes("as a captaincy successor")) return "Recruit a captain";
  if(reason.includes("below expectations")) return "Two poor seasons";
  if(reason.includes("younger core")) return "Rebuild around younger players";
  if(reason.includes("without a title or final")) return "Player requested a move for honours";
  if(reason.startsWith("Player requested")) return "Other player request";
  if(reason.startsWith("Mutual XI upgrade")) return "Both clubs improve their XI";
  if(reason.startsWith("AI trade")) return "Strengthen a squad role";
  throw Error("Unrecognised trade motive: "+reason);
}
const deals=windows.flatMap(w=>w.trades.map(t=>({...t,career:w.career,category:motive(t.explanation)})));
const categories={};
for(const t of deals)categories[t.category]=(categories[t.category]??0)+1;
function side(t,ids){return ids.map(id=>t.players[id].name+" ("+t.players[id].rating+")").join(" + ");}
const reviews=windows.flatMap(w=>w.reviews.map(r=>({...r,career:w.career,year:w.year,auction:w.auction})));
const replacement=reviews.filter(r=>r.replace);
const nextCaptains=[],departingCaptains=[];
for(const t of deals)for(const [ids,from,to] of [[t.incomingPlayerIds,t.toTeamId,t.fromTeamId],[t.outgoingPlayerIds,t.fromTeamId,t.toTeamId]]) {
  for(const id of ids){
    const stamp={career:t.career,year:t.season,player:t.players[id].name,from,to,category:t.category};
    if(reviews.some(r=>r.career===t.career && r.year===t.season && r.team===from && r.captain===id))departingCaptains.push(stamp);
    if(reviews.some(r=>r.career===t.career && r.year===t.season+1 && r.team===to && r.captain===id))nextCaptains.push(stamp);
  }
}
const listings=windows.flatMap(w=>w.listings.map(l=>({...l,career:w.career,year:w.year})));
const poor=listings.filter(l=>l.reason.includes("below expectations"));
const high=p=>p.rating>=84;
const fmt=r=>String(r).replaceAll("|","—");
const major=deals.filter(t=>Object.values(t.players).some(high));
const report=["# Trade motives in three simulated careers","","Five AI trade windows per career, 2027–2031. The designated user club was MI, CSK and KKR respectively. Ratings were recorded at the point of the deal.","",
  "| Recorded reason | Completed trades |","|---|---:|",...Object.entries(categories).sort((a,b)=>b[1]-a[1]).map(([k,v])=>"| "+k+" | "+v+" |"),"",
  "## Captaincy and performance","",
  reviews.length+" AI club-season captain reviews, "+replacement.length+" replacement decisions, "+windows.reduce((s,w)=>s+w.searches.length,0)+" recorded external shortlists, "+deals.reduce((s,t)=>s+t.appointments.length,0)+" immediate captain appointments through trades.",
  "",poor.length+" poor-form player listings across career windows, including "+poor.filter(high).length+" rated 84+. "+deals.filter(t=>t.category==="Two poor seasons").length+" completed trades explicitly cited poor form.",""];
for(const l of poor) {
  const trade=deals.find(t=>t.career===l.career && t.season===l.year && t.players[l.playerId]);
  const stats=l.player.seasons.filter(s=>s.matches>=10).slice(0,2).map(s=>s.year+" — "+s.matches+" matches, "+s.runs+" runs from "+s.balls+" balls, "+s.wickets+" wickets").join(". ");
  report.push("- Career "+l.career+", "+l.year+" — "+l.player.name+" ("+l.rating+", "+l.teamId+"). "+stats+". "+(trade?"Moved. Recorded motive was "+trade.category+".":"Stayed through the window."));
}
if(nextCaptains.length)report.push("","### Recruits recorded as their new club’s captain the following season","",...nextCaptains.map(c=>"- Career "+c.career+", "+c.year+" — "+c.player+" moved from "+c.from+" to "+c.to+". "+c.to+" recorded him as captain in "+(c.year+1)+". Original motive was "+c.category+"."));
if(departingCaptains.length)report.push("","### Captains traded by their original club","",...departingCaptains.map(c=>"- Career "+c.career+", "+c.year+" — "+c.from+" traded "+c.player+" to "+c.to+". Recorded motive was "+c.category+"."));
for(const r of replacement){
  const next=reviews.find(n=>n.career===r.career && n.year===r.year+1 && n.team===r.team);
  report.push("","Career "+r.career+", "+r.year+" — "+r.team+" marked "+r.captain+" for replacement after "+r.poorSeasons+" poor seasons. Internal successor available at the start of the window: "+(r.successor??"none")+". Following season’s captain: "+(next?.captain??"outside the observed period")+".");
}
report.push("","## All completed trades","","Both club columns show arrivals. The reason column gives the trigger recorded by the trade engine. Squad-depth deals record the buying club’s need only.","",
  "| Career | Date | First club received | Second club received | Recorded reason |","|---:|---|---|---|---|");
for(const t of deals){
  assert(!t.explanation.includes("as a captaincy successor") || t.appointments.some(a=>a.team===t.fromTeamId && t.incomingPlayerIds.includes(a.player)));
  report.push("| "+[t.career,t.date,t.fromTeamId+" — "+side(t,t.incomingPlayerIds),t.toTeamId+" — "+side(t,t.outgoingPlayerIds),fmt(t.explanation)].join(" | ")+" |");
}
const contradictions=[];
for(const t of deals.filter(t=>t.category==="Player requested a move for honours")){
  const years=Number(t.explanation.match(/after (\d+) seasons/)?.[1]);
  for(const w of windows.filter(w=>w.career===t.career && w.year<=t.season && w.year>t.season-years)){
    const h=w.history.find(([y])=>y===w.year);
    if(h?.slice(1).includes(t.toTeamId)) contradictions.push([t.career,t.season,t.players[t.incomingPlayerIds[0]].name,t.toTeamId,w.year,h[1]===t.toTeamId?"champion":"runner-up"]);
  }
}
if(contradictions.length)report.push("","## Recorded reasons that conflict with simulated club history","",...contradictions.map(([c,s,p,club,y,finish])=>"- Career "+c+", "+s+" — "+p+" requested a move after failing to reach a final, but "+club+" finished as "+finish+" in "+y+" during the stated period."));
report.push("","## Controlled checks outside the career totals","",
  "- A club marked its captain for replacement after two poor seasons and had no internal successor. It acquired an 82-rated batter with 85 captaincy for an 85-rated pace bowler. The batter’s player ID was immediately recorded as the new captain.",
  "- An 86-rated batter scored 140 runs from 140 balls in 14 matches in each of two seasons. When the club had batting cover, it listed him for poor form and accepted an 86-rated pace bowler. Replacing one of the two seasons with 460 runs from 310 balls removed the poor-form listing.");
fs.writeFileSync("calibration/results/trade-motive-simulations.md",report.join("\n")+"\n");
console.log(JSON.stringify({trades:deals.length,major:major.length,categories,replacement,nextCaptains,departingCaptains,poor:poor.map(l=>[l.career,l.year,l.player.name,l.rating,l.teamId,l.player.seasons.slice(0,2)]),
  captainSearches:windows.flatMap(w=>w.searches),contradictions,
  majorDeals:major.map(t=>[t.career,t.season,t.fromTeamId,side(t,t.incomingPlayerIds),t.toTeamId,side(t,t.outgoingPlayerIds),t.category]),
  careers:[1,2,3].map(c=>deals.filter(t=>t.career===c).length)},null,2));
