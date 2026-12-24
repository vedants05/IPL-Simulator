import { applyOpeningRetentionContracts, OPENING_PLAYER_PROFILES } from "../data/openingRetentionRoster";
import { correctOpeningPotential, openingBattingRatings } from "../data/openingRatings";
import { isRemovedPlayingProfile } from "../data/removedPlayingProfiles";
import { correctIplCareerStats } from "../data/iplCareerCorrections";
import { correctBenStokesIplHistory } from "../logic/playerHistory";
import { sourceT20IRetirement } from '../data/t20iRetirementStatus';
import { Player, Nationality, Role, Potential, BowlingType, IPLStats, T20IStats } from "../types";
import { calculateBasePrice } from "../logic/playerBasePrice";
import { correctNumberSevenBattingPosition, correctNarineBattingPosition, correctWillJacksOpeningRole, enforceBattingPositionEligibility } from "../logic/playerBattingPositions";

export { calculateBasePrice } from "../logic/playerBasePrice";

export const TEAM_MAP: Record<string, string> = {
  "Kolkata Knight Riders": "KKR",
  "Mumbai Indians": "MI",
  "Royal Challengers Bengaluru": "RCB",
  "Gujarat Titans": "GT",
  "Rajasthan Royals": "RR",
  "Lucknow Super Giants": "LSG",
  "Sunrisers Hyderabad": "SRH",
  "Punjab Kings": "PBKS",
  "Chennai Super Kings": "CSK",
  "Delhi Capitals": "DC",
};

export const ROLE_MAP: Record<string, string> = {
  "Batter": "Batsman",
  "Bowler (Pace)": "Pace Bowler",
  "Bowler (Spinner)": "Spin Bowler",
  "All-Rounder": "All-Rounder",
  "Wicketkeeper-Batter": "WK-Batsman",
};

export function toSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[.\s]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export function bowlStyle(bowlType: string | null): BowlingType | null {
  if (!bowlType || bowlType === "NA") return null;
  if (bowlType === "Spinner") return "Spinner";
  if (bowlType === "Pacer") return "Pacer";
  return null;
}

export function genPotential(curBat: number, potBat: number, curBowl: number, potBowl: number, age: number): Potential {
  const maxCur = Math.max(curBat, curBowl);
  const maxPot = Math.max(potBat, potBowl);
  const gap    = maxPot - maxCur;
  if (maxCur >= 88)           return "World Class";
  if (gap >= 15 && age <= 22) return "Wonderkid";
  if (gap >= 8)               return "Promising";
  return "Established";
}

function readOptionalRating(value: unknown): number | undefined {
  if (value == null || value === "") return undefined;
  const rating = Number(value);
  return Number.isFinite(rating) ? Math.max(0, Math.min(100, rating)) : undefined;
}

function readBoolean(value: unknown): boolean {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") return value !== 0;
  if (typeof value === "string") return ["true", "yes", "y", "1", "retired"].includes(value.trim().toLowerCase());
  return false;
}

// Also used by the offline opening fixture, which already contains mapped rows.
const revisedOpeningSkills = {
  currentBatting: 78, potentialBatting: 88, currentBowling: 73, potentialBowling: 78,
};
const stokesCaptaincy = 92;
const reviewedAuctionRatings: Record<string, Partial<Pick<Player,
  "currentBatting" | "potentialBatting" | "currentBowling" | "potentialBowling">>> = {
  ...openingBattingRatings,
  "hardik-pandya": { currentBatting: 83, potentialBatting: 83, currentBowling: 80, potentialBowling: 80 },
  "axar-patel": { currentBatting: 81, potentialBatting: 81, currentBowling: 81, potentialBowling: 81 },
  "avesh-khan": { currentBowling: 80, potentialBowling: 80 },
  "akash-deep": { currentBowling: 76, potentialBowling: 76 },
  "shai-hope": { currentBatting: 81, potentialBatting: 83, currentBowling: 0, potentialBowling: 0 },
  "mahli-beardman": { currentBowling: 76, potentialBowling: 87 },
  "shamar-joseph": { currentBowling: 78 },
  "nathan-smith": { currentBowling: 79 },
  "nikhil-chaudhary": { currentBowling: 71, potentialBowling: 71 },
  "dan-lawrence": { currentBatting: 78 },
  "jj-basson": { currentBowling: 74, potentialBowling: 87 },
};

