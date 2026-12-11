const assert = require("node:assert/strict");
const Module = require("node:module");
const { randomUUID } = require("node:crypto");
require("../scripts/runCalibration.cjs");

// The calibration runner loads TypeScript as CommonJS on Node 20.
const load = Module._load;
Module._load = function (request, ...args) {
  return request === "uuid" ? { v4: randomUUID } : load.call(this, request, ...args);
};
const engine = require("../lib/logic/auctionEngine.ts");
const { useGameStore } = require("../lib/store/gameStore.ts");
Module._load = load;

const buyer = "CSK";
const original = "RR";
const hammer = 1200;
const counter = 1225;
const purse = 2100;
const season = 2034;
let originalValuation = 1210;
engine.getLotValuation = (_lot, team) => team.id === original ? originalValuation : 1300;

function startLot(id, userTeamId = buyer, rtmCards = 1) {
  const team = (id, cards) => ({
    id, squad: [], retainedPlayers: [], overseasPlayersCurrent: 0, overseasPlayersMax: 8,
    remainingPurse: purse, spentAmount: 0, minSquadSize: 18, maxSquadSize: 25,
    rtmCardsUsed: 0, rtmCardsTotal: cards, dna: { loyalty: 0 },
  });
  const player = {
    id, name: id, currentTeamId: null, nationality: "Overseas",
    iplHistory: [{ teamId: original, season: String(season - 1), price: 1000 }],
  };
  const teams = { [buyer]: team(buyer, 0), [original]: team(original, rtmCards) };
  const auction = {
    season, type: "mega", phase: "live", currentPlayer: player, currentBid: hammer, currentHighBidderTeamId: buyer,
    currentLotIndex: 0, currentSetIndex: 0, allPlayerIds: [id], soldPlayerIds: [], unsoldPlayerIds: [],
    biddingHistory: [{ teamId: buyer, amount: hammer }], timerSeconds: 0, isAcceleratedPhase: false,
    sets: [{ playerIds: [id], currentIndex: 0 }], rtm: null, soldFlash: null, unsoldFlash: null, saleHistory: [],
    teamPurses: { [buyer]: { remaining: purse, squadCount: 0 }, [original]: { remaining: purse, squadCount: 0 } },
  };
  useGameStore.setState({ auction, teams, userTeamId, currentSeason: season, players: { [id]: player },
    auctionTargets: { [id]: 1500 }, auctionTargetPriorities: {}, isPaused: false });
  return player;
}

function verifyPending(player, phase) {
  const state = useGameStore.getState();
  assert.equal(state.auction.rtm.phase, phase);
  assert.equal(state.teams[buyer].remainingPurse, purse);
  assert.equal(state.teams[buyer].spentAmount, 0);
  assert.equal(state.auction.teamPurses[buyer].remaining, purse);
  assert.deepEqual(state.teams[buyer].squad, []);
  assert.equal(state.players[player.id].currentTeamId, null);
  assert.deepEqual(state.players[player.id].iplHistory, player.iplHistory);
  assert.deepEqual(state.auction.soldPlayerIds, []);
  assert.deepEqual(state.auction.saleHistory, []);
  assert.equal(state.auctionTargets[player.id], 1500);
}

function verifySale(player, winner, price, usedRtm) {
  const state = useGameStore.getState();
  assert.equal(state.auction.rtm, null);
  assert.deepEqual(state.auction.soldPlayerIds, [player.id]);
  assert.equal(state.auction.saleHistory.length, 1);
  assert.equal(state.auction.saleHistory[0].price, price);
  assert.equal(state.players[player.id].currentTeamId, winner);
  assert.deepEqual(state.players[player.id].iplHistory.at(-1), { teamId: winner, season: String(season), price, isRtm: usedRtm });
  for (const teamId of [buyer, original]) {
    const won = teamId === winner;
    assert.deepEqual(state.teams[teamId].squad, won ? [player.id] : []);
    assert.equal(state.teams[teamId].overseasPlayersCurrent, Number(won));
    assert.equal(state.teams[teamId].spentAmount, won ? price : 0);
    assert.equal(state.teams[teamId].remainingPurse, purse - (won ? price : 0));
    assert.equal(state.auction.teamPurses[teamId].remaining, state.teams[teamId].remainingPurse);
    assert.equal(state.teams[teamId].rtmCardsUsed, Number(won && usedRtm));
  }
  assert.equal(state.auctionTargets[player.id], undefined);
}

