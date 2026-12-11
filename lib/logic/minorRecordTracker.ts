import { isAgeSeasonMinorRecord, MINOR_RECORDS, type MinorRecord } from "@/lib/data/minorRecords";
import { type Player } from "@/lib/types";
import { isUninterruptedTwentyOverMatch, requiresFullLengthMinorRecord, type RecordMatchWeatherSource } from "./recordMatchEligibility";
import { oversToBalls } from "./seasonAwards";
import { countBowlingHatTricks } from "./bowlingHatTricks";
import { getBowlingFamily } from "./matchSimulation";

interface MatchScore {
  runs: number;
  wickets: number;
  overs: number;
}

interface ScorecardPlayer {
  name: string;
  id: string;
  battingPosition?: number;
  runs?: number;
  balls?: number;
  fours?: number;
  sixes?: number;
  overs?: number;
  wickets?: number;
  runsConceded?: number;
  maidens?: number;
  dotBalls?: number;
  dismissal?: string;
  didNotBat?: boolean;
}

interface InningsScorecard {
  batting: ScorecardPlayer[];
  bowling: ScorecardPlayer[];
  extras: number;
}

interface MatchScorecard {
  inningsA: InningsScorecard;
  inningsB: InningsScorecard;
}

interface MatchPartnership {
  runs: number;
  batterIds?: string[];
  batterA?: string;
  batterB?: string;
  batterNames?: string[];
  wicket: number;
}

interface MatchSimulationRecord {
  conditions?: NonNullable<RecordMatchWeatherSource["simulation"]>["conditions"];
  partnerships?: MatchPartnership[];
  innings?: Array<{
    battingTeamId?: string;
    bowlingHatTricks?: Record<string, number>;
    partnerships: MatchPartnership[];
    oversDetail?: Array<{
      number?: number;
      bowlerId?: string;
      bowlerName?: string;
      runs?: number;
      deliveries: Array<{
        strikerId: string;
        strikerName?: string;
        bowlerId?: string;
        bowlerName?: string;
        overNumber?: number;
        runsOffBat: number;
        totalRuns?: number;
        extras?: { wides: number; noBalls: number };
        isLegal: boolean;
        wicket?: {
          playerId: string;
          kind: string;
          bowlerCredited: boolean;
          fielderId?: string;
          fielderName?: string;
        };
      }>;
    }>;
  }>;
  battingFirstTeamId?: string;
  winnerId?: string;
  playerOfTheMatchId?: string;
  playerOfTheMatchName?: string;
  superOver?: { played: boolean };
  lineups?: Record<string, {
    captainId?: string | null;
    startingXI: string[];
    finalXI: string[];
  }>;
}

export interface MinorRecordMatch {
  id: string;
  teamA: string;
  teamB: string;
  played: boolean;
  scoreA?: MatchScore;
  scoreB?: MatchScore;
  scorecard?: MatchScorecard;
  simulation?: MatchSimulationRecord;
  winner?: string;
  date?: string;
  time?: string;
  matchNumber?: number;
  stage?: "qualifier1" | "eliminator" | "qualifier2" | "final";
  battingOrderUnknown?: boolean;
}
type Match = MinorRecordMatch;

function compareMatches(a: Match, b: Match) {
  return (a.date ?? "").localeCompare(b.date ?? "") || (a.time ?? "").localeCompare(b.time ?? "")
    || (a.matchNumber ?? 0) - (b.matchNumber ?? 0) || a.id.localeCompare(b.id);
}

interface BattingSeasonStat {
  id: string;
  name: string;
  teamId: string;
  runs: number;
  balls?: number;
  matches?: number;
  battingInnings?: number;
  wickets?: number;
  runsConceded?: number;
  oversBowled?: number;
  catches?: number;
  stumpings?: number;
  maidens?: number;
  fours?: number;
  sixes?: number;
  dotBalls?: number;
  powerplayWickets?: number;
  ageAtSeasonStart?: number;
}

export interface MinorRecordEvaluationContext {
  players?: Record<string, Player>;
  /** Completed fixtures in the active season, including the match being evaluated. */
  fixtures?: Match[];
  /** Auction prices are stored in lakh throughout the game. */
  auctionSales?: Array<{ playerId: string; teamId: string; price: number }>;
  /** Only categories that the retained evidence can support. */
  canEvaluate?: (id: string) => boolean;
}

type RecordChangeKind = "broken" | "extended";

function sameRecordHolder(left: string, right: string) {
  return left.trim().toLocaleLowerCase("en-GB") === right.trim().toLocaleLowerCase("en-GB");
}

function nextBreakSequence(records: MinorRecord[]) {
  return records.reduce((latest, record) => Math.max(latest, record.breakSequence ?? 0, record.breakHistory?.at(-1)?.sequence ?? 0), 0) + 1;
}

function applyRecordAchievement(
  records: MinorRecord[],
  previous: MinorRecord,
  updates: Pick<MinorRecord, "value" | "holder" | "season" | "notes" | "source" | "verified">,
  occurredOn: string,
): { record: MinorRecord; kind: RecordChangeKind } {
  const newSeasonAchievement = !previous.id.startsWith("career-")
    && previous.season != null && updates.season != null
    && previous.season !== updates.season;
  if (sameRecordHolder(previous.holder, updates.holder) && !newSeasonAchievement) {
    const sequence = nextBreakSequence(records);
    const history = previous.breakHistory ?? (previous.lastBrokenOn ? [{
      on: previous.lastBrokenOn, sequence: previous.breakSequence ?? 0, holder: previous.holder,
      value: previous.value, previousHolder: previous.previousHolder ?? "Previous holder",
      previousValue: previous.previousValue ?? "—",
    }] : []);
    const last = history.at(-1);
    const sameSeasonAggregate = /^\d{4}$/.test(occurredOn) && last?.on === occurredOn && last.extended;
    return {
      kind: "extended",
      record: {
        ...previous,
        ...updates,
        lastExtendedOn: occurredOn,
        breakHistory: [
          ...(sameSeasonAggregate ? history.slice(0, -1) : history),
          { on: occurredOn, sequence, holder: updates.holder, value: updates.value,
            previousHolder: previous.holder, previousValue: sameSeasonAggregate ? last.previousValue : previous.value,
            extended: true },
        ],
      },
    };
  }

  const sequence = nextBreakSequence(records);
  return {
    kind: "broken",
    record: {
      ...previous,
      ...updates,
      lastBrokenOn: occurredOn,
      breakSequence: sequence,
      lastExtendedOn: undefined,
      previousHolder: previous.holder,
      previousValue: previous.value,
      breakHistory: [
        ...(previous.breakHistory ?? (previous.lastBrokenOn ? [{
          on: previous.lastBrokenOn,
          sequence: previous.breakSequence ?? 0,
          holder: previous.holder,
          value: previous.value,
          previousHolder: previous.previousHolder ?? "Previous holder",
          previousValue: previous.previousValue ?? "—",
        }] : [])),
        { on: occurredOn, sequence, holder: updates.holder, value: updates.value, previousHolder: previous.holder, previousValue: previous.value },
      ],
    },
  };
}

export function updateAgeSeasonMinorRecords(
  records: MinorRecord[],
  stats: Record<string, BattingSeasonStat>,
  teams: Record<string, { shortName?: string }>,
  season: number,
  ageForPlayer: (playerId: string) => number | undefined,
): MinorRecord[] {
  const leaders = new Map<string, { stat: BattingSeasonStat; value: number; unit: string }>();
  for (const stat of Object.values(stats)) {
    const age = stat.ageAtSeasonStart ?? ageForPlayer(stat.id);
    if (age == null || !Number.isInteger(age) || age <= 0 || age > 44) continue;
    const bucket = Math.max(age, 20);
    for (const [unit, value] of [["runs", stat.runs], ["wickets", stat.wickets ?? 0]] as const) {
      const id = `${unit}-by-age-${bucket}`;
      if (value > (leaders.get(id)?.value ?? 0)) leaders.set(id, { stat, value, unit });
    }
  }
  let updated = records;
  records.forEach((record, index) => {
    const leader = leaders.get(record.id);
    if (!leader || leader.value <= Number.parseInt(record.value, 10)) return;
    if (updated === records) updated = [...records];
    const { stat, value, unit } = leader;
    updated[index] = applyRecordAchievement(updated, record, {
      value: `${value} ${unit}`, holder: stat.name, season: String(season),
      notes: teams[stat.teamId]?.shortName ?? stat.teamId, source: "Career simulation", verified: true,
    }, String(season)).record;
  });
  return updated;
}

function clearPlacementEvent(record: MinorRecord): MinorRecord {
  const {
    lastBrokenOn: _lastBrokenOn,
    breakSequence: _breakSequence,
    lastExtendedOn: _lastExtendedOn,
    previousHolder: _previousHolder,
    previousValue: _previousValue,
    breakHistory: _breakHistory,
    ...placement
  } = record;
  return placement;
}

export function isActualMinorRecordBenchmark(record: MinorRecord) {
  if (record.breakHistory?.some((event) => event.matched)) return true;
  if (record.id === "season-runs-uncapped-previous") return false;
  const rankedPrefixes = [
    "all-time-season-runs-",
    "all-time-season-wickets-",
    "career-sixes-",
    "career-centuries-",
    "career-fifties-",
    "career-stumpings-",
    "career-potm-",
  ];
  const prefix = rankedPrefixes.find((candidate) => record.id.startsWith(candidate));
  if (!prefix) return true;
  return Number.parseInt(record.id.slice(prefix.length), 10) === 1;
}

export function updateAllTimeBattingSeasonRecords(
  currentRecords: MinorRecord[],
  seasonStats: Record<string, BattingSeasonStat>,
  teams: Record<string, { shortName?: string }>,
  currentSeason: number,
): MinorRecord[] {
  let records = updateAllTimeRunsRecords(currentRecords, seasonStats, teams, currentSeason);
  records = updateAllTimeBowlingSeasonRecords(records, seasonStats, teams, currentSeason);
  return records;
}

type MinorRecordSeasonArchive = { season: number; playerStats: Record<string, unknown> };

export function archivedMinorRecordStats(archive: MinorRecordSeasonArchive): Record<string, BattingSeasonStat> {
  return Object.fromEntries(Object.entries(archive.playerStats ?? {}).flatMap(([id, value]) => {
    const stat = value as Partial<BattingSeasonStat> | undefined;
    if (!stat || typeof stat.name !== "string" || typeof stat.teamId !== "string") return [];
    return [[id, { ...stat, id, name: stat.name, teamId: stat.teamId, runs: stat.runs ?? 0 }]];
  }));
}

/** Recover only rankings supported by the totals retained in older season archives. */
export function recoverArchivedMinorRecordRankings(
  archives: readonly MinorRecordSeasonArchive[],
  teams: Record<string, { shortName?: string }>,
): MinorRecord[] {
  return [...archives].sort((a, b) => a.season - b.season).reduce((records, archive) =>
    updateAllTimeBattingSeasonRecords(records, archivedMinorRecordStats(archive), teams, archive.season), MINOR_RECORDS);
}