const bassonProfile = {
  name: "JJ Basson", nationality: "South Africa", overseas_status: "Overseas",
  age: 18, date_of_birth: "2008-04-07", status: "Uncapped", primary_role: "Bowler (Pace)",
  batting_hand: "LHB", bowling_hand: "Left", bowling_type: "Pacer", bowling_usage: "frontline",
  current_batting: 25, potential_batting: 33, current_bowling: 74, potential_bowling: 87,
  batting_aggression: 45, powerplay_batting: 42, middle_overs_batting: 40, death_batting: 44,
  powerplay_bowling: 58, middle_overs_bowling: 48, death_bowling: 51,
  stamina: 42, consistency: 48, professionalism: 58, injury_proneness: 45,
  pace_rating: 47, spin_rating: 44, pace_speed_band: "fast_medium",
  big_match_rating: 47, pressure_rating: 49, fielding_rating: 59,
  wicketkeeping_rating: 30, reputation: 3, captaincy: 38,
};

export function mapRowsToPlayers(data: any[]): Player[] {
  const openingProfiles = new Map(OPENING_PLAYER_PROFILES.map(profile => [profile.name, profile]));
  const seenIds = new Set<string>();

  const players = data
    .map((row: any) => {
    const rawTeam = row.team || "";
    const teamId = TEAM_MAP[rawTeam] || null;
    const name = row.name;
    const age = parseInt(row.age) || 0;
    const openingContractPrice = Math.round((parseFloat(row.ipl_2026_salary) || 0) * 100);
    const nat = row.overseas_status === "Overseas" ? "Overseas" : "Indian";
    const isCapped = row.status === "Capped"
      || Boolean(typeof row.international_debut_date === "string" && row.international_debut_date.trim())
      || (parseInt(row.t20i_matches) || 0) > 0
      || name === "Yash Thakur";
    const role = (ROLE_MAP[row.primary_role] ?? "Batsman") as Role;
    const bowlType = row.bowling_type || "NA";
    const batHand = (row.batting_hand || "").includes("LHB") || (row.batting_hand || "").toLowerCase().includes("left") ? "Left-hand" : "Right-hand";
    const bowlHand = (row.bowling_hand || "").toLowerCase().includes("left") ? "Left-hand" : (row.bowling_hand || "").toLowerCase().includes("right") ? "Right-hand" : null;

    const isGurnoorBrar = name === "Gurnoor Singh Brar";
    const isRachinRavindra = name === "Rachin Ravindra";
    const curBat = isRachinRavindra ? revisedOpeningSkills.currentBatting : parseInt(row.current_batting) || 0;
    const potBat = isRachinRavindra ? revisedOpeningSkills.potentialBatting : parseInt(row.potential_batting) || 0;
    const curBowl = isRachinRavindra ? revisedOpeningSkills.currentBowling : isGurnoorBrar ? 78 : parseInt(row.current_bowling) || 0;
    const potBowl = isRachinRavindra ? revisedOpeningSkills.potentialBowling : isGurnoorBrar ? 84 : parseInt(row.potential_bowling) || 0;
    
    const reputation = parseInt(row.reputation) || 5;
    const isWicketkeeper = row.can_keep_wickets === true;
    const isPartTimeWk = name === "Rahul Tripathi" ? false : row.part_time_wicketkeeper === true;
    const isOpener = name === "Finn Allen" || name === "Ayush Mhatre" || name === "Ben Stokes" || row.opener === true;
    const isRiyanParag = name === "Riyan Parag";
    const isRishabhPant = name === "Rishabh Pant";
    const isSuryanshShedge = name === "Suryansh Shedge";
    const isFinisher = isRishabhPant ? false : (isSuryanshShedge ? true : (isRiyanParag ? false : row.finisher === true));
    const isAnukul = name === "Anukul Roy";
    const isCoreBatter = isRishabhPant ? true : (isRiyanParag ? true : (isAnukul ? false : row.core_batter === true));
    const onlyOpensOrBenched = name === "Finn Allen" ? true : row.only_opener === true;
    const captaincy = name === "Ben Stokes" ? stokesCaptaincy : parseInt(row.captaincy) || 50;
    // The source field is a positive desire flag. A false value means that the
    // player must not be offered IPL captaincy.
    const isIplCaptaincyUnavailable = row.ipl_captain_desire === false;
    const setForRelease = row.set_for_release === true;
    const battingAggression = name === "Vaibhav Suryavanshi"
      ? 99
      : parseInt(row.batting_aggression) || 50;
    
    const isPhillips = name === "Glenn Phillips";
    const isTripathi = name === "Rahul Tripathi";
    const hasBattedAt3 = isPhillips ? true : row.has_batted_at_3 === true;
    const hasBattedAt4 = isRishabhPant ? true : row.has_batted_at_4 === true;
    const hasBattedAt5 = row.has_batted_at_5 === true;
    const hasBattedAt6 = isSuryanshShedge ? true : (isTripathi ? false : row.has_batted_at_6 === true);
    const hasBattedAt7 = isSuryanshShedge ? true : (isTripathi ? false : row.has_batted_at_7 === true);

    const playerRating = Math.max(curBat, curBowl);
    const base = calculateBasePrice(isCapped, nat, playerRating, reputation);

    let id = toSlug(name);
    if (seenIds.has(id)) {
      id = `${id}-${(teamId || "unsold").toLowerCase()}`;
    }
    seenIds.add(id);

    // The opening roster can fill verified historical gaps in older database rows.
    const historyFallback = openingProfiles.get(name);
    const iplHistory: { teamId: string; season: string; price: number }[] = [];
    const seasons = [
      "2026", "2025", "2024", "2023", "2022", "2021", "2020", "2019", "2018", "2017", "2016", "2015", "2014", "2013", "2012", "2011", "2010", "2009", "2008"
    ];
    for (const season of seasons) {
      const fallback = historyFallback?.[`team_${season}` as keyof typeof historyFallback];
      const useFallback = Number(season) < 2026 && fallback && (!row[`team_${season}`] || row[`team_${season}`] === "UNSOLD");
      const teamVal = useFallback ? fallback : row[`team_${season}`];
      const salaryVal = useFallback ? historyFallback?.[`salary_${season}` as keyof typeof historyFallback] : row[`salary_${season}`];
      if (teamVal) {
        iplHistory.push({
          teamId: teamVal,
          season,
          price: salaryVal ? Math.round(salaryVal * 100) : 0,
        });
      } else {
        iplHistory.push({
          teamId: "UNSOLD",
          season,
          price: 0,
        });
      }
    }

    const t20Games = parseInt(row.t20_games) || 0;
    const t20BatInns = parseInt(row.t20_batting_innings) || 0;
    const t20Runs = parseInt(row.t20_runs) || 0;
    const t20Wickets = parseInt(row.t20_wickets) || 0;
    const t20BowlInns = parseInt(row.t20_bowling_innings) || 0;
    const iplBowlBalls = parseInt(row.ipl_bowling_balls) || 0;
    const iplRunsConceded = parseInt(row.ipl_runs_conceded) || 0;
    const iplBestWkts = parseInt(row.ipl_best_bowling_wickets) || 0;
    const iplBestRuns = parseInt(row.ipl_best_bowling_runs) || 0;

    const iplStats: IPLStats = {
      matches: parseInt(row.ipl_games) || 0,
      innings: parseInt(row.ipl_batting_innings) || 0,
      notOuts: parseInt(row.ipl_not_outs) || 0,
      runs: parseInt(row.ipl_runs) || 0,
      ballsFaced: parseInt(row.ipl_balls_faced) || 0,
      battingAverage: parseFloat(row.ipl_average) || 0,
      strikeRate: parseFloat(row.ipl_strike_rate) || 0,
      highScore: parseInt(row.ipl_high_score) || 0,
      fifties: parseInt(row.ipl_fifties) || 0,
      hundreds: parseInt(row.ipl_hundreds) || 0,
      fours: parseInt(row.ipl_fours) || 0,
      sixes: parseInt(row.ipl_sixes) || 0,
      bowlingInnings: parseInt(row.ipl_bowling_innings) || 0,
      bowlingBalls: iplBowlBalls,
      runsConceded: iplRunsConceded,
      wickets: parseInt(row.ipl_wickets) || 0,
      bowlingAverage: parseFloat(row.ipl_bowling_average) || 0,
      economy: iplBowlBalls > 0 ? Math.round((iplRunsConceded / (iplBowlBalls / 6)) * 100) / 100 : 0,
      bestBowlingWickets: iplBestWkts,
      bestBowlingRuns: iplBestRuns,
      bestBowlingFigures: iplBestWkts > 0 ? `${iplBestWkts}/${iplBestRuns}` : "-",
      fourWickets: parseInt(row.ipl_four_wicket_hauls) || 0,
      fiveWickets: parseInt(row.ipl_five_wicket_hauls) || 0,
      catches: parseInt(row.ipl_catches) || 0,
      stumpings: parseInt(row.ipl_stumpings) || 0,
      runOuts: parseInt(row.ipl_run_outs) || 0,
      battingBalls: parseInt(row.ipl_balls_faced) || 0,
      battingDismissals: (parseInt(row.ipl_batting_innings) || 0) - (parseInt(row.ipl_not_outs) || 0),
      bowlingRunsConceded: iplRunsConceded,
    };

    const t20iBestW = parseInt(row.t20i_best_bowling_wickets) || 0;
    const t20iBestR = parseInt(row.t20i_best_bowling_runs) || 0;
    const t20iStats: T20IStats = {
      matches: parseInt(row.t20i_matches) || 0,
      battingInnings: parseInt(row.t20i_batting_innings) || 0,
      notOuts: parseInt(row.t20i_not_outs) || 0,
      runs: parseInt(row.t20i_runs) || 0,
      ballsFaced: parseInt(row.t20i_balls_faced) || 0,
      highScore: parseInt(row.t20i_high_score) || 0,
      highScoreNotOut: Boolean(row.t20i_high_score_not_out),
      fifties: parseInt(row.t20i_fifties) || 0,
      hundreds: parseInt(row.t20i_hundreds) || 0,
      fours: parseInt(row.t20i_fours) || 0,
      sixes: parseInt(row.t20i_sixes) || 0,
      bowlingInnings: parseInt(row.t20i_bowling_innings) || 0,
      bowlingBalls: parseInt(row.t20i_bowling_balls) || 0,
      bowlingMaidens: parseInt(row.t20i_bowling_maidens) || 0,
      runsConceded: parseInt(row.t20i_runs_conceded) || 0,
      wickets: parseInt(row.t20i_wickets) || 0,
      bestBowlingWickets: t20iBestW,
      bestBowlingRuns: t20iBestR,
      bestBowlingFigures: t20iBestW > 0 ? `${t20iBestW}/${t20iBestR}` : "-",
      fourWickets: parseInt(row.t20i_four_wicket_hauls) || 0,
      fiveWickets: parseInt(row.t20i_five_wicket_hauls) || 0,
      catches: parseInt(row.t20i_catches) || 0,
      stumpings: parseInt(row.t20i_stumpings) || 0,
      runOuts: parseInt(row.t20i_run_outs) || 0,
    };

    const batting = {
      matches: t20Games,
      innings: t20BatInns,
      runs: t20Runs,
      average: parseFloat(row.t20_batting_average) || 0.0,
      strikeRate: parseFloat(row.t20_strike_rate) || 0.0,
      fifties: Math.floor(t20Runs / 360),
      hundreds: Math.floor(t20Runs / 1300),
    };

    const bowling = {
      matches: t20BowlInns,
      wickets: t20Wickets,
      economy: t20BowlInns > 0 && parseFloat(row.t20_bowling_average) > 0 
        ? Math.round((8.8 - (curBowl / 100) * 2.5) * 100) / 100 
        : 0.0,
      average: parseFloat(row.t20_bowling_average) || 0.0,
      bestFigures: `${Math.min(6, Math.floor(2 + (curBowl / 100) * 4))}/${15 + Math.floor((100 - curBowl) / 10) * 2}`,
    };

      return correctWillJacksOpeningRole(enforceBattingPositionEligibility({
        id,
        name,
        age,
        preferredShirtNumber: Number.isInteger(row.leadership) && row.leadership >= 0 && row.leadership <= 99
          ? row.leadership : undefined,
        secondaryShirtNumber: Number.isInteger(row.loyalty) && row.loyalty >= 0 && row.loyalty <= 99
          ? row.loyalty : undefined,
        nationality: nat as Nationality,
        country: row.nationality || (nat === "Indian" ? "India" : "Overseas"),
        state: typeof row.state === "string" && row.state.trim() ? row.state.trim() : undefined,
        dateOfBirth: typeof row.date_of_birth === "string" && row.date_of_birth.trim() ? row.date_of_birth.trim() : undefined,
        internationalDebutDate: typeof row.international_debut_date === "string" && row.international_debut_date.trim()
          ? row.international_debut_date.trim()
          : undefined,
        ...sourceT20IRetirement(id, readBoolean(row.is_t20i_retired ?? row.t20i_retired ?? row.international_t20_retired), row.t20i_retirement_date || undefined),
        role,
        battingStyle: batHand as any,
        bowlingStyle: bowlStyle(bowlType),
        bowlingHand: bowlHand,
        basePrice: base,
        isCapped,
        isRetained: false,
        retainedByTeamId: null,
        currentTeamId: teamId,
        potential: genPotential(curBat, potBat, curBowl, potBowl, age),
        currentBatting: curBat,
        potentialBatting: potBat,
        currentBowling: curBowl,
        potentialBowling: potBowl,
        careerStats: {
          batting,
          bowling,
        },
        iplStats,
        iplHistory,
        openingContractPrice,
        openingContractSeason: 2027,
        reputation,
        captaincy,
        isIplCaptaincyUnavailable,
        setForRelease,
        battingAggression,
        isWicketkeeper,
        isPartTimeWk,
        isOpener,
        isFinisher,
        canFloat: typeof row.can_float === "boolean" ? row.can_float : undefined,
        isCoreBatter,
        onlyOpensOrBenched,
        hasBattedAt3,
        hasBattedAt4,
        hasBattedAt5,
        hasBattedAt6,
        hasBattedAt7,
        powerplayBatting: row.powerplay_batting != null ? parseInt(row.powerplay_batting) : undefined,
        middleOversBatting: row.middle_overs_batting != null ? parseInt(row.middle_overs_batting) : undefined,
        deathBatting: row.death_batting != null ? parseInt(row.death_batting) : undefined,
        powerplayBowling: row.powerplay_bowling != null ? parseInt(row.powerplay_bowling) : undefined,
        middleOversBowling: row.middle_overs_bowling != null ? parseInt(row.middle_overs_bowling) : undefined,
        deathBowling: row.death_bowling != null ? parseInt(row.death_bowling) : undefined,
        stamina: row.stamina != null ? parseInt(row.stamina) : undefined,
        consistency: row.consistency != null ? parseInt(row.consistency) : undefined,
        battingConsistency: row.stamina != null ? parseInt(row.stamina) : undefined,
        bowlingConsistency: row.consistency != null ? parseInt(row.consistency) : undefined,
        bowlingEconomyControl: readOptionalRating(row.professionalism),
        bigMatchRating: row.big_match_rating != null ? parseInt(row.big_match_rating) : undefined,
        pressureRating: row.pressure_rating != null ? parseInt(row.pressure_rating) : undefined,
        aggression: battingAggression,
        fieldingRating: readOptionalRating(row.fielding_rating),
        wicketkeepingRating: readOptionalRating(row.wicketkeeping_rating),
        injuryProneness: readOptionalRating(row.injury_proneness),
        paceRating: readOptionalRating(row.pace_rating),
        spinRating: readOptionalRating(row.spin_rating),
        bowlingUsage: typeof row.bowling_usage === "string" ? row.bowling_usage as any : undefined,
        iplTitleSeasons: Array.isArray(row.ipl_title_seasons) ? row.ipl_title_seasons : undefined,
        iplRunnerUpSeasons: Array.isArray(row.ipl_runner_up_seasons) ? row.ipl_runner_up_seasons : undefined,
        iplOrangeCapSeasons: Array.isArray(row.ipl_orange_cap_seasons) ? row.ipl_orange_cap_seasons : undefined,
        iplPurpleCapSeasons: Array.isArray(row.ipl_purple_cap_seasons) ? row.ipl_purple_cap_seasons : undefined,
        iplMvpSeasons: Array.isArray(row.ipl_mvp_seasons) ? row.ipl_mvp_seasons : undefined,
        iplEmergingPlayerSeasons: Array.isArray(row.ipl_emerging_player_seasons) ? row.ipl_emerging_player_seasons : undefined,
        paceSpeedBand: typeof row.pace_speed_band === "string" ? row.pace_speed_band as any : undefined,
        spinStyle: typeof row.spin_style === "string" ? row.spin_style as any : undefined,
        t20iStats,
      }));
    });
  return players.map(correctNarineBattingPosition).map(correctNumberSevenBattingPosition);
}


