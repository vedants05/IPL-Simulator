// node calibration/futureAuctionSummary.cjs <runAuctionBatch directory> [...]
const fs = require("node:fs");
const path = require("node:path");
const mean = values => Number((values.reduce((a,b)=>a+b,0)/values.length).toFixed(2));

for (const dir of process.argv.slice(2)) {
  const rows = fs.readFileSync(path.join(dir,"auctions.jsonl"),"utf8").trim().split("\n").map(line=>JSON.parse(line));
  const seasons = [...new Set(rows.map(row=>row.economy.season))].sort();
  console.log(dir);
  console.table(seasons.map(season=>{
    const auctions = rows.filter(row=>row.economy.season===season);
    const high = auctions.flatMap(row=>Object.values(row.sales).filter(sale=>row.skills[sale[8]]>=80));
    const unsold = high.filter(sale=>!sale[0]);
    const teams = auctions.flatMap(row=>Object.values(row.finances));
    const sides = auctions.flatMap(row=>Object.values(row.batting));
    if (sides.length!==teams.length || sides.some(side=>side.length!==11)) throw Error("Incomplete XI data");
    // Diagnostic cutoffs only. The simulation should adapt to the player pool.
    return {
      season, type:auctions[0].economy.type, teams:teams.length,
      listed80:high.length, unsold80:unsold.length,
      domesticUnsold80:unsold.filter(sale=>sale[10]==="Indian").length,
      multipleBelow77:sides.filter(side=>side[5]<77).length,
      bestSeven:mean(sides.flatMap(side=>side.slice(0,7))),
      purseCr:mean(teams.map(team=>team.remaining/100)),
    };
  }));
}