export function recoverArchivedAgeSeasonMinorRecords(
  records: MinorRecord[],
  archives: readonly MinorRecordSeasonArchive[],
  teams: Record<string, { shortName?: string }>,
  ageAnchors: Record<string, { age: number; season: number }>,
): MinorRecord[] {
  const rebuilt = [...archives].sort((a, b) => a.season - b.season).reduce((ageRecords, archive) =>
    updateAgeSeasonMinorRecords(ageRecords, archivedMinorRecordStats(archive), teams, archive.season, (id) => {
      const anchor = ageAnchors[id];
      return anchor && anchor.age + archive.season - anchor.season;
    }), MINOR_RECORDS.filter(isAgeSeasonMinorRecord));
  const recovered = new Map(rebuilt.map((record) => [record.id, record]));
  return records.map((record) => {
    const candidate = recovered.get(record.id);
    return candidate?.source === "Career simulation" && Number.parseInt(candidate.value, 10) >= Number.parseInt(record.value, 10)
      ? candidate : record;
  });
}

function updateAllTimeRunsRecords(
  currentRecords: MinorRecord[],
  seasonStats: Record<string, BattingSeasonStat>,
  teams: Record<string, { shortName?: string }>,
  currentSeason: number,
): MinorRecord[] {
  const leaderboardRecords = currentRecords.filter((record) => record.id.startsWith("all-time-season-runs-"));
  if (leaderboardRecords.length === 0) return currentRecords;

  const candidates = [
    ...leaderboardRecords.map((record) => ({
      holder: record.holder,
      runs: Number.parseInt(record.value, 10),
      season: record.season ?? "",
      notes: record.notes ?? "",
      source: record.source,
      verified: record.verified,
    })),
    ...Object.values(seasonStats)
      .filter((stat) => stat.runs > 0)
      .map((stat) => ({
        holder: stat.name,
        runs: stat.runs,
        season: String(currentSeason),
        notes: teams[stat.teamId]?.shortName ?? stat.teamId,
        source: "Career simulation",
        verified: true,
      })),
  ].filter((candidate) => Number.isFinite(candidate.runs));

  const bestByPlayerSeason = new Map<string, (typeof candidates)[number]>();
  candidates.forEach((candidate) => {
    const key = `${candidate.holder.toLocaleLowerCase("en-GB")}:${candidate.season}`;
    const existing = bestByPlayerSeason.get(key);
    if (!existing || candidate.runs > existing.runs) bestByPlayerSeason.set(key, candidate);
  });
  const leaders = Array.from(bestByPlayerSeason.values())
    .sort((left, right) => right.runs - left.runs || left.holder.localeCompare(right.holder))
    .slice(0, leaderboardRecords.length);

  const slots = [...leaderboardRecords].sort((left, right) => (
    Number.parseInt(left.id.split("-").pop() ?? "0", 10)
    - Number.parseInt(right.id.split("-").pop() ?? "0", 10)
  ));
  const replacements = new Map<string, MinorRecord>();
  let changed = false;
  slots.forEach((slot, index) => {
    const leader = leaders[index];
    if (!leader) return;
    const baseReplacement: MinorRecord = {
      ...slot,
      value: `${leader.runs} runs`,
      holder: leader.holder,
      season: leader.season,
      notes: leader.notes,
      source: leader.source,
      verified: leader.verified,
    };
    const achievementChanged = baseReplacement.value !== slot.value || baseReplacement.holder !== slot.holder;
    const replacement = index === 0 && achievementChanged
      ? applyRecordAchievement(currentRecords, slot, baseReplacement, String(currentSeason)).record
      : index === 0
        ? baseReplacement
        : clearPlacementEvent(baseReplacement);
    replacements.set(slot.id, replacement);
    if (
      replacement.value !== slot.value
      || replacement.holder !== slot.holder
      || replacement.season !== slot.season
      || replacement.notes !== slot.notes
      || replacement.lastBrokenOn !== slot.lastBrokenOn
      || replacement.lastExtendedOn !== slot.lastExtendedOn
    ) changed = true;
  });

  return changed
    ? currentRecords.map((record) => replacements.get(record.id) ?? record)
    : currentRecords;
}

export function updateAllTimeBowlingSeasonRecords(
  currentRecords: MinorRecord[],
  seasonStats: Record<string, BattingSeasonStat>,
  teams: Record<string, { shortName?: string }>,
  currentSeason: number,
): MinorRecord[] {
  const leaderboardRecords = currentRecords.filter((record) => record.id.startsWith("all-time-season-wickets-"));
  if (leaderboardRecords.length === 0) return currentRecords;

  const candidates = [
    ...leaderboardRecords.map((record) => ({
      holder: record.holder,
      wickets: Number.parseInt(record.value, 10),
      season: record.season ?? "",
      notes: record.notes ?? "",
      source: record.source,
      verified: record.verified,
    })),
    ...Object.values(seasonStats)
      .filter((stat) => (stat.wickets ?? 0) > 0)
      .map((stat) => ({
        holder: stat.name,
        wickets: stat.wickets ?? 0,
        season: String(currentSeason),
        notes: teams[stat.teamId]?.shortName ?? stat.teamId,
        source: "Career simulation",
        verified: true,
      })),
  ].filter((candidate) => Number.isFinite(candidate.wickets));

  const bestByPlayerSeason = new Map<string, (typeof candidates)[number]>();
  candidates.forEach((candidate) => {
    const key = `${candidate.holder.toLocaleLowerCase("en-GB")}:${candidate.season}`;
    const existing = bestByPlayerSeason.get(key);
    if (!existing || candidate.wickets > existing.wickets) bestByPlayerSeason.set(key, candidate);
  });
  const leaders = Array.from(bestByPlayerSeason.values())
    .sort((left, right) => right.wickets - left.wickets || left.holder.localeCompare(right.holder))
    .slice(0, leaderboardRecords.length);

  const slots = [...leaderboardRecords].sort((left, right) => (
    Number.parseInt(left.id.split("-").pop() ?? "0", 10)
    - Number.parseInt(right.id.split("-").pop() ?? "0", 10)
  ));
  const replacements = new Map<string, MinorRecord>();
  let changed = false;
  slots.forEach((slot, index) => {
    const leader = leaders[index];
    if (!leader) return;
    const baseReplacement: MinorRecord = {
      ...slot,
      value: `${leader.wickets} wickets`,
      holder: leader.holder,
      season: leader.season,
      notes: leader.notes,
      source: leader.source,
      verified: leader.verified,
    };
    const achievementChanged = baseReplacement.value !== slot.value || baseReplacement.holder !== slot.holder;
    const replacement = index === 0 && achievementChanged
      ? applyRecordAchievement(currentRecords, slot, baseReplacement, String(currentSeason)).record
      : index === 0
        ? baseReplacement
        : clearPlacementEvent(baseReplacement);
    replacements.set(slot.id, replacement);
    if (
      replacement.value !== slot.value
      || replacement.holder !== slot.holder
      || replacement.season !== slot.season
      || replacement.notes !== slot.notes
      || replacement.lastBrokenOn !== slot.lastBrokenOn
      || replacement.lastExtendedOn !== slot.lastExtendedOn
    ) changed = true;
  });

  return changed
    ? currentRecords.map((record) => replacements.get(record.id) ?? record)
    : currentRecords;
}

/** Rebuild innings-based run milestones from an active season's scorecards.
 * This also migrates saves in which a player crossed a threshold before live
 * milestone tracking was introduced. */
export function reconcileFastestSeasonRunInningsRecords(
  currentRecords: MinorRecord[],
  fixtures: Match[],
  teams: Record<string, { shortName?: string }>,
  currentSeason: number,
): MinorRecord[] {
  const thresholds = currentRecords
    .filter((record) => /^fastest-\d+-innings$/.test(record.id))
    .map((record) => Number.parseInt(record.id.split("-")[1], 10));
  if (thresholds.length === 0) return currentRecords;

  const progress = new Map<string, { runs: number; innings: number }>();
  const candidates = new Map<number, { innings: number; holder: string; teamId: string; date?: string }>();
  [...fixtures]
    .filter((fixture) => fixture.played && fixture.scorecard)
    .sort(compareMatches)
    .forEach((fixture) => {
      ([
        { batting: fixture.scorecard!.inningsA.batting, teamId: fixture.teamA },
        { batting: fixture.scorecard!.inningsB.batting, teamId: fixture.teamB },
      ] as const).forEach(({ batting, teamId }) => {
        batting.forEach((batter) => {
          const participated = !batter.didNotBat && batter.dismissal !== "did not bat"
            && ((batter.balls ?? 0) > 0 || (batter.runs ?? 0) > 0 || Boolean(batter.dismissal));
          if (!participated) return;
          const prior = progress.get(batter.id) ?? { runs: 0, innings: 0 };
          const next = { runs: prior.runs + (batter.runs ?? 0), innings: prior.innings + 1 };
          thresholds.forEach((threshold) => {
            if (prior.runs >= threshold || next.runs < threshold) return;
            const existing = candidates.get(threshold);
            if (!existing || next.innings < existing.innings) {
              candidates.set(threshold, {
                innings: next.innings,
                holder: batter.name,
                teamId,
                date: fixture.date,
              });
            }
          });
          progress.set(batter.id, next);
        });
      });
    });

  let changed = false;
  let nextSequence = currentRecords.reduce((latest, record) => Math.max(latest, record.breakSequence ?? 0), 0);
  const reconciled = currentRecords.map((record) => {
    const match = record.id.match(/^fastest-(\d+)-innings$/);
    if (!match) return record;
    const candidate = candidates.get(Number.parseInt(match[1], 10));
    const existingInnings = Number.parseInt(record.value, 10);
    if (!candidate || candidate.innings >= existingInnings) return record;
    changed = true;
    const updates = {
      ...record,
      value: `${candidate.innings} innings`,
      holder: candidate.holder,
      season: String(currentSeason),
      notes: teams[candidate.teamId]?.shortName ?? candidate.teamId,
      source: "Career simulation",
      verified: true,
    };
    if (sameRecordHolder(record.holder, candidate.holder) && (!record.season || record.season === updates.season)) {
      return { ...updates, lastExtendedOn: candidate.date ?? String(currentSeason) };
    }
    nextSequence += 1;
    return {
      ...updates,
      lastBrokenOn: candidate.date ?? String(currentSeason),
      breakSequence: nextSequence,
      lastExtendedOn: undefined,
      previousHolder: record.holder,
      previousValue: record.value,
      breakHistory: [
        ...(record.breakHistory ?? (record.lastBrokenOn ? [{
          on: record.lastBrokenOn,
          sequence: record.breakSequence ?? 0,
          holder: record.holder,
          value: record.value,
          previousHolder: record.previousHolder ?? "Previous holder",
          previousValue: record.previousValue ?? "—",
        }] : [])),
        { on: candidate.date ?? String(currentSeason), sequence: nextSequence, holder: candidate.holder, value: updates.value, previousHolder: record.holder, previousValue: record.value },
      ],
    };
  });
  return changed ? reconciled : currentRecords;
}

