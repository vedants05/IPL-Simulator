// Standalone calibration only. The game never imports this module.
const { buildAiMatchLineups, validateLineupPlan } = require("../lib/logic/aiLineupSelector");
const { calculateTeamTradeValue, getTradeSalaryBand, getTradeOverseasLimit } = require("../lib/logic/tradeEngine");
const { getPlayerSeasonHistory } = require("../lib/logic/playerHistory");
const { isIplAuctionWithdrawn } = require("../lib/logic/matchAvailability");
const { worldRules } = require("../lib/logic/worldRules");
const { playingHorizon, permitsDeparture, acceptsAssets } = require("./trialTradeAssets.cjs");
const rating = p => Math.max(p.currentBatting, p.currentBowling);
const best = (values, count) => values.sort((a,b) => b-a).slice(0,count).reduce((a,b)=>a+b,0);

function lineup(team, squad) {
  const byId = new Map(squad.map(p => [p.id,p]));
  const plans = buildAiMatchLineups(squad, { captainId: team.captainContinuityId, viceCaptainId: team.viceCaptainContinuityId });
  const used = new Set();
  let score = 0;
  for (const mode of ["battingFirst","bowlingFirst"]) {
    const plan = plans[mode];
    if (!validateLineupPlan(plan, squad, mode)) return null;
    const players = [...plan.startingXI, plan.impactPlayerId].filter(Boolean).map(id => byId.get(id));
    players.forEach(p => used.add(p.id));
    const bowlers = players.filter(p => ["All-Rounder","Pace Bowler","Spin Bowler"].includes(p.role));
    const openers = players.filter(p => p.isOpener);
    score += best(players.map(p => p.currentBatting), 7) + best(bowlers.map(p => p.currentBowling), 5)
      + 0.2 * best(openers.map(p => p.currentBatting), 2)
      + 0.2 * best(players.filter(p => p.isFinisher).map(p => p.currentBatting), 1)
      + 0.2 * best(bowlers.map(p => (p.deathBowling ?? p.currentBowling)), 2)
      + 0.15 * best(players.map(p => p.captaincy ?? 0), 1);
  }
  return { score: score / 2, used };
}

let lastMarket;
function findTrades({state, ordered, auctionType, block, eligible}) {
  // A new date alone cannot change a club's assessment of identical personnel.
  const key = [state.saveId,state.currentSeason,state.tradeRecords.length,ordered.map(t=>t.id).join(",")].join("/");
  if (key === lastMarket) return [];
  lastMarket = key;
  const rules = worldRules();
  const listed = new Map(block.map(row => [row.playerId,row]));
  const unavailable = p => isIplAuctionWithdrawn(p.id,state.currentSeason+1,state.availabilityPeriods);
  const moved = new Set(state.tradeRecords.filter(t=>t.season===state.currentSeason && t.source!=="opening").flatMap(t=>[...t.outgoingPlayerIds,...t.incomingPlayerIds]));
  const squads = new Map(ordered.map(team => [team.id, team.squad.map(id=>state.players[id]).filter(Boolean)]));
  const getListing = id => listed.get(id);
  const canMove = p => !moved.has(p.id) && !state.activeInjuries[p.id] && !unavailable(p) && eligible(p)
    && permitsDeparture(p, p.currentTeamId, state.currentSeason, state.saveId || state.fixtureSeed, getListing);
  const values = new Map(), projections = new Map();
  function value(p) {
    if (!values.has(p.id)) {
      const base = calculateTeamTradeValue({player:p,team:{id:"neutral",squad:[]},players:state.players,season:state.currentSeason});
      values.set(p.id, base * [0, 0.45, 0.75, 1][playingHorizon(p)]);
    }
    return values.get(p.id);
  }
  function project(team, remove=[], add=[]) {
    const k = [team.id,...remove.map(p=>p.id),"/",...add.map(p=>p.id)].join("|");
    if (!projections.has(k)) {
      const squad = squads.get(team.id).filter(p=>!remove.includes(p) && !unavailable(p)).concat(add);
      projections.set(k,lineup(team,squad));
    }
    return projections.get(k);
  }
  const currentSalary = p => getPlayerSeasonHistory(p.iplHistory,String(state.currentSeason))?.price ?? p.basePrice;
  const newSalary = p => getTradeSalaryBand(p,state.currentSeason).demand;
  function legal(team, out, inc) {
    const squad = squads.get(team.id);
    const size = squad.length-out.length+inc.length;
    const overseas = group => group.filter(p=>p.nationality==="Overseas").length;
    return size >= Math.min(squad.length,rules.minSquadSize) && size <= Math.max(squad.length,rules.maxSquadSize)
      && overseas(squad)-overseas(out)+overseas(inc) <= getTradeOverseasLimit(team,state.players)
      && (auctionType==="mega" || team.remainingPurse + out.reduce((s,p)=>s+currentSalary(p),0) - inc.reduce((s,p)=>s+newSalary(p),0) >= -rules.miniTradeOverdraftLakhs);
  }
  const candidates = [];
  function assess(owner, buyer, star, pack, listing) {
    const starValue = value(star);
    const [lead, extra = 0] = pack.map(value).sort((a,b)=>b-a);
    const offerValue = lead + Math.min(extra * 0.6, lead * 0.25);
    if (Math.min(starValue,offerValue) / Math.max(starValue,offerValue) < 0.90) return;
    if (!acceptsAssets(pack,[star],buyer,owner,state,getListing)) return;
    if (!legal(owner,[star],pack) || !legal(buyer,pack,[star])) return;
    const ownerBefore = project(owner), buyerBefore = project(buyer);
    if (!ownerBefore || !buyerBefore) return;
    const ownerAfter = project(owner,[star],pack), buyerAfter = project(buyer,pack,[star]);
    if (!ownerAfter || !buyerAfter || !buyerAfter.used.has(star.id) || !pack.every(p=>ownerAfter.used.has(p.id))) return;
    const sellerGain = ownerAfter.score-ownerBefore.score, buyerGain = buyerAfter.score-buyerBefore.score;
    // A genuine listing lets the owner exchange equal XIs. A settled player
    // needs a clear improvement on both sides before either club approaches.
    if (sellerGain < (listing ? 0 : 6) || buyerGain < (listing ? 1 : 6)) return;
    const origin = listing?.kind === "club" ? "Club listed" : listing ? "Player requested" : "Mutual XI upgrade";
    candidates.push({owner:owner.id,buyer:buyer.id,star:star.id,pack:pack.map(p=>p.id),origin,
      reason:listing?.reason, sellerGain,buyerGain,ratio:offerValue/starValue,
      priority: Math.min(sellerGain,buyerGain) + (sellerGain+buyerGain)*0.2});
  }
  for (const owner of ordered) for (const star of squads.get(owner.id).filter(p=>rating(p)>=84 && canMove(p))) {
    const listing = listed.get(star.id);
    for (const buyer of ordered) {
      if (buyer===owner) continue;
      const offered = squads.get(buyer.id).filter(canMove);
      for (const p of offered.filter(p=>rating(p)>=80)) assess(owner,buyer,star,[p],listing);
      if (!listing) continue;
      for (const main of offered.filter(p=>rating(p)>=80 && value(p)<value(star)))
        for (const extra of offered.filter(p=>value(p)<value(main) || (value(p)===value(main) && p.id<main.id)))
          assess(owner,buyer,star,[main,extra],listing);
    }
  }
  return candidates.sort((a,b)=>a.pack.length-b.pack.length || b.priority-a.priority);
}
module.exports = { findTrades };
