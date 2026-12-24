import { addInjuryDays, createPlayerInjury } from "@/lib/logic/injuries";
import { DEFAULT_FACE } from "@/lib/logic/regenFace";
import type { Player } from "@/lib/types";
import type { AvailabilityPeriod } from "@/lib/logic/matchAvailability";
import type { ProfileModalMatch } from "./PlayerProfileModal";

export const PLAYER_PROFILE_PREVIEW_ID = "test-all-rounder";

export function createPlayerProfilePreview(template: Player, idol: Player, currentDate: string, currentSeason = Number(currentDate.slice(0, 4))) {
  const teamId = "RCB";
  const player: Player = {
    ...template,
    id: PLAYER_PROFILE_PREVIEW_ID,
    name: "Ramakrishnan Balasubramanian",
    nationality: "Overseas",
    country: "United Arab Emirates",
    state: "Ras Al Khaimah",
    age: 33,
    faceRecipe: {
      ...DEFAULT_FACE, head: 4, skin: 6, hair: 5, hairColour: 2,
      eyes: 4, nose: 4, mouth: 4, brows: 4, beard: 2,
    },
    dateOfBirth: "1993-05-12",
    currentTeamId: teamId,
    iplHistory: [
      { teamId, season: String(currentSeason), price: 1800 },
      { teamId: "MI", season: String(currentSeason - 1), price: 1600, seasonStats: { balls: 430, runsConceded: 470, oversBowled: 64, matches: 16, runs: 745, wickets: 29 } },
      { teamId: "KKR", season: String(currentSeason - 2), price: 1400, seasonStats: { balls: 340, runsConceded: 410, oversBowled: 56, matches: 14, runs: 510, wickets: 21 } },
      { teamId: "CSK", season: String(currentSeason - 3), price: 1200, seasonStats: { balls: 170, runsConceded: 390, oversBowled: 48, matches: 12, runs: 205, wickets: 8 } },
      { teamId: "PBKS", season: String(currentSeason - 4), price: 1000, seasonStats: { balls: 210, runsConceded: 310, oversBowled: 40, matches: 10, runs: 290, wickets: 13 } },
    ],
    role: "All-Rounder",
    currentBatting: 94,
    potentialBatting: 98,
    currentBowling: 94,
    potentialBowling: 97,
    battingStyle: "Right-hand",
    bowlingStyle: "Pacer",
    paceSpeedBand: "fast_medium",
    powerplayBowling: 80,
    middleOversBowling: 98,
    deathBowling: 80,
    isOpener: true,
    onlyOpensOrBenched: false,
    isFinisher: false,
    isCoreBatter: true,
    hasBattedAt3: true,
    hasBattedAt4: true,
    hasBattedAt5: true,
    hasBattedAt6: true,
    hasBattedAt7: true,
    battingAggression: 80,
    bowlingHand: "Right-hand",
    bowlingUsage: "frontline",
    isCapped: true,
    internationalDebutDate: "2015-06-12",
    internationalDebutCountry: "United Arab Emirates",
    isT20IRetired: true,
    t20iRetirement: { effectiveOn: "2026-07-15", reason: "historical", source: "historical" },
    iplTitleSeasons: [2022, 2024],
    iplRunnerUpSeasons: [2023],
    iplOrangeCapSeasons: [2024],
    iplPurpleCapSeasons: [2025],
    iplMvpSeasons: [2024, 2025],
    iplEmergingPlayerSeasons: [2015],
    idol: { playerId: idol.id, name: idol.name, rating: 98, reason: "Test profile inspiration." },
  };
  const injuries = [
    { conditionId: "shoulder-dislocation", daysAgo: 120 },
    { conditionId: "gastrointestinal", daysAgo: 180 },
    { conditionId: "achilles-rupture", daysAgo: 300 },
  ].map(({ conditionId, daysAgo }) => {
    const date = addInjuryDays(currentDate, -daysAgo);
    const injury = createPlayerInjury({
      player, teamId, date, season: Number(date.slice(0, 4)), source: "match",
      seed: player.id, category: "major", conditionId,
    });
    return { ...injury, endedOn: injury.actualReturnDate };
  });
  const opponents = ["MI", "KKR", "CSK", "PBKS", "RR", "DC", "SRH", "GT", "LSG"];
  let randomState = 2027;
  const random = (maximum: number) => {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState % maximum;
  };
  const availability = {
    id: "test-profile-partial-absence",
    playerId: player.id,
    season: currentSeason,
    status: "confirmed",
    reason: "Personal reasons",
    startsOn: `${currentSeason}-01-09`,
    endsOn: `${currentSeason}-01-15`,
  } satisfies AvailabilityPeriod;
  const fixtures: ProfileModalMatch[] = Array.from({ length: 14 }, (_, index) => {
    const opponent = opponents[index % opponents.length];
    const runs = random(110);
    const balls = Math.max(1, Math.ceil(runs / 2) + random(10));
    const wickets = random(6);
    const runsConceded = 15 + random(32);
    const notOut = random(4) === 0;
    const won = random(3) !== 0;
    const fours = Math.floor(runs / 10);
    const sixes = Math.floor((runs - fours * 4) / 12);
    const battingInnings = {
      batting: [{ id: player.id, runs, balls, fours, sixes, notOut, dismissal: notOut ? "not out" : "caught" }],
      bowling: [],
    };
    const bowlingInnings = {
      batting: [],
      bowling: [{ id: player.id, wickets, runsConceded, overs: 4 }],
    };
    const home = index % 2 === 0;
    const date = `${currentSeason}-01-${String(index * 2 + 1).padStart(2, "0")}`;
    const absent = date >= availability.startsOn && date <= availability.endsOn;
    return {
      id: `test-profile-match-${index + 1}`,
      matchNumber: index + 1,
      date,
      teamA: home ? teamId : opponent,
      teamB: home ? opponent : teamId,
      played: true,
      winner: won ? teamId : opponent,
      ...(!absent && {
        simulation: {
          playerOfTheMatchId: won && (runs >= 70 || wickets >= 4) ? player.id : undefined,
          lineups: { [teamId]: { startingXI: [player.id], finalXI: [player.id] } },
          innings: [battingInnings, bowlingInnings],
        },
        scorecard: {
          inningsA: home ? battingInnings : bowlingInnings,
          inningsB: home ? bowlingInnings : battingInnings,
        },
      }),
    };
  });
  return { player, injuries, fixtures, availability: [availability] };
}