export function trackMinorRecordsOnMatchComplete(
  match: Match,
  currentRecords: MinorRecord[],
  teams: Record<string, any>,
  currentSeason: number,
  seasonStats?: Record<string, BattingSeasonStat>,
  context: MinorRecordEvaluationContext = {},
): { updatedRecords: MinorRecord[]; brokenRecordNotices: string[] } {
  const updatedRecords = [...currentRecords];
  const brokenRecordNotices: string[] = [];
  const suppressRecordEmail = (id: string) => /^fastest-\d+-(balls|innings)$/.test(id);

  const teamA = teams[match.teamA];
  const teamB = teams[match.teamB];
  if (!teamA || !teamB || !match.scorecard) {
    return { updatedRecords, brokenRecordNotices };
  }

  const seasonStr = currentSeason.toString();
  const brokenOn = match.date ?? seasonStr;

  const recordMatch = (id: string, holder: string) => {
    if (context.canEvaluate && !context.canEvaluate(id)) return;
    const index = updatedRecords.findIndex((record) => record.id === id);
    if (index < 0) return;
    const record = updatedRecords[index];
    if (record.breakHistory?.some((event) => event.on === brokenOn && event.holder === holder)) return;
    updatedRecords[index] = {
      ...record,
      breakHistory: [...(record.breakHistory ?? []), {
        on: brokenOn, sequence: nextBreakSequence(updatedRecords), holder, value: record.value,
        previousHolder: record.holder, previousValue: record.value, matched: true,
      }],
    };
  };

  const updateRecord = (id: string, newValue: string, holder: string, notes: string) => {
    if (context.canEvaluate && !context.canEvaluate(id)) return;
    if (requiresFullLengthMinorRecord(id) && !isUninterruptedTwentyOverMatch(match)) return;
    const idx = updatedRecords.findIndex(r => r.id === id);
    if (idx !== -1) {
      const oldRecord = updatedRecords[idx];
      const isTeamScore = id.startsWith("highest-score-") || id.startsWith("lowest-score-")
        || id === "highest-team-score-final" || id === "lowest-team-score-final"
        || id === "powerplay-highest-team" || id === "powerplay-lowest-team"
        || id === "death-overs-highest-team";
      const recordValue = (value: string) => {
        if (id.startsWith("fastest-team-")) {
          const match = value.match(/(\d+)(?:\.(\d+))?/);
          if (match) {
            const overs = parseInt(match[1], 10);
            const balls = match[2] ? parseInt(match[2], 10) : 0;
            return overs * 6 + balls;
          }
        }
        return isTeamScore
          ? parseFloat(value.split("/")[0].replace(/[^\d.]/g, ""))
          : parseFloat(value.replace(/[^\d.]/g, ""));
      };
      const oldVal = recordValue(oldRecord.value);
      const newVal = recordValue(newValue);
      
      const isBowlingFigures = id === "death-overs-best-bowling" || id === "best-bowling-final" || id === "most-wickets-uncapped-debut";
      let shouldUpdate = false;
      if (isBowlingFigures) {
        const [oldW, oldR] = oldRecord.value.split("/").map((v) => parseInt(v, 10) || 0);
        const [newW, newR] = newValue.split("/").map((v) => parseInt(v, 10) || 0);
        shouldUpdate = newW > oldW || (newW === oldW && newR < oldR);
      } else {
        const isLowestScore = id.startsWith("lowest-score-") || id === "lowest-team-score-final" || id === "powerplay-lowest-team";
        const isLowestDefended = id.startsWith("lowest-defended-");
        const isFastest = id.startsWith("fastest-");
        shouldUpdate = (isLowestScore || isLowestDefended || isFastest)
          ? newVal < oldVal 
          : newVal > oldVal;
      }

      if (shouldUpdate) {
        const change = applyRecordAchievement(updatedRecords, oldRecord, {
          value: newValue,
          holder,
          season: seasonStr,
          notes,
          source: "Career simulation",
          verified: true,
        }, brokenOn);
        updatedRecords[idx] = change.record;
        if (!suppressRecordEmail(id)) {
          brokenRecordNotices.push(
            `Record ${change.kind === "broken" ? "Broken" : "Extended"}! "${oldRecord.title}" has been updated: ${holder} achieved ${newValue} (${notes}, ${seasonStr})`
          );
        }
      }
    }
  };

  // 1. Team scores: Highest & Lowest
  if (match.scoreA) {
    const scoreAStr = `${match.scoreA.runs}/${match.scoreA.wickets}`;
    updateRecord(`highest-score-${match.teamA.toLowerCase()}`, scoreAStr, teamA.shortName, `vs ${teamB.shortName}`);
    if (match.scoreA.wickets === 10 || match.scoreA.overs >= 20) {
      updateRecord(`lowest-score-${match.teamA.toLowerCase()}`, scoreAStr, teamA.shortName, `vs ${teamB.shortName}`);
    }
  }

  if (match.scoreB) {
    const scoreBStr = `${match.scoreB.runs}/${match.scoreB.wickets}`;
    updateRecord(`highest-score-${match.teamB.toLowerCase()}`, scoreBStr, teamB.shortName, `vs ${teamA.shortName}`);
    if (match.scoreB.wickets === 10 || match.scoreB.overs >= 20) {
      updateRecord(`lowest-score-${match.teamB.toLowerCase()}`, scoreBStr, teamB.shortName, `vs ${teamA.shortName}`);
    }
  }

  // Match-level team records derived from the completed scorecard.
  if (match.scoreA && match.scoreB) {
    const battingFirstTeamId = match.simulation?.battingFirstTeamId ?? match.teamA;
    const battingSecondTeamId = battingFirstTeamId === match.teamA ? match.teamB : match.teamA;
    const battingFirstScore = battingFirstTeamId === match.teamA ? match.scoreA : match.scoreB;
    const battingSecondScore = battingSecondTeamId === match.teamA ? match.scoreA : match.scoreB;
    const battingFirstTeam = teams[battingFirstTeamId];
    const battingSecondTeam = teams[battingSecondTeamId];
    const winnerId = match.simulation?.superOver?.played ? undefined : match.winner ?? match.simulation?.winnerId;
    const matchLabel = `${teamA.shortName} vs ${teamB.shortName}`;
    const aggregateRuns = match.scoreA.runs + match.scoreB.runs;
    const allBatting = [
      ...match.scorecard.inningsA.batting,
      ...match.scorecard.inningsB.batting,
    ];
    const totalSixes = allBatting.reduce((sum, player) => sum + (player.sixes ?? 0), 0);
    const totalBoundaries = allBatting.reduce(
      (sum, player) => sum + (player.fours ?? 0) + (player.sixes ?? 0),
      0,
    );

    updateRecord("most-runs-in-match", `${aggregateRuns} runs`, matchLabel, `${match.scoreA.runs}/${match.scoreA.wickets} & ${match.scoreB.runs}/${match.scoreB.wickets}`);
    updateRecord("most-sixes-in-match", `${totalSixes} sixes`, matchLabel, seasonStr);
    updateRecord("most-boundaries-in-match", `${totalBoundaries} boundaries`, matchLabel, seasonStr);

    // A runs-margin victory and a defended total both require the side batting
    // first to have won; chase victories are tracked for the second innings.
    if (!match.battingOrderUnknown && winnerId === battingFirstTeamId && battingFirstTeam && battingSecondTeam) {
      const winningMargin = battingFirstScore.runs - battingSecondScore.runs;
      if (winningMargin > 0) {
        updateRecord("largest-victory-runs", `${winningMargin} runs`, battingFirstTeam.shortName, `vs ${battingSecondTeam.shortName}`);
        if (winningMargin === 1 && isUninterruptedTwentyOverMatch(match)) {
          recordMatch("narrowest-victory-runs", `${battingFirstTeam.shortName} vs ${battingSecondTeam.shortName}`);
        }
      }
      if (battingFirstScore.wickets === 10 || battingFirstScore.overs >= 20) {
        const defendedScore = `${battingFirstScore.runs}/${battingFirstScore.wickets}`;
        updateRecord("lowest-score-defended", defendedScore, battingFirstTeam.shortName, `vs ${battingSecondTeam.shortName}`);
        updateRecord(`lowest-defended-totals-${battingFirstTeamId.toLowerCase()}`, defendedScore, battingFirstTeam.shortName, `vs ${battingSecondTeam.shortName}`);
      }
    } else if (!match.battingOrderUnknown && winnerId === battingSecondTeamId && battingFirstTeam && battingSecondTeam) {
      const chaseScore = `${battingSecondScore.runs}/${battingSecondScore.wickets}`;
      updateRecord(`highest-runs-chased-${battingSecondTeamId.toLowerCase()}`, chaseScore, battingSecondTeam.shortName, `vs ${battingFirstTeam.shortName}`);
      const overs = battingSecondScore.overs;
      const ballsFaced = Math.floor(overs) * 6 + Math.round((overs % 1) * 10);
      const ballsRemaining = Math.max(0, 120 - ballsFaced);
      if (ballsRemaining > 0) {
        updateRecord("largest-victory-balls", `${ballsRemaining} balls`, battingSecondTeam.shortName, `vs ${battingFirstTeam.shortName}`);
      }
    }

    const extrasConceded = [
      { team: teamB, value: match.scorecard.inningsA.extras, opponent: teamA },
      { team: teamA, value: match.scorecard.inningsB.extras, opponent: teamB },
    ];
    extrasConceded.forEach(({ team, value, opponent }) => {
      updateRecord("most-extras-in-innings", `${value} extras`, team.shortName, `vs ${opponent.shortName}`);
    });
  }

  // 2. Individual batting scores by position
  const checkBattingInnings = (battingPlayers: ScorecardPlayer[], ownTeamShort: string, oppTeamShort: string) => {
    battingPlayers.forEach((p, idx) => {
      if (!p.didNotBat && p.runs !== undefined && p.runs > 0) {
        const pos = p.battingPosition ?? idx + 1;
        if (pos >= 1 && pos <= 11) {
          const runsStr = p.runs.toString() + (p.dismissal === "not out" || !p.dismissal ? "*" : "");
          updateRecord(`highest-score-pos-${pos}`, runsStr, p.name, `${ownTeamShort} vs ${oppTeamShort}`);
        }
      }
    });
  };

  checkBattingInnings(match.scorecard.inningsA.batting, teamA.shortName, teamB.shortName);
  checkBattingInnings(match.scorecard.inningsB.batting, teamB.shortName, teamA.shortName);

  const players = context.players ?? {};
  const matchWinnerId = match.simulation?.superOver?.played ? undefined : match.winner ?? match.simulation?.winnerId;
  const matchLabel = `${teamA.shortName} vs ${teamB.shortName}`;
  const inningsWithTeams = [
    { scorecard: match.scorecard.inningsA, battingTeamId: match.teamA, bowlingTeamId: match.teamB },
    { scorecard: match.scorecard.inningsB, battingTeamId: match.teamB, bowlingTeamId: match.teamA },
  ];
  const simulatedInnings = match.simulation?.innings ?? [];

  const updateAgeRecord = (id: string, player: Player, lowerIsBetter: boolean, notes: string) => {
    if (context.canEvaluate && !context.canEvaluate(id)) return;
    const index = updatedRecords.findIndex((record) => record.id === id);
    if (index < 0) return;
    const [oldAge, oldDays] = (updatedRecords[index].value.match(/\d+/g) ?? []).map(Number);
    let newAge = player.age;
    let newDays: number | undefined;
    const birth = player.dateOfBirth;
    if (birth && /^\d{4}-\d{2}-\d{2}$/.test(birth) && match.date && /^\d{4}-\d{2}-\d{2}$/.test(match.date)) {
      const year = Number(match.date.slice(0, 4));
      const birthday = birth.slice(4);
      newAge = year - Number(birth.slice(0, 4)) - Number(match.date.slice(4) < birthday);
      const latestBirthday = `${Number(birth.slice(0, 4)) + newAge}${birthday}`;
      newDays = Math.floor((Date.parse(match.date) - Date.parse(latestBirthday)) / 86400000);
    }
    if (!Number.isFinite(newAge) || newAge <= 0 || !Number.isFinite(oldAge)) return;
    const difference = newAge - oldAge || (newDays !== undefined && oldDays !== undefined ? newDays - oldDays : 0);
    if (lowerIsBetter ? difference < 0 : difference > 0) {
      const oldRecord = updatedRecords[index];
      const value = newDays === undefined ? `${newAge} years` : `${newAge} years, ${newDays} days`;
      const change = applyRecordAchievement(updatedRecords, oldRecord, { value, holder: player.name, season: seasonStr, notes, source: "Career simulation", verified: true }, brokenOn);
      updatedRecords[index] = change.record;
      brokenRecordNotices.push(`Record ${change.kind === "broken" ? "Broken" : "Extended"}! "${oldRecord.title}" has been updated: ${player.name} achieved ${value} (${notes}, ${seasonStr})`);
    }
  };

  inningsWithTeams.forEach(({ scorecard, battingTeamId, bowlingTeamId }, inningsIndex) => {
    const battingTeam = teams[battingTeamId];
    const bowlingTeam = teams[bowlingTeamId];
    const detail = simulatedInnings.find((innings) => innings.battingTeamId === battingTeamId)
      ?? simulatedInnings[inningsIndex];
    const deliveries = detail?.oversDetail?.flatMap((over) => over.deliveries) ?? [];
    const previousBowlingInSeason = new Set(context.fixtures?.filter((fixture) => fixture.played && fixture.id !== match.id
      && (fixture.date ?? "") <= brokenOn).flatMap((fixture) => [
      ...(fixture.scorecard?.inningsA.bowling ?? []), ...(fixture.scorecard?.inningsB.bowling ?? []),
    ].map(({ id }) => id)));
    const activeBowlers = new Set<string>();
    for (const delivery of deliveries) {
      const id = delivery.bowlerId;
      if (!id || activeBowlers.has(id)) continue;
      activeBowlers.add(id);
      const bowler = players[id];
      if (delivery.wicket?.bowlerCredited && bowler?.iplStats?.bowlingInnings === 0 && !previousBowlingInSeason.has(id)) {
        recordMatch("first-ball-wicket-debut", bowler.name);
      }
    }

    if (!match.battingOrderUnknown && matchWinnerId === battingTeamId
      && battingTeamId !== (match.simulation?.battingFirstTeamId ?? match.teamA)) {
      scorecard.batting.forEach((batter) => {
        const runs = batter.runs ?? 0;
        if (runs > 0) {
          const runsStr = `${runs}${batter.dismissal === "not out" || !batter.dismissal ? "*" : ""}`;
          updateRecord("highest-score-chase", runsStr, batter.name, `${battingTeam?.shortName ?? battingTeamId} vs ${bowlingTeam?.shortName ?? bowlingTeamId}`);
        }
      });
    }

    scorecard.batting.forEach((batter) => {
      const runs = batter.runs ?? 0;
      const balls = batter.balls ?? 0;
      const player = players[batter.id];
      const totalBoundaries = (batter.fours ?? 0) + (batter.sixes ?? 0);
      if (totalBoundaries > 0) {
        updateRecord("most-boundaries-innings", `${totalBoundaries} boundaries`, batter.name, matchLabel);
      }
      if (runs >= 50 && balls > 0) {
        const batterBalls = deliveries.filter((delivery) => delivery.strikerId === batter.id);
        let legalBalls = 0;
        let cumulative = 0;
        let fiftyBall: number | undefined;
        let hundredBall: number | undefined;
        batterBalls.forEach((delivery) => {
          if (delivery.isLegal) legalBalls += 1;
          cumulative += delivery.runsOffBat;
          if (fiftyBall === undefined && cumulative >= 50) fiftyBall = legalBalls;
          if (hundredBall === undefined && cumulative >= 100) hundredBall = legalBalls;
        });
        if (fiftyBall !== undefined) {
          updateRecord("fastest-fifty-ipl", `${fiftyBall} balls`, batter.name, matchLabel);
          if (match.stage === "final") updateRecord("fastest-fifty-final", `${fiftyBall} balls`, batter.name, matchLabel);
        }
        if (hundredBall !== undefined) updateRecord("fastest-century-ipl", `${hundredBall} balls`, batter.name, matchLabel);
        if (runs >= 50) updateRecord("highest-strike-rate-innings", (runs / balls * 100).toFixed(2), batter.name, `${runs}${batter.dismissal === "not out" ? "*" : ""} off ${balls}, ${matchLabel}`);
      }
      if (player) {
        if ((player.iplStats?.matches ?? 0) === 0) updateAgeRecord("youngest-player-ipl", player, true, `Played for ${battingTeam?.shortName ?? battingTeamId}`);
        updateAgeRecord("oldest-player-ipl", player, false, `Played for ${battingTeam?.shortName ?? battingTeamId}`);
        if (!player.isCapped) {
          updateRecord("highest-score-uncapped-match", `${runs}${batter.dismissal === "not out" ? "*" : ""}`, batter.name, matchLabel);
          if (match.stage) updateRecord("highest-score-uncapped-playoffs", `${runs}${batter.dismissal === "not out" ? "*" : ""}`, batter.name, matchLabel);
          if (runs >= 50) updateAgeRecord("youngest-uncapped-fifty", player, true, matchLabel);
        }
      }
      if (match.stage === "final") {
        updateRecord("highest-score-final", `${runs}${batter.dismissal === "not out" ? "*" : ""}`, batter.name, matchLabel);
        updateRecord("most-sixes-final", `${batter.sixes ?? 0} sixes`, batter.name, matchLabel);
      }
    });

    // Powerplay (overs 1–6) team total, individual runs & bowler wickets
    const ppDeliveries = deliveries.filter((delivery) => (delivery.overNumber ?? 99) <= 6);
    if (ppDeliveries.length > 0) {
      const ppRuns = ppDeliveries.reduce((sum, d) => sum + (d.totalRuns ?? d.runsOffBat), 0);
      const ppWickets = ppDeliveries.filter((d) => Boolean(d.wicket)).length;
      updateRecord("powerplay-highest-team", `${ppRuns}/${ppWickets}`, battingTeam?.shortName ?? battingTeamId, matchLabel);
      if (ppDeliveries.filter(delivery => delivery.isLegal).length >= 36 || ppWickets === 10) {
        updateRecord("powerplay-lowest-team", `${ppRuns}/${ppWickets}`, battingTeam?.shortName ?? battingTeamId, matchLabel);
      }

      const ppRunsByBatter = new Map<string, { name: string; runs: number }>();
      ppDeliveries.forEach((d) => {
        const current = ppRunsByBatter.get(d.strikerId) ?? { name: d.strikerName ?? players[d.strikerId]?.name ?? "Unknown", runs: 0 };
        current.runs += d.runsOffBat;
        ppRunsByBatter.set(d.strikerId, current);
      });
      ppRunsByBatter.forEach(({ name, runs }) => {
        if (runs > 0) updateRecord("powerplay-highest-individual", `${runs} runs`, name, matchLabel);
      });

      const ppWicketsByBowler = new Map<string, { name: string; wickets: number }>();
      ppDeliveries.forEach((d) => {
        if (!d.bowlerId || !d.wicket?.bowlerCredited) return;
        const current = ppWicketsByBowler.get(d.bowlerId) ?? { name: d.bowlerName ?? players[d.bowlerId]?.name ?? "Unknown", wickets: 0 };
        current.wickets += 1;
        ppWicketsByBowler.set(d.bowlerId, current);
      });
      ppWicketsByBowler.forEach(({ name, wickets }) => {
        if (wickets > 0) updateRecord("powerplay-most-wickets", `${wickets} wickets`, name, matchLabel);
      });
    }

    // Death overs (overs 16–20) team score and best bowling figures
    const deathDeliveries = deliveries.filter((delivery) => (delivery.overNumber ?? 0) >= 16 && (delivery.overNumber ?? 0) <= 20);
    if (deathDeliveries.length > 0) {
      const deathRuns = deathDeliveries.reduce((sum, d) => sum + (d.totalRuns ?? d.runsOffBat), 0);
      const deathWickets = deathDeliveries.filter((d) => Boolean(d.wicket)).length;
      updateRecord("death-overs-highest-team", `${deathRuns}/${deathWickets}`, battingTeam?.shortName ?? battingTeamId, matchLabel);

      const deathBowlers = new Map<string, { name: string; wickets: number; runs: number }>();
      deathDeliveries.forEach((d) => {
        if (!d.bowlerId) return;
        const current = deathBowlers.get(d.bowlerId) ?? { name: d.bowlerName ?? players[d.bowlerId]?.name ?? "Unknown", wickets: 0, runs: 0 };
        if (d.wicket?.bowlerCredited) current.wickets += 1;
        current.runs += d.extras ? d.runsOffBat + d.extras.wides + d.extras.noBalls : (d.totalRuns ?? d.runsOffBat);
        deathBowlers.set(d.bowlerId, current);
      });
      deathBowlers.forEach(({ name, wickets, runs }) => {
        if (wickets > 0) updateRecord("death-overs-best-bowling", `${wickets}/${runs}`, name, matchLabel);
      });
    }

    // Team milestones: fastest to 50, 100, 200 runs by overs
    let teamRunsCum = 0;
    let teamLegalBalls = 0;
    let teamFiftyBall: number | undefined;
    let teamHundredBall: number | undefined;
    let teamTwoHundredBall: number | undefined;
    deliveries.forEach((delivery) => {
      if (delivery.isLegal) teamLegalBalls += 1;
      teamRunsCum += (delivery.totalRuns ?? delivery.runsOffBat);
      if (teamFiftyBall === undefined && teamRunsCum >= 50) teamFiftyBall = teamLegalBalls;
      if (teamHundredBall === undefined && teamRunsCum >= 100) teamHundredBall = teamLegalBalls;
      if (teamTwoHundredBall === undefined && teamRunsCum >= 200) teamTwoHundredBall = teamLegalBalls;
    });
    const toOversStr = (balls: number) => `${Math.floor(balls / 6)}.${balls % 6} overs`;
    if (teamFiftyBall !== undefined) updateRecord("fastest-team-fifty", toOversStr(teamFiftyBall), battingTeam?.shortName ?? battingTeamId, matchLabel);
    if (teamHundredBall !== undefined) updateRecord("fastest-team-hundred", toOversStr(teamHundredBall), battingTeam?.shortName ?? battingTeamId, matchLabel);
    if (teamTwoHundredBall !== undefined) updateRecord("fastest-team-two-hundred", toOversStr(teamTwoHundredBall), battingTeam?.shortName ?? battingTeamId, matchLabel);

    scorecard.bowling.forEach((bowler) => {
      const player = players[bowler.id];
      updateRecord("most-runs-conceded-spell", `${bowler.runsConceded ?? 0} runs`, bowler.name, `${bowler.overs ?? 0}-${bowler.runsConceded ?? 0}-${bowler.wickets ?? 0}, ${matchLabel}`);
      const dots = bowler.dotBalls ?? deliveries.filter((delivery) => delivery.bowlerId === bowler.id && delivery.isLegal && (delivery.totalRuns ?? delivery.runsOffBat) === 0).length;
      const sixes = deliveries.filter((delivery) => delivery.bowlerId === bowler.id && delivery.runsOffBat === 6).length;
      if (dots > 0) updateRecord("most-dot-balls-innings", `${dots} dot balls`, bowler.name, matchLabel);
      if (sixes > 0) updateRecord("most-overs-conceded-sixes", `${sixes} sixes`, bowler.name, matchLabel);
      if (match.stage === "final") {
        const id = "best-bowling-final";
        const index = updatedRecords.findIndex((record) => record.id === id);
        if (index >= 0) {
          const [oldWickets, oldRuns] = updatedRecords[index].value.split("/").map((value) => Number.parseInt(value, 10));
          const wickets = bowler.wickets ?? 0;
          const runs = bowler.runsConceded ?? 0;
          if (wickets > oldWickets || (wickets === oldWickets && runs < oldRuns)) {
            const oldRecord = updatedRecords[index];
            const change = applyRecordAchievement(updatedRecords, oldRecord, { value: `${wickets}/${runs}`, holder: bowler.name, season: seasonStr, notes: matchLabel, source: "Career simulation", verified: true }, brokenOn);
            updatedRecords[index] = change.record;
            brokenRecordNotices.push(`Record ${change.kind === "broken" ? "Broken" : "Extended"}! "${oldRecord.title}" has been updated: ${bowler.name} achieved ${wickets}/${runs} (${matchLabel}, ${seasonStr})`);
          }
        }
      }
      if (player && !player.isCapped && (player.iplStats?.matches ?? 0) === 0) {
        const id = "most-wickets-uncapped-debut";
        const index = updatedRecords.findIndex((record) => record.id === id);
        if (index >= 0) {
          const [oldWickets, oldRuns] = updatedRecords[index].value.split("/").map((value) => Number.parseInt(value, 10));
          const wickets = bowler.wickets ?? 0;
          const runs = bowler.runsConceded ?? 0;
          if (wickets > oldWickets || (wickets === oldWickets && runs < oldRuns)) {
            const oldRecord = updatedRecords[index];
            const change = applyRecordAchievement(updatedRecords, oldRecord, { value: `${wickets}/${runs}`, holder: bowler.name, season: seasonStr, notes: matchLabel, source: "Career simulation", verified: true }, brokenOn);
            updatedRecords[index] = change.record;
            brokenRecordNotices.push(`Record ${change.kind === "broken" ? "Broken" : "Extended"}! "${oldRecord.title}" has been updated: ${bowler.name} achieved ${wickets}/${runs} (${matchLabel}, ${seasonStr})`);
          }
        }
      }
    });

    const perFielder = new Map<string, { name: string; catches: number; dismissals: number }>();
    deliveries.forEach((delivery) => {
      const wicket = delivery.wicket;
      if (!wicket?.fielderId) return;
      const current = perFielder.get(wicket.fielderId) ?? { name: wicket.fielderName ?? players[wicket.fielderId]?.name ?? "Unknown", catches: 0, dismissals: 0 };
      if (wicket.kind === "caught") current.catches += 1;
      if (wicket.kind === "caught" || wicket.kind === "stumped") current.dismissals += 1;
      perFielder.set(wicket.fielderId, current);
    });
    perFielder.forEach((value, playerId) => {
      if (value.catches > 0 && !players[playerId]?.isWicketkeeper) updateRecord("most-catches-innings", `${value.catches} catches`, value.name, matchLabel);
      if (players[playerId]?.isWicketkeeper && value.dismissals > 0) updateRecord("most-dismissals-keeper-innings", `${value.dismissals} dismissals`, value.name, matchLabel);
    });

    detail?.oversDetail?.forEach((over) => {
      const overRuns = over.runs ?? over.deliveries.reduce((sum, delivery) => sum + (delivery.totalRuns ?? delivery.runsOffBat), 0);
      const bowlerId = over.bowlerId ?? over.deliveries[0]?.bowlerId;
      const bowler = bowlerId ? players[bowlerId] : undefined;
      const bowlerName = over.bowlerName ?? over.deliveries[0]?.bowlerName ?? bowler?.name ?? "Unknown";
      const scoringBatters = Array.from(new Set(over.deliveries.filter((delivery) => delivery.runsOffBat > 0).map((delivery) => delivery.strikerName).filter(Boolean))).join(" & ");
      const overWickets = over.deliveries.filter((d) => d.wicket?.bowlerCredited).length;
      const bowlerRuns = over.deliveries.reduce((total, d) => total
        + (d.extras ? d.runsOffBat + d.extras.wides + d.extras.noBalls : d.totalRuns ?? d.runsOffBat), 0);
      if (overWickets > 0) {
        updateRecord("most-wickets-in-over", `${overWickets} wickets`, bowlerName, matchLabel);
      }
      updateRecord("most-runs-in-over", `${overRuns} runs`, scoringBatters || matchLabel, `${bowlerName} bowling, ${matchLabel}`);
      updateRecord("most-runs-conceded-in-over-bowler", `${bowlerRuns} runs`, bowlerName, matchLabel);
      const family = bowler && getBowlingFamily(bowler);
      if (family === "spin") updateRecord("most-expensive-over-spinner", `${bowlerRuns} runs`, bowlerName, matchLabel);
      if (family === "pace") updateRecord("most-expensive-over-pacer", `${bowlerRuns} runs`, bowlerName, matchLabel);
    });

    if (match.stage === "final") {
      (detail?.partnerships ?? []).forEach((partnership) => updateRecord("highest-partnership-final", `${partnership.runs} runs`, partnership.batterNames?.join(" & ") ?? "Partnership", matchLabel));
    }
  });

  if (match.stage === "final" && match.scoreA && match.scoreB) {
    [[match.teamA, match.scoreA, teamA, teamB], [match.teamB, match.scoreB, teamB, teamA]].forEach(([teamId, score, own, opponent]) => {
      const typedScore = score as MatchScore;
      const ownTeam = own as { shortName: string };
      const opponentTeam = opponent as { shortName: string };
      const value = `${typedScore.runs}/${typedScore.wickets}`;
      updateRecord("highest-team-score-final", value, ownTeam.shortName, `vs ${opponentTeam.shortName}`);
      if (typedScore.wickets === 10 || typedScore.overs >= 20) updateRecord("lowest-team-score-final", value, ownTeam.shortName, `vs ${opponentTeam.shortName}`);
    });
    const winningLineup = match.winner ? match.simulation?.lineups?.[match.winner] : undefined;
    const captain = winningLineup?.captainId ? players[winningLineup.captainId] : undefined;
    if (captain) {
      updateAgeRecord("youngest-captain-title", captain, true, teams[match.winner!]?.shortName ?? match.winner!);
      updateAgeRecord("oldest-captain-title", captain, false, teams[match.winner!]?.shortName ?? match.winner!);
    }
  }

  // Capture cumulative season milestones in the match where they are crossed.
  if (seasonStats) {
    const ballMilestones = updatedRecords
      .filter((record) => /^fastest-\d+-balls$/.test(record.id))
      .map((record) => Number.parseInt(record.id.split("-")[1], 10));
    const inningsMilestones = updatedRecords
      .filter((record) => /^fastest-\d+-innings$/.test(record.id))
      .map((record) => Number.parseInt(record.id.split("-")[1], 10));
    const inningsSources = [
      { scorecard: match.scorecard.inningsA, teamId: match.teamA },
      { scorecard: match.scorecard.inningsB, teamId: match.teamB },
    ];
    const simulation = match.simulation as MatchSimulationRecord | undefined;

    inningsSources.forEach(({ scorecard, teamId }) => {
      const simulatedInnings = simulation?.innings?.find((innings) => innings.battingTeamId === teamId);
      scorecard.batting.forEach((batter: ScorecardPlayer) => {
        const inningsRuns = batter.runs ?? 0;
        if (inningsRuns <= 0) return;
        const finalStat = seasonStats[batter.id];
        if (!finalStat) return;
        const priorRuns = Math.max(0, finalStat.runs - inningsRuns);
        const priorBalls = Math.max(0, (finalStat.balls ?? 0) - (batter.balls ?? 0));
        const finalInnings = Math.max(1, finalStat.battingInnings ?? finalStat.matches ?? 1);
        const teamShort = teams[teamId]?.shortName ?? teamId;
        const batterDeliveries = (simulatedInnings?.oversDetail ?? [])
          .flatMap((over) => over.deliveries)
          .filter((delivery) => delivery.strikerId === batter.id);

        ballMilestones.forEach((threshold) => {
          if (priorRuns >= threshold || finalStat.runs < threshold) return;
          const runsNeeded = threshold - priorRuns;
          let inningsBall = 0;
          let inningsRunningRuns = 0;
          let crossingBall: number | null = null;
          batterDeliveries.some((delivery) => {
            if (delivery.isLegal) inningsBall += 1;
            inningsRunningRuns += delivery.runsOffBat;
            if (inningsRunningRuns < runsNeeded) return false;
            crossingBall = inningsBall;
            return true;
          });
          // A scorecard only gives the final innings total. Without deliveries
          // the exact milestone ball is unknowable, so do not invent a record.
          if (crossingBall === null) return;
          const ballsToMilestone = priorBalls + crossingBall;
          updateRecord(`fastest-${threshold}-balls`, `${ballsToMilestone} balls`, batter.name, `${teamShort} - reached ${threshold} runs`);
        });

        inningsMilestones.forEach((threshold) => {
          if (priorRuns >= threshold || finalStat.runs < threshold) return;
          updateRecord(`fastest-${threshold}-innings`, `${finalInnings} innings`, batter.name, `${teamShort} - reached ${threshold} runs`);
        });
      });
    });
  }

  // 3. Partnerships by wicket/position
  const simulation = match.simulation as MatchSimulationRecord | undefined;
  const partnerships = simulation?.innings?.flatMap((innings) => innings.partnerships)
    ?? simulation?.partnerships
    ?? [];
  if (partnerships.length > 0) {
    partnerships.forEach((p) => {
      if (p.wicket >= 1 && p.wicket <= 10) {
        const batterNames = p.batterNames?.filter(Boolean)
          ?? [p.batterA, p.batterB].filter(Boolean) as string[];
        if (batterNames.length < 2) return;
        const allBatters = [...match.scorecard!.inningsA.batting, ...match.scorecard!.inningsB.batting];
        const positions = (p.batterIds?.length ? p.batterIds.map((id) => allBatters.find((batter) => batter.id === id)?.battingPosition) : batterNames.map((name) => allBatters.find((batter) => batter.name === name)?.battingPosition))
          .filter((position): position is number => Boolean(position && position >= 1 && position <= 11));
        // Older compact saves may not retain batter IDs. Wicket + 1 is a safe
        // fallback for the lower partner and, crucially, makes #11 reachable
        // for a tenth-wicket stand instead of inventing an eleventh wicket.
        const recordPositions = new Set(positions.length > 0 ? positions : [Math.min(11, p.wicket + 1)]);
        recordPositions.forEach((pos) => updateRecord(
          `highest-partnership-pos-${pos}`,
          p.runs.toString(),
          `${batterNames[0]} & ${batterNames[1]}`,
          `${teamA.shortName} vs ${teamB.shortName} (${p.wicket}${p.wicket === 1 ? "st" : p.wicket === 2 ? "nd" : p.wicket === 3 ? "rd" : "th"} wicket)`,
        ));
      }
    });
  }

  return { updatedRecords, brokenRecordNotices };
}

