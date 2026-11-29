const fs = require("node:fs");
const assert = require("node:assert/strict");
const path = require("node:path");
const directory = path.resolve(__dirname, "../tmp");
const originalTrial = process.argv.includes("--original-trial");
const trialPrefix = originalTrial ? "blockbuster-trial" : "blockbuster-assets";
const rows = [], players = new Map();
const major = ids => ids.some(id => id.ability >= 84);
function readWindow(prefix, career, season) {
  return JSON.parse(fs.readFileSync(path.join(directory, prefix+"-"+career+"-"+season+".json"),"utf8"));
}
let baselineTrades=0, baselineMajor=0, baselineAdjacent=0;
for (let career=1;career<=4;career++) {
  let lastWindow=new Set();
  for (let season=2027;season<=2036;season++) {
    const previous=readWindow("trade-search",career,season);
    baselineTrades+=previous.length;
    baselineMajor+=previous.filter(t=>major(Object.values(t.players))).length;
    const currentWindow=new Set(previous.flatMap(t=>[...t.incomingPlayerIds,...t.outgoingPlayerIds]));
    baselineAdjacent+=[...currentWindow].filter(id=>lastWindow.has(id)).length;
    lastWindow=currentWindow;
    const seen=new Set();
    for (const t of readWindow(trialPrefix,career,season)) {
      assert.equal(t.season,season);
      assert.notEqual(t.fromTeamId,t.toTeamId);
      assert.notEqual(t.source,"opening");
      const sent=t.outgoingPlayerIds.map(id=>t.players[id]);
      const received=t.incomingPlayerIds.map(id=>t.players[id]);
      for (const id of [...t.incomingPlayerIds,...t.outgoingPlayerIds]) {
        assert(!seen.has(id),"Player moved twice in one window");
        seen.add(id);
        const p=t.players[id];
        assert(p.name && Number.isFinite(p.ability));
        // Track generated players only within their own simulated world.
        const key=id.startsWith("regen") ? career+"|"+id : id;
        if (!players.has(key)) players.set(key,{name:p.name,moves:[]});
        const arrives=t.incomingPlayerIds.includes(id);
        players.get(key).moves.push({career,season,rating:p.ability,from:arrives?t.toTeamId:t.fromTeamId,to:arrives?t.fromTeamId:t.toTeamId});
      }
      rows.push({career,season,...t,sent,received,major:major(sent)||major(received),both:major(sent)&&major(received)});
    }
  }
}
const majors=rows.filter(t=>t.major);
const eliteSwaps=majors.filter(t=>t.sent.some(p=>p.ability>=88) && t.received.some(p=>p.ability>=88));
const indianSwaps=majors.filter(t=>[t.sent,t.received].every(side=>side.some(p=>p.ability>=84 && p.nationality==="Indian")));
const counts=[...players.values()].map(p=>{
  const seasons=[1,2,3,4].map(c=>p.moves.filter(m=>m.career===c).map(m=>m.season));
  return {...p,seasons,careers:seasons.filter(s=>s.length).length,maxInOne:Math.max(...seasons.map(s=>s.length)),
    consecutive:seasons.reduce((n,s)=>n+s.filter(y=>s.includes(y-1)).length,0)};
}).sort((a,b)=>b.moves.length-a.moves.length || b.careers-a.careers || a.name.localeCompare(b.name));
const majorPlayer = p=>p.moves.some(m=>m.rating>=84);
const displays=ps=>ps.map(p=>p.name+" ("+p.ability+")").join(" + ");
const moveText=p=>p.moves.map(m=>"C"+m.career+" "+m.season+" "+m.from+" → "+m.to+" ("+m.rating+")").join(" · ");
const samePackage=(left,right)=>left.length===right.length && left.every(id=>right.includes(id));
const reversals=majors.flatMap((later,i)=>majors.slice(0,i).filter(earlier=>{
  if (earlier.career!==later.career || earlier.season>=later.season) return false;
  if (earlier.fromTeamId===later.toTeamId && earlier.toTeamId===later.fromTeamId)
    return samePackage(earlier.outgoingPlayerIds,later.outgoingPlayerIds) && samePackage(earlier.incomingPlayerIds,later.incomingPlayerIds);
  return earlier.fromTeamId===later.fromTeamId && earlier.toTeamId===later.toTeamId
    && samePackage(earlier.outgoingPlayerIds,later.incomingPlayerIds) && samePackage(earlier.incomingPlayerIds,later.outgoingPlayerIds);
}).map(earlier=>({earlier,later})));
const results = ["# Blockbuster trade trial","","Four simulated careers, ten post-season windows each (2027–2036). Ratings are current ability on the day of the trade. Opening transfers and auction purchases are excluded. The manager’s simulated club was excluded from AI-to-AI negotiations in each career.","",
  "| Measure | Earlier benchmark | Experimental rules |","|---|---:|---:|",
  "| Completed trades | "+baselineTrades+" | "+rows.length+" |",
  "| Trades involving an 84+ player | "+baselineMajor+" | "+majors.length+" |",
  "| Times a player moved in consecutive windows in the same save | "+baselineAdjacent+" | "+counts.reduce((n,p)=>n+p.consecutive,0)+" |","",
  "Of the experimental trades, "+majors.filter(t=>t.both).length+" included an 84+ player on each side. "+(40-new Set(majors.map(t=>t.career+"/"+t.season)).size)+" of 40 windows had no major trade.","",
  eliteSwaps.length+" deals had an 88+ player on both sides. "+indianSwaps.length+" deals exchanged an 84+ Indian player on each side.","",
  "| Career | AI trades | Major trades | 84+ on both sides | Windows with a major trade |","|---:|---:|---:|---:|---:|",
  ...[1,2,3,4].map(c=>{
    const m=majors.filter(t=>t.career===c);
    return "| "+[c,rows.filter(t=>t.career===c).length,m.length,m.filter(t=>t.both).length,new Set(m.map(t=>t.season)).size+" / 10"].join(" | ")+" |";
  }),"",
  "## Every major trade","","The club heading on each side identifies who received those players.","",
  "| Career | Window | Club | Received | Club | Received | Recorded trigger |","|---:|---:|---|---|---|---|---|",
  ...majors.map(t=>[t.career,t.season,t.fromTeamId,displays(t.received),t.toTeamId,displays(t.sent),t.explanation.replaceAll("|","—")].join(" | ")).map(s=>"| "+s+" |"),
  "","## Major trades later reversed by the same clubs","",
  ...reversals.map(({earlier,later})=>"- Career "+later.career+", "+earlier.season+" and "+later.season+" — "+later.fromTeamId+" and "+later.toTeamId+" exchanged "+displays(later.sent)+" for "+displays(later.received)+" and ultimately returned the players to their original sides."),
  "","## Repeat trades involving major players","","Only moves made while rated 84+ count here.","",
  "| Player | Major moves | Careers | Routes at 84+ |","|---|---:|---:|---|",
  ...counts.map(p=>({...p,moves:p.moves.filter(m=>m.rating>=84)})).filter(p=>p.moves.length>=2).sort((a,b)=>b.moves.length-a.moves.length).map(p=>"| "+[p.name,p.moves.length,new Set(p.moves.map(m=>m.career)).size,moveText(p)].join(" | ")+" |"),
  "","## Players who moved more than once at any rating","","This includes anyone who moved in multiple careers or more than once within a single career. Each route gives the career, season, clubs and current ability at the time.","",
  "| Player | Moves | Careers out of 4 | Most in one career | Consecutive-season pairs | All moves |","|---|---:|---:|---:|---:|---|",
  ...counts.filter(p=>p.moves.length>=2).map(p=>"| "+[p.name,p.moves.length,p.careers,p.maxInOne,p.consecutive,moveText(p)].join(" | ")+" |")];
