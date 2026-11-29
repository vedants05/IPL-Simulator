const { isMandatoryVeteranRetirement } = require("../lib/logic/careerLifecycle");
const { mergePlayerIplHistory } = require("../lib/logic/playerHistory");

const ability = p => Math.max(p.currentBatting, p.currentBowling);

// Post-season trades buy future IPL seasons. Use the same role-specific age
// thresholds and retirement settings as the actual offseason, at today's CA.
function playingHorizon(player) {
  for (let years = 1; years <= 3; years++) {
    if (isMandatoryVeteranRetirement(player, player.age + years)) return years - 1;
  }
  return 3;
}

function isClubLegend(player, teamId, season) {
  const seasons = new Set(mergePlayerIplHistory([], player.iplHistory)
    .filter(row => row.teamId === teamId && Number(row.season) <= season)
    .map(row => Number(row.season)));
  if (seasons.size <= 10) return false;
  const ratings = (player.careerState?.ratingHistory ?? []).filter(row => seasons.has(Number(row.season)));
  return ability(player) >= 88 || ratings.some(row => Math.max(row.batting, row.bowling) >= 88)
    // Older database seasons have contracts and statistics but no CA snapshots.
    || (player.reputation >= 9 && new Set(ratings.map(row => Number(row.season))).size < seasons.size);
}

function rareDepartureWindow(playerId, teamId, season, save) {
  let hash = 2166136261;
  for (const c of JSON.stringify([save, season, teamId, playerId, "legend-departure"])) {
    hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  }
  return (hash >>> 0) / 4294967296 < 0.01;
}

function permitsDeparture(player, teamId, season, save, getListing) {
  const horizon = playingHorizon(player);
  if (!horizon) return false;
  if (!isClubLegend(player, teamId, season)) return true;
  return horizon >= 2 && rareDepartureWindow(player.id, teamId, season, save)
    && getListing(player.id)?.kind === "player";
}

function credibleReturn(star, incoming, listing) {
  if (ability(star) < 84) return true;
  const rating = ability(star);
  const maxDrop = rating >= 90 ? 2 : rating >= 88 ? 3 : 4;
  const floor = rating - maxDrop;
  // One player must individually be a credible replacement. Two lesser names
  // cannot clear this check by combining their reputation or potential.
  const rebuild = listing?.kind === "club" && listing.reason.includes("younger core");
  return incoming.some(p => ability(p) >= floor && playingHorizon(p) >= Math.min(2, playingHorizon(star))
    && (!rebuild || (p.age <= star.age - 2 && playingHorizon(p) === 3)));
}

function acceptsAssets(offered, requested, proposer, recipient, state, getListing) {
  const save = state.saveId || state.fixtureSeed;
  function accepts(out, incoming, team) {
    return out.every(p => {
      if (!permitsDeparture(p, team.id, state.currentSeason, save, getListing)) return false;
      if (isClubLegend(p, team.id, state.currentSeason)
        && (out.length !== 1 || incoming.length !== 1 || ability(incoming[0]) < Math.max(84, ability(p) - 2))) return false;
      return ability(p) < 84 || credibleReturn(p, incoming, getListing(p.id));
    });
  }
  return accepts(offered, requested, proposer) && accepts(requested, offered, recipient);
}

module.exports = { playingHorizon, isClubLegend, permitsDeparture, credibleReturn, acceptsAssets };
