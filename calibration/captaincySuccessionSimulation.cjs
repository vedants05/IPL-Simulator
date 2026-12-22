const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const resolve = Module._resolveFilename;
Module._resolveFilename = function (id, ...args) {
  return resolve.call(this, id.startsWith("@/") ? path.resolve(id.slice(2)) : id, ...args);
};
require.extensions[".ts"] = (m, file) => m._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
}).outputText, file);
const { reviewCaptain, captaincySuccessor } = require("../lib/logic/captaincyReview.ts");
const { appointAiTeamLeadership } = require("../lib/logic/aiLeadership.ts");

const promotions = {};
let changes = 0;
for (let run = 0; run < 20; run++) {
  for (let club = 0; club < 10; club++) {
    const id = `club-${club}`;
    const squad = Array.from({ length: 15 }, (_, i) => ({
      id: `p${i}`, name: `Player ${i}`, currentTeamId: id, nationality: i < 10 ? "Indian" : "Australian",
      age: 24 + i % 12, role: i === 0 ? "WK-Batsman" : i < 7 ? "Batsman" : i < 10 ? "All-rounder" : "Pace Bowler",
      currentBatting: i < 10 ? 87 - i : 35, potentialBatting: i < 10 ? 89 - i : 35,
      currentBowling: i >= 7 ? 77 + i % 4 : 35, potentialBowling: i >= 7 ? 82 : 35,
      captaincy: 87 - i, iplHistory: [],
    }));
    const players = Object.fromEntries(squad.map(p => [p.id, p]));
    let team = { id, squad: squad.map(p => p.id), retainedPlayers: [], captainContinuityId: "p0", viceCaptainContinuityId: "p3" };
    for (let season = 2027; season < 2042; season++) {
      const expectedPosition = 2 + ((run + club) % 6);
      const finalPosition = 1 + ((run * 13 + club * 7 + season * 17 + Math.floor(season / 3)) % 10);
      const previousTitle = season > 2027 && team.won;
      const review = { season, expectedPosition, finalPosition, effectivePressure: Math.max(0, 20 + 11 * (finalPosition - expectedPosition)) };
      team.captainReview = reviewCaptain(team, review, previousTitle, players[team.captainContinuityId], players);
      const successor = team.captainReview?.replace && captaincySuccessor(team, players, season + 1);
      if (successor) {
        const key = successor.id === team.viceCaptainContinuityId ? `${successor.name} (vice-captain)` : successor.name;
        promotions[key] = (promotions[key] ?? 0) + 1;
        changes++;
        team.captainDismissal = { playerId: team.captainContinuityId, season: season + 1 };
        team.captainContinuityId = successor.id;
        const fallback = appointAiTeamLeadership({ ...team, captainContinuityId: null }, squad, season + 1);
        require("node:assert/strict").notEqual(fallback.captainId, team.captainDismissal.playerId);
        team.viceCaptainContinuityId = appointAiTeamLeadership(team, squad, season + 1).viceCaptainId;
      }
      team.won = finalPosition === 1;
    }
  }
}
console.log(JSON.stringify({ franchiseSeasons: 3000, changes, promotions }));
if (process.argv.includes("--verify")) require("./captaincyReviewVerification.ts");