const reportName = originalTrial ? "blockbuster-trade-trial.md" : "blockbuster-assets-trial.md";
fs.writeFileSync(path.join(__dirname,"results",reportName),results.join("\n")+"\n");
console.log(JSON.stringify({baselineTrades,baselineMajor,baselineAdjacent,trades:rows.length,major:majors.length,eliteSwaps:eliteSwaps.length,indianSwaps:indianSwaps.length,
  quiet:40-new Set(majors.map(t=>t.career+"/"+t.season)).size,both: majors.filter(t=>t.both).length,
  origins:Object.fromEntries([...new Set(majors.map(t=>t.explanation.split(" | ")[0]))].map(k=>[k,majors.filter(t=>t.explanation.split(" | ")[0]===k).length])),
  deals:majors.map(t=>[t.career,t.season,t.fromTeamId,displays(t.received),t.toTeamId,displays(t.sent)]),
  top:counts.slice(0,12).map(p=>[p.name,p.moves.length,p.careers,p.maxInOne]),
  majorRepeats:counts.filter(p=>majorPlayer(p)&&p.moves.filter(m=>m.rating>=84).length>1).map(p=>[p.name,p.moves.filter(m=>m.rating>=84).length,new Set(p.moves.filter(m=>m.rating>=84).map(m=>m.career)).size]),
  mostInOne:counts.filter(p=>p.maxInOne>=3).map(p=>[p.name,p.maxInOne,p.seasons]),
  adjacent:counts.reduce((a,p)=>a+p.consecutive,0)},null,2));