export function withOpeningRoster(players: Player[]): Player[] {
  const ids = new Set(players.map(player => player.id));
  const missing = [...OPENING_PLAYER_PROFILES, bassonProfile].filter(profile => !ids.has(toSlug(profile.name)));
  return applyOpeningRetentionContracts(
    [...players, ...mapRowsToPlayers(missing)]
      .filter(player => !isRemovedPlayingProfile(player.id, player.name))
      .map((player): Player => {
        // Apply the reviewed opening profile to both roster sources.
        if (player.id === "shai-hope") {
          return {
            ...player,
            bowlingUsage: "does_not_bowl", bowlingEconomyControl: undefined,
            wicketkeepingRating: 82, fieldingRating: 75, captaincy: 83, reputation: 7,
            battingAggression: 68, aggression: 68, battingConsistency: 67, stamina: 67,
            pressureRating: 78, bigMatchRating: 76,
            powerplayBatting: 55, middleOversBatting: 62, deathBatting: 51,
            injuryProneness: 38, paceRating: 63, spinRating: 61,
          };
        }
        if (player.id === "ben-stokes") return {...player, captaincy: stokesCaptaincy};
        if (player.id !== "rachin-ravindra") return player;
        const {currentBatting, potentialBatting, currentBowling, potentialBowling} = revisedOpeningSkills;
        return {...player, ...revisedOpeningSkills,
          potential: genPotential(currentBatting,potentialBatting,currentBowling,potentialBowling,player.age)};
      })
      .map(player => {
        const ratings = reviewedAuctionRatings[player.id];
        if (!ratings) return player;
        const updated = { ...player, ...ratings };
        return { ...updated, potential: genPotential(updated.currentBatting, updated.potentialBatting,
          updated.currentBowling, updated.potentialBowling, updated.age) };
      })
      .map(correctOpeningPotential)
      .map(correctIplCareerStats)
      .map(correctBenStokesIplHistory)
      .map(correctNarineBattingPosition)
      .map(correctNumberSevenBattingPosition),
  );
}
let serverCachedPlayers: Player[] | null = null;
let clientCachedPlayers: Player[] | null = null;