export function replaySeasonDeliveryMinorRecords(
  records: MinorRecord[],
  fixtures: Match[],
  teams: Record<string, { shortName?: string }>,
  season: number,
  players: Record<string, Player>,
) {
  const stats: Record<string, BattingSeasonStat> = {};
  return [...fixtures].sort(compareMatches).reduce((updated, fixture) => {
    const card = fixture.scorecard;
    if (!card) return updated;
    for (const [teamId, innings] of [[fixture.teamA, card.inningsA], [fixture.teamB, card.inningsB]] as const) {
      for (const batter of innings.batting) {
        if (batter.didNotBat || batter.dismissal === "did not bat") continue;
        if (!(batter.runs || batter.balls || batter.dismissal)) continue;
        const stat = stats[batter.id] ??= { id: batter.id, name: batter.name, teamId, runs: 0 };
        stat.runs += batter.runs ?? 0;
        stat.balls = (stat.balls ?? 0) + (batter.balls ?? 0);
        stat.battingInnings = (stat.battingInnings ?? 0) + 1;
      }
    }
    return trackMinorRecordsOnMatchComplete(fixture, updated, teams, season, stats, { players, fixtures }).updatedRecords;
  }, records);
}

/**
 * Rebuild every cumulative minor-record candidate from persisted season data.
 * Calling this after each match makes loading an older save and live play follow
 * the same rules, and avoids fragile increment-only counters.
 */