const retained = startLot("raised-and-kept");
useGameStore.getState().tickTimer();
verifyPending(retained, "winner_counter");
useGameStore.getState().raiseCounter(hammer);
useGameStore.getState().raiseCounter(purse + 25);
verifyPending(retained, "winner_counter");
useGameStore.getState().raiseCounter(counter);
useGameStore.getState().raiseCounter(counter);
verifySale(retained, buyer, counter, false);

originalValuation = 1400;
const matched = startLot("raised-and-matched");
useGameStore.getState().tickTimer();
verifyPending(matched, "winner_counter");
useGameStore.getState().raiseCounter(counter);
verifySale(matched, original, counter, true);

const conceded = startLot("conceded");
useGameStore.getState().tickTimer();
useGameStore.getState().passCounter();
verifySale(conceded, original, hammer, true);

const declined = startLot("declined", original);
useGameStore.getState().tickTimer();
verifyPending(declined, "offer");
useGameStore.getState().declineRtm();
verifySale(declined, buyer, hammer, false);

const folded = startLot("original-folded", original);
useGameStore.getState().tickTimer();
useGameStore.getState().exerciseRtm();
verifyPending(folded, "original_match");
const aiCounter = useGameStore.getState().auction.rtm.raisedAmount;
assert.ok(aiCounter > hammer);
useGameStore.getState().foldToCounter();
verifySale(folded, buyer, aiCounter, false);

const originalMatched = startLot("original-matched", original);
useGameStore.getState().tickTimer();
useGameStore.getState().exerciseRtm();
verifyPending(originalMatched, "original_match");
useGameStore.getState().matchCounter();
verifySale(originalMatched, original, aiCounter, true);

const regular = startLot("regular", buyer, 0);
useGameStore.getState().tickTimer();
verifySale(regular, buyer, hammer, false);

const legacy = startLot("legacy-pending");
useGameStore.getState().tickTimer();
const pending = useGameStore.getState();
const legacyState = {
  ...pending,
  playerMigrationVersion: 1,
  teams: { ...pending.teams, [buyer]: { ...pending.teams[buyer], remainingPurse: 900, spentAmount: hammer,
    squad: [legacy.id], overseasPlayersCurrent: 1 } },
  players: { [legacy.id]: { ...legacy, currentTeamId: buyer,
    iplHistory: [...legacy.iplHistory, { teamId: buyer, season: String(season), price: hammer }] } },
  auction: { ...pending.auction, soldPlayerIds: [legacy.id],
    teamPurses: { ...pending.auction.teamPurses, [buyer]: { remaining: 900, squadCount: 1 } } },
};
const merge = useGameStore.persist.getOptions().merge;
const repaired = merge(legacyState, pending);
useGameStore.setState(repaired);
verifyPending(legacy, "winner_counter");
useGameStore.setState(merge(repaired, pending));
verifyPending(legacy, "winner_counter");
useGameStore.getState().passCounter();
verifySale(legacy, original, hammer, true);

const scheduled = [];
const schedule = global.setTimeout;
global.setTimeout = (fn, delay, ...args) => {
  if (delay === 2200) scheduled.push(fn);
  else return schedule(fn, delay, ...args);
};
try {
  for (const outcome of ["sold", "unsold", "restored-sale", "restored-unsold"]) {
    const player = startLot(outcome, buyer, 0);
    const next = { ...player, id: `${outcome}-next`, basePrice: 100 };
    const { auction, players } = useGameStore.getState();
    const unsold = outcome.endsWith("unsold");
    useGameStore.setState({
      players: { ...players, [next.id]: next },
      auction: {
        ...auction,
        sets: [{ playerIds: [player.id, next.id], currentIndex: 0 }],
        currentHighBidderTeamId: unsold ? null : buyer,
      },
    });
    useGameStore.getState().tickTimer();
    const settled = useGameStore.getState();
    if (outcome.startsWith("restored")) {
      useGameStore.setState({ auction: { ...settled.auction, soldFlash: null, unsoldFlash: null } });
      useGameStore.getState().tickTimer();
    } else {
      useGameStore.getState().dismissSoldFlash();
    }
    for (const callback of scheduled.splice(0)) callback();
    const advanced = useGameStore.getState();
    assert.equal(advanced.auction.currentPlayer.id, next.id);
    assert.equal(advanced.auction.currentLotIndex, 1);
    assert.equal(advanced.auction.soldFlash, null);
    assert.equal(advanced.auction.unsoldFlash, null);
    assert.equal(advanced.auction.saleHistory.length, unsold ? 0 : 1);
    assert.equal(advanced.teams[buyer].remainingPurse, unsold ? purse : purse - hammer);
  }
  useGameStore.setState({ auction: null });
} finally {
  global.setTimeout = schedule;
}
console.log("Live RTM settlement, auction advancement and recovery from stuck lots verified.");
