import type { Player } from "../types";
import { applyOpeningTrades } from "./openingTrades";
import { OPENING_MINI_SEASON, OPENING_RETENTIONS } from "./openingRetentionLists";

// The opening sheets include players that may be absent from older roster bundles.
// The regular database profile takes precedence whenever present.
export const OPENING_PLAYER_PROFILES = [
  {
    name: "Yash Dayal", date_of_birth: "1997-12-13", age: 28, nationality: "India", state: "Uttar Pradesh", primary_role: "Bowler (Pace)", bowling_type: "Pacer", bowling_hand: "Left", current_batting: 20, potential_batting: 24, current_bowling: 79, potential_bowling: 82, team_2026: "RCB", salary_2026: 5,
    team_2025: "RCB", salary_2025: 5, team_2024: "RCB", salary_2024: 5,
    team_2023: "GT", salary_2023: 3.2, team_2022: "GT", salary_2022: 3.2,
    ipl_games: 43, ipl_runs: 4, ipl_batting_innings: 4, ipl_not_outs: 1, ipl_balls_faced: 9,
    ipl_average: 1.33, ipl_strike_rate: 44.44, ipl_high_score: 3,
    ipl_bowling_innings: 43, ipl_bowling_balls: 871, ipl_runs_conceded: 1390, ipl_wickets: 41,
    ipl_bowling_average: 33.90, ipl_best_bowling_wickets: 3, ipl_best_bowling_runs: 20,
    ipl_catches: 8, ipl_run_outs: 2,
  },
  { name: "Luvnith Sisodia", date_of_birth: "2000-01-15", age: 26, nationality: "India", state: "Karnataka", primary_role: "Wicketkeeper-Batter", batting_hand: "Left", can_keep_wickets: true, opener: true, current_batting: 71, potential_batting: 78, team_2026: "KKR", salary_2026: .30 },
  {
    name: "Mustafizur Rahman", date_of_birth: "1995-09-06", age: 31, nationality: "Bangladesh", overseas_status: "Overseas", status: "Capped", primary_role: "Bowler (Pace)", bowling_type: "Pacer", bowling_hand: "Left", current_batting: 18, potential_batting: 18, current_bowling: 84, potential_bowling: 84, death_bowling: 88, team_2026: "KKR", salary_2026: 9.20,
    ipl_games: 60, ipl_runs: 13, ipl_batting_innings: 10, ipl_not_outs: 8, ipl_balls_faced: 24,
    ipl_average: 6.50, ipl_strike_rate: 54.17, ipl_high_score: 8, ipl_sixes: 1,
    ipl_bowling_innings: 60, ipl_bowling_balls: 1364, ipl_runs_conceded: 1849, ipl_wickets: 65,
    ipl_bowling_average: 28.45, ipl_best_bowling_wickets: 4, ipl_best_bowling_runs: 29,
    ipl_four_wicket_hauls: 1, ipl_catches: 7,
  },
  {
    name: "Navdeep Saini", date_of_birth: "1992-11-23", age: 33, nationality: "India", state: "Haryana", status: "Capped", primary_role: "Bowler (Pace)", bowling_type: "Pacer", bowling_hand: "Right", current_batting: 21, potential_batting: 21, current_bowling: 73, potential_bowling: 75, team_2026: "KKR", salary_2026: .75,
    ipl_games: 34, ipl_runs: 33, ipl_batting_innings: 7, ipl_not_outs: 3, ipl_balls_faced: 37,
    ipl_average: 8.25, ipl_strike_rate: 89.19, ipl_high_score: 12, ipl_fours: 3,
    ipl_bowling_innings: 33, ipl_bowling_balls: 676, ipl_runs_conceded: 1011, ipl_wickets: 23,
    ipl_bowling_average: 43.96, ipl_best_bowling_wickets: 3, ipl_best_bowling_runs: 40, ipl_catches: 8,
  },
  { name: "Emanjot Chahal", date_of_birth: "2004-08-17", age: 22, nationality: "India", state: "Punjab", primary_role: "All-Rounder", bowling_type: "Spinner", bowling_hand: "Left", current_batting: 65, potential_batting: 73, current_bowling: 68, potential_bowling: 79, team_2026: "RR", salary_2026: .30 },
  {
    name: "Dilshan Madushanka", date_of_birth: "2000-09-18", age: 26, nationality: "Sri Lanka", overseas_status: "Overseas", status: "Capped", primary_role: "Bowler (Pace)", bowling_type: "Pacer", bowling_hand: "Left", current_batting: 24, potential_batting: 25, current_bowling: 78, potential_bowling: 84, team_2026: "SRH", salary_2026: .75,
    ipl_games: 1, ipl_bowling_innings: 1, ipl_bowling_balls: 24, ipl_runs_conceded: 36,
    ipl_wickets: 1, ipl_bowling_average: 36, ipl_best_bowling_wickets: 1, ipl_best_bowling_runs: 36,
    ipl_catches: 2,
  },
];

const contracts = new Map(Object.entries(OPENING_RETENTIONS).flatMap(([teamId, { kept, released }]) =>
  [...kept, ...released].map(([playerId, price]) => [playerId, { teamId, price }] as const),
));

export function applyOpeningRetentionContracts(players: Player[]): Player[] {
  const opening = players.map(player => {
    const contract = contracts.get(player.id);
    if (!contract) return player.currentTeamId && OPENING_RETENTIONS[player.currentTeamId]
      ? { ...player, currentTeamId: null }
      : player;
    return {
      ...player,
      currentTeamId: contract.teamId,
      openingContractSeason: OPENING_MINI_SEASON,
      openingContractPrice: contract.price,
    };
  });
  // Opening trade terms are fixed, including the Kuldeep salary override.
  return applyOpeningTrades(opening);
}