/** Remove identifiable rain-derived records already stored by older versions,
 * then replay retained scorecards without generating duplicate inbox notices. */
export function reconcileRainAffectedMinorRecords(currentRecords: MinorRecord[], fixtures: Match[],
  teams: Record<string, { shortName?: string }>, currentSeason: number, players: Record<string, Player> = {}): MinorRecord[] {
  const affectedMatches = fixtures.filter(match => match.played && !isUninterruptedTwentyOverMatch(match));
  if (!affectedMatches.length) return currentRecords;
  const invalidEvent = (on: string | undefined, holder: string) => affectedMatches.some(match => {
    if (!on || on !== match.date) return false;
    const a = teams[match.teamA]?.shortName ?? match.teamA;
    const b = teams[match.teamB]?.shortName ?? match.teamB;
    const names = [a, b, match.teamA, match.teamB, `${a} vs ${b}`,
      ...(match.scorecard ? [match.scorecard.inningsA, match.scorecard.inningsB].flatMap(innings => [...innings.batting, ...innings.bowling].map(player => player.name)) : [])];
    return names.some(name => sameRecordHolder(name, holder));
  });
  const damaged = currentRecords.filter(record => requiresFullLengthMinorRecord(record.id)
    && record.source === "Career simulation" && (invalidEvent(record.lastExtendedOn ?? record.lastBrokenOn, record.holder)
      || record.breakHistory?.some(event => invalidEvent(event.on, event.holder))));
  if (!damaged.length) return currentRecords;
  let repaired = damaged.map(record => {
    const baseline = MINOR_RECORDS.find(candidate => candidate.id === record.id);
    if (!baseline) return record;
    const history = record.breakHistory ?? [];
    const valid = history.filter(event => !invalidEvent(event.on, event.holder));
    const candidates = [baseline, ...valid.map(event => ({ ...baseline, holder: event.holder, value: event.value,
      season: event.on.slice(0, 4), source: "Career simulation", verified: true,
      lastBrokenOn: event.on, breakSequence: event.sequence, breakHistory: valid.filter(item => item.sequence <= event.sequence) }))];
    if (!invalidEvent(record.lastExtendedOn ?? record.lastBrokenOn, record.holder)) {
      candidates.push({ ...record, breakHistory: valid });
    }
    // Preserve a pre-existing career benchmark preceding the first tracked break.
    const first = history[0];
    if (first && first.previousHolder !== "Previous holder") candidates.push({ ...baseline,
      holder: first.previousHolder, value: first.previousValue, source: "Career simulation" });
    const lower = record.id.startsWith("lowest-") || record.id === "powerplay-lowest-team";
    return candidates.filter(candidate => candidate && Number.isFinite(Number.parseFloat(candidate.value)))
      .sort((a, b) => (Number.parseFloat(a.value) - Number.parseFloat(b.value)) * (lower ? 1 : -1))[0] ?? baseline;
  });
  for (const match of fixtures.filter(match => match.played && match.scorecard && isUninterruptedTwentyOverMatch(match))
    .sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""))) {
    repaired = trackMinorRecordsOnMatchComplete(match, repaired, teams, Number(match.date?.slice(0, 4)) || currentSeason, undefined, { players }).updatedRecords;
  }
  const byId = new Map(repaired.map(record => [record.id, record]));
  return currentRecords.map(record => byId.get(record.id) ?? record);
}

