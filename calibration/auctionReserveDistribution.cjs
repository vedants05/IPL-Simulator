// Set RESERVE_REPORT=1 when running auctionRecruitmentAudit.cjs.
// Optional RESERVE_CSV writes each registered price and its supporting data.
const assert = require("node:assert/strict");
const { registrationPrice } = require("../lib/logic/playerBasePrice");

module.exports = (pool, season) => {
  const groups = {};
  const csv = [["Player","Group","Base price (lakh)","Reputation","Age","IPL matches","T20I matches","Previous IPL salary (lakh)"]];
  for (const player of pool) {
    const group = (player.isCapped ? "Capped " : "Uncapped ") + player.nationality;
    const counts = groups[group] ??= {};
    const value = registrationPrice(player,season);
    assert.equal(player.registrationSeason,season);
    assert.equal(player.basePrice,value,player.id);
    assert.equal(registrationPrice({...player,id:"different-id",name:"Different name"},season),value,player.id);
    assert((player.isCapped ? [75,100,125,150,200] : [30,40,50]).includes(value),player.id);
    counts[value] = (counts[value] ?? 0) + 1;
    const last = player.iplHistory.find(h=>Number(h.season)===season-1 && h.teamId!=="UNSOLD");
    csv.push(['"'+player.name.replaceAll('"','""')+'"',group,value,player.reputation,player.age,
      player.iplStats?.matches,player.t20iStats?.matches,last?.price]);
  }
  console.table(groups);
  if (process.env.RESERVE_CSV) require("node:fs").writeFileSync(process.env.RESERVE_CSV,csv.map(row=>row.join(",")).join("\n")+"\n");
};