export async function fetchRosterUpdate(etag?: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const response = await fetch("/api/players", {signal: controller.signal, cache: "no-store", headers: etag ? {"If-None-Match":etag} : undefined});
    if (response.status === 304) return null;
    if (!response.ok) throw new Error("Unable to check roster updates");
    const data = await response.json();
    if (!Array.isArray(data) || !data.length) throw new Error("The roster is empty");
    clientCachedPlayers = (data as Player[])
      .filter(player => !isRemovedPlayingProfile(player.id, player.name))
      .map(correctWillJacksOpeningRole);
    return {players:clientCachedPlayers, etag:response.headers.get("etag") ?? undefined};
  } finally { clearTimeout(timeout); }
}

export async function fetchPlayersFromSupabase(forceRefresh = false): Promise<Player[]> {
  try {
    if (typeof window !== "undefined") {
      if (clientCachedPlayers && !forceRefresh) {
        return clientCachedPlayers;
      }
      try {
        await fetchRosterUpdate();
      } catch (e) {
        // Silent fallback
      }
      return clientCachedPlayers ?? [];
    }

    if (serverCachedPlayers && !forceRefresh) {
      return serverCachedPlayers;
    }

    const { supabase } = await import("./client");
    const { data, error } = await supabase
      .from("players")
      .select("*")
      .order("name", { ascending: true });

    if (error || !data) throw error || new Error("No data returned from Supabase");
    serverCachedPlayers = withOpeningRoster(mapRowsToPlayers(data));
    return serverCachedPlayers;
  } catch (err) {
    return serverCachedPlayers ?? [];
  }
}
