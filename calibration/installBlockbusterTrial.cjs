// Replace the experimental decision only in this Node process. All successful
// offers still pass the store's normal ownership, finance and transfer checks.
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const {findTrades} = require("./blockbusterTrial.cjs");
const { acceptsAssets } = require("./trialTradeAssets.cjs");
const { getTradeablePlayers } = require("../lib/logic/tradeAvailability");
const previous = Module._extensions[".ts"];
const storePath = path.resolve(__dirname,"../lib/store/gameStore.ts");
const approved = new WeakSet();
function listings(state) {
  return getTradeablePlayers({
    players: state.players, teams: state.teams, season: state.currentSeason,
    seasonStats: Object.fromEntries(state.careerSeasonArchives.map(a => [a.season,a.playerStats])),
    excludedIds: new Set([...Object.keys(state.activeInjuries), ...state.tradeRecords
      .filter(t => t.source !== "opening" && t.season === state.currentSeason)
      .flatMap(t => [...t.outgoingPlayerIds,...t.incomingPlayerIds])]),
  });
}
function checkAssets(offered, requested, proposer, recipient, state) {
  let block;
  return acceptsAssets(offered, requested, proposer, recipient, state, id => {
    block ??= listings(state);
    return block.find(entry => entry.playerId === id);
  });
}
globalThis.blockbusterTrial = { findTrades, approved, listings, checkAssets };
Module._extensions[".ts"] = function(module, file) {
  if (file !== storePath) return previous(module,file);
  let source = fs.readFileSync(file,"utf8").replaceAll("\r\n","\n");
  const start = source.indexOf("        // Explore a star-for-star deal");
  const end = source.indexOf("        for (const seeker of ordered) {\n          if (rankOf",start);
  const balance = "if (!isTradeBalanced({\n            offeredValue: recipientIncomingValue,";
  const requested = "const requestedPlayers = input.requestedPlayerIds.map((id) => state.players[id]);";
  if (start<0 || end<0 || source.split(balance).length!==2 || source.split(requested).length!==2) throw Error("Trade implementation changed; review trial integration.");
  source = source.slice(0,start) + `
        const trial = globalThis.blockbusterTrial;
        const listings = trial.listings(state);
        for (const deal of trial.findTrades({state,ordered,auctionType,block:listings,eligible:eligibleForAITrade})) {
          const input = {proposerTeamId:deal.buyer,recipientTeamId:deal.owner,offeredPlayerIds:deal.pack,requestedPlayerIds:[deal.star],
            salaries:Object.fromEntries([deal.star,...deal.pack].map(id=>[id,getTradeSalaryBand(state.players[id],state.currentSeason).demand])),
            date,finalDate,auctionType,explanation:deal.origin + " | " + (deal.reason ?? "Both clubs improved their projected XI.")};
          trial.approved.add(input);
          const before = get().tradeRecords.length;
          if (get().executeTrade(input)) return get().tradeRecords.slice(before);
        }
` + source.slice(end);
  source = source.replace(balance,balance.replace("if (!isTradeBalanced","if (!globalThis.blockbusterTrial.approved.has(input) && !isTradeBalanced"));
  source = source.replace(requested, requested + "\n          if (!globalThis.blockbusterTrial.checkAssets(offeredPlayers, requestedPlayers, proposer, recipient, state)) return state;");
  module._compile(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText,file);
};