export function reconcileCumulativeMinorRecords(
  currentRecords: MinorRecord[],
  fixtures: Match[],
  seasonStats: Record<string, BattingSeasonStat>,
  players: Record<string, Player>,
  teams: Record<string, { shortName?: string }>,
  currentSeason: number,
  auctionSales: Array<{ playerId: string; teamId: string; price: number }> = [],
  priorMatchAwards: Record<string, number> = {},
  priorHatTricks: Record<string, number> = {},
  priorStreakFixtures: Match[] = [],
): MinorRecord[] {
  let next = [...updateAgeSeasonMinorRecords(
    reconcileRainAffectedMinorRecords(currentRecords, fixtures, teams, currentSeason, players),
    seasonStats, teams, currentSeason, (id) => players[id]?.age,
  )];
  const season = String(currentSeason);
  const completed = fixtures.filter((fixture) => fixture.played && fixture.scorecard);
  const numeric = (value: string) => Number.parseFloat(value.replace(/[^\d.]/g, ""));
  const percentageRecordIndex = next.findIndex((record) => record.id === "highest-percentage-team-runs");
  if (percentageRecordIndex >= 0 && numeric(next[percentageRecordIndex].value) > 100) {
    const baseline = MINOR_RECORDS.find((record) => record.id === "highest-percentage-team-runs");
    if (baseline) next[percentageRecordIndex] = { ...baseline };
  }
  const replace = (id: string, value: number, display: string, holder: string, notes: string, lower = false) => {
    const index = next.findIndex((record) => record.id === id);
    if (index < 0) return;
    const oldValue = numeric(next[index].value);
    if (!Number.isFinite(value) || (lower ? value >= oldValue : value <= oldValue)) return;
    const old = next[index];
    next[index] = applyRecordAchievement(next, old, { value: display, holder, season, notes, source: "Career simulation", verified: true }, season).record;
  };
  const teamName = (teamId: string) => teams[teamId]?.shortName ?? teamId;
  const stats = Object.values(seasonStats);

  stats.forEach((stat) => {
    const player = players[stat.id];
    if (!player) return;
    const nationality = player.nationality === "Overseas" ? "overseas" : "indian";
    replace(`season-most-runs-${nationality}`, stat.runs, `${stat.runs} runs`, player.name, teamName(stat.teamId));
    replace(`season-most-wickets-${nationality}`, stat.wickets ?? 0, `${stat.wickets ?? 0} wickets`, player.name, teamName(stat.teamId));
    if (!player.isCapped) {
      replace("season-wickets-uncapped-record", stat.wickets ?? 0, `${stat.wickets ?? 0} wickets`, player.name, teamName(stat.teamId));
    }
    if (player.role === "Pace Bowler") replace("most-maiden-overs-season-pacers", stat.maidens ?? 0, `${stat.maidens ?? 0} maidens`, player.name, teamName(stat.teamId));
    if (player.role === "Spin Bowler") replace("most-maiden-overs-season-spinners", stat.maidens ?? 0, `${stat.maidens ?? 0} maidens`, player.name, teamName(stat.teamId));
    if (!player.isWicketkeeper) replace("most-catches-season", stat.catches ?? 0, `${stat.catches ?? 0} catches`, player.name, teamName(stat.teamId));
    if (player.isWicketkeeper) {
      const dismissals = (stat.catches ?? 0) + (stat.stumpings ?? 0);
      replace("most-dismissals-keeper-season", dismissals, `${dismissals} dismissals`, player.name, teamName(stat.teamId));
    }
  });

  // Maintain the top two uncapped season totals rather than treating the
  // "previous" record as an unrelated maximum.
  const uncappedCandidates = stats
    .filter((stat) => players[stat.id] && !players[stat.id].isCapped)
    .map((stat) => ({ value: stat.runs, holder: stat.name, teamId: stat.teamId }))
    .sort((left, right) => right.value - left.value || left.holder.localeCompare(right.holder));
  const uncappedRecord = next.find((record) => record.id === "season-runs-uncapped-record");
  const uncappedPrevious = next.find((record) => record.id === "season-runs-uncapped-previous");
  const uncappedAllTime = [
    ...(uncappedRecord ? [{ value: numeric(uncappedRecord.value), holder: uncappedRecord.holder, teamId: uncappedRecord.notes ?? "", season: uncappedRecord.season }] : []),
    ...(uncappedPrevious ? [{ value: numeric(uncappedPrevious.value), holder: uncappedPrevious.holder, teamId: uncappedPrevious.notes ?? "", season: uncappedPrevious.season }] : []),
    ...uncappedCandidates.map((candidate) => ({ ...candidate, season })),
  ].filter((candidate, index, candidates) => candidates.findIndex((other) => other.holder === candidate.holder && other.season === candidate.season) === index)
    .sort((left, right) => right.value - left.value || left.holder.localeCompare(right.holder));
  const writeRankedUncapped = (id: string, candidate: typeof uncappedAllTime[number] | undefined) => {
    const index = next.findIndex((record) => record.id === id);
    if (index < 0 || !candidate || candidate.value <= numeric(next[index].value)) return;
    const old = next[index];
    const updates = { value: `${candidate.value} runs`, holder: candidate.holder, season: candidate.season, notes: candidate.teamId, source: "Career simulation", verified: true };
    next[index] = id === "season-runs-uncapped-record"
      ? applyRecordAchievement(next, old, updates, season).record
      : clearPlacementEvent({ ...old, ...updates });
  };
  writeRankedUncapped("season-runs-uncapped-record", uncappedAllTime[0]);
  writeRankedUncapped("season-runs-uncapped-previous", uncappedAllTime[1]);

  const positionRuns = new Map<string, { runs: number; name: string; teamId: string; position: number }>();
  const fifties = new Map<string, number>();
  const centuries = new Map<string, number>();
  const playerSixes = new Map<string, number>();
  const playerFours = new Map<string, number>();
  const playerDucks = new Map<string, number>();
  const bowlerDots = new Map<string, number>();
  const bowlerLegalDeliveries = new Map<string, number>();
  const bowlerRunsConcededTotal = new Map<string, number>();
  const fiveWicketHauls = new Map<string, number>();
  const bowlerMatchWickets = new Map<string, Array<{ wickets: number; current: boolean }>>();
  const batterInningsScores = new Map<string, Array<{ runs: number; current: boolean }>>();
  const playerMatchAwards = new Map<string, number>();
  const teamRuns = new Map<string, number>();
  const teamPlayerRuns = new Map<string, { playerId: string; name: string; teamId: string; runs: number }>();
  const powerplayWickets = new Map<string, number>();
  const hatTricks = new Map(Object.entries(priorHatTricks));
  const matchSequenceByPlayer = new Map<string, Array<{ opponent: string; fifty: boolean; current: boolean }>>();

  const collectStreak = (fixture: Match, current: boolean) => {
    if (!fixture.played || !fixture.scorecard) return;
    [
      { innings: fixture.scorecard.inningsA, opponent: fixture.teamB, battingTeam: fixture.teamA },
      { innings: fixture.scorecard.inningsB, opponent: fixture.teamA, battingTeam: fixture.teamB },
    ].forEach(({ innings, opponent, battingTeam }) => {
      const batting = new Map(innings.batting.map((row) => [row.id, row]));
      const battingLineup = fixture.simulation?.lineups?.[battingTeam];
      const battingIds = new Set([...Array.from(batting.keys()), ...(battingLineup?.startingXI ?? []), ...(battingLineup?.finalXI ?? [])]);
      battingIds.forEach((id) => {
        const row = batting.get(id);
        const runs = row?.runs ?? 0;
        if (row && !row.didNotBat && row.dismissal !== "did not bat" && (runs > 0 || (row.balls ?? 0) > 0 || row.dismissal)) {
          const scores = batterInningsScores.get(id) ?? [];
          scores.push({ runs, current });
          batterInningsScores.set(id, scores);
        }
        const sequence = matchSequenceByPlayer.get(id) ?? [];
        sequence.push({ opponent, fifty: runs >= 50, current });
        matchSequenceByPlayer.set(id, sequence);
      });
      const bowling = new Map(innings.bowling.map((row) => [row.id, row.wickets ?? 0]));
      const lineup = fixture.simulation?.lineups?.[opponent];
      const bowlingIds = new Set([...Array.from(bowling.keys()), ...(lineup?.startingXI ?? []), ...(lineup?.finalXI ?? [])]);
      bowlingIds.forEach((id) => {
        const matches = bowlerMatchWickets.get(id) ?? [];
        matches.push({ wickets: bowling.get(id) ?? 0, current });
        bowlerMatchWickets.set(id, matches);
      });
    });
  };
  priorStreakFixtures.forEach((fixture) => collectStreak(fixture, false));
  const chronological = [...completed].sort(compareMatches);
  chronological.forEach((fixture) => {
    collectStreak(fixture, true);
    if (fixture.simulation?.playerOfTheMatchId) playerMatchAwards.set(fixture.simulation.playerOfTheMatchId, (playerMatchAwards.get(fixture.simulation.playerOfTheMatchId) ?? 0) + 1);
    const pairs = [
      { innings: fixture.scorecard!.inningsA, teamId: fixture.teamA },
      { innings: fixture.scorecard!.inningsB, teamId: fixture.teamB },
    ];
    pairs.forEach(({ innings, teamId }, inningsIndex) => {
      const inningsTotal = innings.batting.reduce((sum, batter) => sum + (batter.runs ?? 0), 0) + (innings.extras ?? 0);
      const officialTotal = inningsIndex === 0 ? fixture.scoreA?.runs : fixture.scoreB?.runs;
      teamRuns.set(teamId, (teamRuns.get(teamId) ?? 0) + (officialTotal ?? inningsTotal));
      innings.batting.forEach((batter, index) => {
        const playerKey = `${teamId}:${batter.id}`;
        const teamPlayer = teamPlayerRuns.get(playerKey) ?? { playerId: batter.id, name: batter.name, teamId, runs: 0 };
        teamPlayer.runs += batter.runs ?? 0;
        teamPlayerRuns.set(playerKey, teamPlayer);
        const position = batter.battingPosition ?? index + 1;
        const key = `${batter.id}:${position}`;
        const aggregate = positionRuns.get(key) ?? { runs: 0, name: batter.name, teamId, position };
        const bRuns = batter.runs ?? 0;
        aggregate.runs += bRuns;
        positionRuns.set(key, aggregate);
        const fifty = bRuns >= 50;
        if (fifty) fifties.set(batter.id, (fifties.get(batter.id) ?? 0) + 1);
        if (bRuns >= 100) centuries.set(batter.id, (centuries.get(batter.id) ?? 0) + 1);
        playerSixes.set(batter.id, (playerSixes.get(batter.id) ?? 0) + (batter.sixes ?? 0));
        playerFours.set(batter.id, (playerFours.get(batter.id) ?? 0) + (batter.fours ?? 0));

        const batted = !batter.didNotBat && batter.dismissal !== "did not bat" && ((batter.balls ?? 0) > 0 || bRuns > 0 || Boolean(batter.dismissal));
        if (batted) {
          if (bRuns === 0 && batter.dismissal && !["not out", "unknown"].includes(batter.dismissal)) {
            playerDucks.set(batter.id, (playerDucks.get(batter.id) ?? 0) + 1);
          }
        }

      });

      innings.bowling.forEach((bowler) => {
        const bw = bowler.wickets ?? 0;
        if (bw >= 5) fiveWicketHauls.set(bowler.id, (fiveWicketHauls.get(bowler.id) ?? 0) + 1);
        bowlerLegalDeliveries.set(bowler.id, (bowlerLegalDeliveries.get(bowler.id) ?? 0) + oversToBalls(bowler.overs ?? 0));
        bowlerRunsConcededTotal.set(bowler.id, (bowlerRunsConcededTotal.get(bowler.id) ?? 0) + (bowler.runsConceded ?? 0));
      });

      const detail = fixture.simulation?.innings?.find((candidate) => candidate.battingTeamId === teamId) ?? fixture.simulation?.innings?.[inningsIndex];
      const deliveries = detail?.oversDetail?.flatMap((over) => over.deliveries) ?? [];
      const weather = fixture.simulation?.conditions?.weather;
      const allocation = teamId === (fixture.simulation?.battingFirstTeamId ?? fixture.teamA)
        ? weather?.firstInningsOvers : weather?.secondInningsOvers;
      const powerplayEnd = Math.max(2, Math.round((allocation ?? 20) * 0.3));
      const inningsHatTricks = detail?.bowlingHatTricks ?? countBowlingHatTricks(deliveries);
      for (const [id, count] of Object.entries(inningsHatTricks)) {
        hatTricks.set(id, (hatTricks.get(id) ?? 0) + count);
      }
      deliveries.forEach((delivery) => {
        if (!delivery.bowlerId) return;
        const id = delivery.bowlerId;
        if (delivery.isLegal && (delivery.totalRuns ?? delivery.runsOffBat) === 0) {
          bowlerDots.set(id, (bowlerDots.get(id) ?? 0) + 1);
        }
        if (delivery.wicket?.bowlerCredited && (delivery.overNumber ?? 99) <= powerplayEnd) {
          powerplayWickets.set(id, (powerplayWickets.get(id) ?? 0) + 1);
        }
      });
    });
  });

  positionRuns.forEach((entry) => replace(`season-most-runs-pos-${entry.position}`, entry.runs, `${entry.runs} runs`, entry.name, teamName(entry.teamId)));
  playerMatchAwards.forEach((awards, playerId) => replace("most-player-match-season", awards, `${awards} awards`, players[playerId]?.name ?? playerId, teamName(seasonStats[playerId]?.teamId ?? players[playerId]?.currentTeamId ?? "")));
  stats.forEach((stat) => {
    if ((stat.powerplayWickets ?? 0) > 0) powerplayWickets.set(stat.id, stat.powerplayWickets ?? 0);
    if (stat.fours !== undefined) playerFours.set(stat.id, stat.fours);
    if (stat.sixes !== undefined) playerSixes.set(stat.id, stat.sixes);
    if (stat.dotBalls !== undefined) bowlerDots.set(stat.id, Math.max(stat.dotBalls, bowlerDots.get(stat.id) ?? 0));
    if (stat.oversBowled !== undefined && stat.runsConceded !== undefined) {
      const balls = oversToBalls(stat.oversBowled);
      if (balls > 0 && balls >= (bowlerLegalDeliveries.get(stat.id) ?? 0)) {
        bowlerLegalDeliveries.set(stat.id, balls);
        bowlerRunsConcededTotal.set(stat.id, stat.runsConceded);
      }
    }
  });
  powerplayWickets.forEach((wickets, playerId) => replace("most-wickets-powerplay-season", wickets, `${wickets} wickets`, players[playerId]?.name ?? playerId, teamName(seasonStats[playerId]?.teamId ?? "")));
  hatTricks.forEach((count, playerId) => replace("most-hat-tricks", count, `${count} hat-tricks`, players[playerId]?.name ?? playerId, season));
  centuries.forEach((count, playerId) => replace("season-most-centuries", count, `${count} centuries`, players[playerId]?.name ?? playerId, teamName(seasonStats[playerId]?.teamId ?? "")));
  fifties.forEach((count, playerId) => {
    replace("season-most-fifties", count, `${count} scores`, players[playerId]?.name ?? playerId, teamName(seasonStats[playerId]?.teamId ?? ""));
    if (!players[playerId]?.isCapped) replace("most-fifties-season-uncapped", count, String(count), players[playerId]?.name ?? playerId, teamName(seasonStats[playerId]?.teamId ?? ""));
  });
  playerSixes.forEach((count, playerId) => replace("season-most-sixes", count, `${count} sixes`, players[playerId]?.name ?? playerId, teamName(seasonStats[playerId]?.teamId ?? "")));
  playerFours.forEach((count, playerId) => replace("season-most-fours", count, `${count} fours`, players[playerId]?.name ?? playerId, teamName(seasonStats[playerId]?.teamId ?? "")));
  playerDucks.forEach((count, playerId) => replace("season-most-ducks", count, `${count} ducks`, players[playerId]?.name ?? playerId, teamName(seasonStats[playerId]?.teamId ?? "")));
  bowlerDots.forEach((count, playerId) => replace("season-most-dot-balls", count, `${count} dot balls`, players[playerId]?.name ?? playerId, teamName(seasonStats[playerId]?.teamId ?? "")));
  fiveWicketHauls.forEach((count, playerId) => replace("season-most-multi-wickets", count, `${count} hauls`, players[playerId]?.name ?? playerId, teamName(seasonStats[playerId]?.teamId ?? "")));

  // The denominator must cover the whole season. A midseason share would
  // otherwise become a permanent all-time record even after it later falls.
  if (completed.some((fixture) => fixture.stage === "final")) {
    teamPlayerRuns.forEach(({ name, teamId, runs }) => {
      const total = teamRuns.get(teamId) ?? 0;
      if (total > 0 && runs <= total) {
        const percentage = runs / total * 100;
        replace("highest-percentage-team-runs", percentage, `${percentage.toFixed(1)}%`, name, `Scored ${runs} of ${teamName(teamId)}'s ${total} runs in ${season}`);
      }
    });
  }

  stats.forEach((stat) => {
    if (stat.runs >= 250 && (stat.balls ?? 0) > 0) {
      const sr = (stat.runs / stat.balls!) * 100;
      replace("season-highest-strike-rate", sr, sr.toFixed(2), stat.name, `${stat.runs} runs off ${stat.balls}b, ${teamName(stat.teamId)}`);
    }
  });

  bowlerLegalDeliveries.forEach((balls, bowlerId) => {
    if (balls >= 240) {
      const runs = bowlerRunsConcededTotal.get(bowlerId) ?? 0;
      const econ = runs / (balls / 6);
      replace("season-best-economy", econ, econ.toFixed(2), players[bowlerId]?.name ?? bowlerId, `${(balls / 6).toFixed(1)} ov, ${runs} runs, ${teamName(seasonStats[bowlerId]?.teamId ?? "")}`, true);
    }
  });

  bowlerMatchWickets.forEach((matches, bowlerId) => {
    let currentStreak = 0;
    let maxStreak = 0;
    matches.forEach(({ wickets, current }) => {
      currentStreak = wickets > 0 ? currentStreak + 1 : 0;
      if (current) maxStreak = Math.max(maxStreak, currentStreak);
    });
    if (maxStreak > 0) {
      replace("consecutive-matches-wicket", maxStreak, `${maxStreak} matches`, players[bowlerId]?.name ?? bowlerId, season);
    }
  });

  batterInningsScores.forEach((scores, batterId) => {
    let currentStreak = 0;
    let maxStreak = 0;
    scores.forEach(({ runs, current }) => {
      currentStreak = runs >= 30 ? currentStreak + 1 : 0;
      if (current) maxStreak = Math.max(maxStreak, currentStreak);
    });
    if (maxStreak > 0) {
      replace("consecutive-innings-thirty", maxStreak, `${maxStreak} innings`, players[batterId]?.name ?? batterId, season);
    }
  });

  matchSequenceByPlayer.forEach((sequence, playerId) => {
    let overall = 0;
    let current = 0;
    const byOpponent = new Map<string, number>();
    const bestByOpponent = new Map<string, number>();
    sequence.forEach(({ opponent, fifty, current: inSeason }) => {
      current = fifty ? current + 1 : 0;
      if (inSeason) overall = Math.max(overall, current);
      const opponentRun = fifty ? (byOpponent.get(opponent) ?? 0) + 1 : 0;
      byOpponent.set(opponent, opponentRun);
      if (inSeason) bestByOpponent.set(opponent, Math.max(bestByOpponent.get(opponent) ?? 0, opponentRun));
    });
    replace("most-consecutive-fifties-ipl", overall, `${overall} matches`, players[playerId]?.name ?? playerId, season);
    bestByOpponent.forEach((count, opponent) => replace("most-consecutive-fifties-warner", count, `${count} matches`, players[playerId]?.name ?? playerId, `Against ${teamName(opponent)}`));
  });

  const winsByTeam = new Map<string, number>();
  teams && Object.keys(teams).forEach((teamId) => {
    let streak = 0;
    let best = 0;
    chronological.filter((fixture) => fixture.teamA === teamId || fixture.teamB === teamId).forEach((fixture) => {
      streak = fixture.winner === teamId ? streak + 1 : 0;
      best = Math.max(best, streak);
    });
    winsByTeam.set(teamId, best);
  });
  winsByTeam.forEach((wins, teamId) => replace("most-consecutive-wins", wins, `${wins} wins`, teamName(teamId), season));

  const updateCareerTop5 = (
    prefix: string,
    candidates: Array<{ holder: string; value: number; notes: string }>,
    unit: string,
  ) => {
    const slots = next.filter((r) => r.id.startsWith(prefix));
    if (slots.length === 0) return;
    const allCandidates = [
      ...slots.map((r) => ({
        holder: r.holder,
        value: numeric(r.value),
        notes: r.notes ?? "",
        season: r.season,
      })),
      ...candidates.map((candidate) => ({ ...candidate, season })),
    ].filter((c) => Number.isFinite(c.value) && c.value > 0);

    const bestByPlayer = new Map<string, (typeof allCandidates)[number]>();
    allCandidates.forEach((c) => {
      const key = c.holder.toLowerCase();
      const existing = bestByPlayer.get(key);
      if (!existing || c.value > existing.value) bestByPlayer.set(key, c);
    });

    const leaders = Array.from(bestByPlayer.values())
      .sort((a, b) => b.value - a.value || a.holder.localeCompare(b.holder))
      .slice(0, slots.length);

    const sortedSlots = [...slots].sort((a, b) => {
      const numA = Number.parseInt(a.id.split("-").pop() ?? "0", 10);
      const numB = Number.parseInt(b.id.split("-").pop() ?? "0", 10);
      return numA - numB;
    });

    sortedSlots.forEach((slot, idx) => {
      const leader = leaders[idx];
      if (!leader) return;
      const valStr = `${leader.value} ${unit}`;
      const slotIdx = next.findIndex((r) => r.id === slot.id);
      if (slotIdx >= 0 && (next[slotIdx].value !== valStr || next[slotIdx].holder !== leader.holder)) {
        const old = next[slotIdx];
        const replacement = {
          ...next[slotIdx],
          value: valStr,
          holder: leader.holder,
          notes: leader.notes,
          season: leader.season,
          source: "Career simulation",
          verified: true,
        };
        next[slotIdx] = idx === 0
          ? applyRecordAchievement(next, old, replacement, season).record
          : clearPlacementEvent(replacement);
      }
    });
  };

  updateCareerTop5("career-sixes-", Object.values(players).filter((p) => (p.iplStats?.sixes ?? 0) > 0).map((p) => ({ holder: p.name, value: p.iplStats!.sixes!, notes: `${p.iplStats?.matches ?? 0} matches` })), "sixes");
  updateCareerTop5("career-centuries-", Object.values(players).filter((p) => (p.iplStats?.hundreds ?? 0) > 0).map((p) => ({ holder: p.name, value: p.iplStats!.hundreds!, notes: `${p.iplStats?.innings ?? p.iplStats?.matches ?? 0} innings` })), "centuries");
  updateCareerTop5("career-fifties-", Object.values(players).filter((p) => (p.iplStats?.fifties ?? 0) > 0 || (p.iplStats?.hundreds ?? 0) > 0).map((p) => ({ holder: p.name, value: (p.iplStats?.fifties ?? 0) + (p.iplStats?.hundreds ?? 0), notes: `${p.iplStats?.fifties ?? 0} fifties + ${p.iplStats?.hundreds ?? 0} centuries` })), "scores");
  updateCareerTop5("career-stumpings-", Object.values(players).filter((p) => p.isWicketkeeper && (p.iplStats?.stumpings ?? 0) > 0).map((p) => ({ holder: p.name, value: p.iplStats!.stumpings!, notes: `${p.iplStats?.matches ?? 0} matches` })), "stumpings");
  const careerAwards = new Map(Object.entries(priorMatchAwards));
  playerMatchAwards.forEach((count, id) => careerAwards.set(id, (careerAwards.get(id) ?? 0) + count));
  updateCareerTop5("career-potm-", Array.from(careerAwards.entries()).map(([pid, count]) => {
    const holder = players[pid]?.name ?? pid;
    const baseline = MINOR_RECORDS.find((record) => record.id.startsWith("career-potm-") && sameRecordHolder(record.holder, holder));
    const value = (baseline ? numeric(baseline.value) : 0) + count;
    return { holder, value, notes: `${value} Player of the Match awards` };
  }), "awards");

  const wicketThresholds = next.filter((record) => /^fastest-\d+-wickets$/.test(record.id)).map((record) => Number.parseInt(record.id.split("-")[1], 10));
  wicketThresholds.forEach((threshold) => {
    stats.forEach((stat) => {
      if ((stat.wickets ?? 0) < threshold) return;
      let wickets = 0;
      let matches = 0;
      for (const fixture of chronological) {
        const bowling = fixture.teamA === stat.teamId ? fixture.scorecard!.inningsB.bowling : fixture.teamB === stat.teamId ? fixture.scorecard!.inningsA.bowling : [];
        const entry = bowling.find((bowler) => bowler.id === stat.id);
        const lineup = fixture.simulation?.lineups?.[stat.teamId];
        const appeared = lineup
          ? lineup.startingXI.includes(stat.id) || lineup.finalXI.includes(stat.id)
          : Boolean(entry);
        if (!appeared) continue;
        matches += 1;
        wickets += entry?.wickets ?? 0;
        if (wickets >= threshold) break;
      }
      if (wickets >= threshold) replace(`fastest-${threshold}-wickets`, matches, `${matches} matches`, stat.name, teamName(stat.teamId), true);
    });
  });

  auctionSales.forEach((sale) => {
    const player = players[sale.playerId];
    const crores = sale.price / 100;
    replace("most-expensive-auction-buy", crores, `₹${crores.toFixed(2)} Crore`, player?.name ?? sale.playerId, `Bought by ${teamName(sale.teamId)}`);
    replace("highest-auction-purse-spent", crores, `₹${crores.toFixed(2)} Cr`, teamName(sale.teamId), player?.name ?? sale.playerId);
  });

  // Ranking movements below first place are leaderboard maintenance, not record
  // events. Clear legacy false-positive markers from older saves as they load.
  return next.map((record) => isActualMinorRecordBenchmark(record) ? record : clearPlacementEvent(record));
}
