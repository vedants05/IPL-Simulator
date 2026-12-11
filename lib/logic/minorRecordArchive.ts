import { applyMinorRecordBaselineUpdates, MINOR_RECORDS, type MinorRecord } from "@/lib/data/minorRecords";
import type { IPLStats, Player } from "@/lib/types";
import type { HistoricalPlayerSnapshot } from "./careerLifecycle";
import {
  archivedMinorRecordStats,
  reconcileCumulativeMinorRecords,
  reconcileFastestSeasonRunInningsRecords,
  trackMinorRecordsOnMatchComplete,
  updateAllTimeBattingSeasonRecords,
  type MinorRecordMatch,
} from "./minorRecordTracker";
import { requiresFullLengthMinorRecord } from "./recordMatchEligibility";
import { retiredSnapshotPlayer } from "./retiredSnapshotPlayer";

export interface MinorRecordSeasonEvidence {
  season: number;
  fixtures: unknown[];
  timelineFixtures?: unknown[];
  playerStats: Record<string, unknown>;
  playerMatchLogs?: Record<string, unknown[]>;
  minorRecordAuctionSales?: Array<{ playerId: string; teamId: string; price: number }>;
}

type ArchivedFixture = MinorRecordMatch & {
  battingFirstTeamId?: string;
  archivedResultText?: string;
  minorRecordWeather?: NonNullable<NonNullable<MinorRecordMatch["simulation"]>["conditions"]>["weather"];
  minorRecordScorecard?: MinorRecordMatch["scorecard"];
  minorRecordInnings?: NonNullable<MinorRecordMatch["simulation"]>["innings"];
  minorRecordLineups?: NonNullable<MinorRecordMatch["simulation"]>["lineups"];
  minorRecordPotmId?: string;
  minorRecordHatTricks?: Record<string, number>;
};

type ArchivedLog = { id: string; opponentId: string; batting: string; bowling: string };
type Innings = NonNullable<MinorRecordMatch["scorecard"]>["inningsA"];
type CareerTotals = Partial<Pick<IPLStats, "matches" | "innings" | "sixes" | "hundreds" | "fifties" | "stumpings">>;

export function collectArchivedMinorRecordAwards(archives: MinorRecordSeasonEvidence[], beforeSeason: number) {
  const totals: Record<string, number> = {};
  for (const archive of archives) {
    if (archive.season >= beforeSeason) continue;
    const seen = new Set<string>();
    for (const fixture of [...(archive.timelineFixtures ?? []), ...archive.fixtures] as ArchivedFixture[]) {
      const id = fixture.minorRecordPotmId ?? fixture.simulation?.playerOfTheMatchId;
      if (!id || seen.has(fixture.id)) continue;
      seen.add(fixture.id);
      totals[id] = (totals[id] ?? 0) + 1;
    }
  }
  return totals;
}

export function collectArchivedMinorRecordHatTricks(archives: MinorRecordSeasonEvidence[], beforeSeason: number) {
  const totals: Record<string, number> = {};
  for (const archive of archives) {
    if (archive.season >= beforeSeason) continue;
    const seen = new Set<string>();
    for (const fixture of [...(archive.timelineFixtures ?? []), ...archive.fixtures] as ArchivedFixture[]) {
      if (!fixture.minorRecordHatTricks || seen.has(fixture.id)) continue;
      seen.add(fixture.id);
      for (const [id, count] of Object.entries(fixture.minorRecordHatTricks)) totals[id] = (totals[id] ?? 0) + count;
    }
  }
  return totals;
}

export function collectArchivedMinorRecordFixtures(archives: MinorRecordSeasonEvidence[], beforeSeason: number): MinorRecordMatch[] {
  return archives.filter((archive) => archive.season < beforeSeason).sort((a, b) => a.season - b.season).flatMap((archive) => {
    const names = Object.fromEntries(Object.values(archivedMinorRecordStats(archive)).map(({ id, name }) => [id, name]));
    return restoreFixtures(archive, names).map(({ match }) => match);
  });
}

const scorecardRequired = /^(highest-score-pos-|highest-partnership-|most-sixes-in-match$|most-boundaries-|most-sixes-final$|most-extras-in-innings$)/;
const seasonScorecardRequired = /^(season-most-runs-pos-|season-most-ducks$)/;

function inningsFromLogs(rows: Array<{ id: string; name: string; log: ArchivedLog }>, opposingRows: typeof rows): Innings {
  return {
    extras: 0,
    batting: rows.map(({ id, name, log }) => {
      const match = /^(\d+)(\*?)\s*\((\d+)\)$/.exec(log.batting);
      if (!match || (match[1] === "0" && match[3] === "0")) return { id, name, dismissal: "did not bat" };
      return { id, name, runs: Number(match[1]), balls: Number(match[3]), dismissal: match[2] ? "not out" : "unknown" };
    }),
    bowling: opposingRows.flatMap(({ id, name, log }) => {
      const match = /^(\d+)\/(\d+)\s*\((\d+(?:\.\d+)?)\)$/.exec(log.bowling);
      return match ? [{ id, name, wickets: Number(match[1]), runsConceded: Number(match[2]), overs: Number(match[3]) }] : [];
    }),
  };
}

function restoreFixtures(archive: MinorRecordSeasonEvidence, names: Record<string, string>) {
  const logsByMatch = new Map<string, Array<{ id: string; name: string; log: ArchivedLog }>>();
  for (const [id, logs] of Object.entries(archive.playerMatchLogs ?? {})) {
    const name = names[id];
    if (!name) continue;
    for (const log of logs as ArchivedLog[]) {
      const rows = logsByMatch.get(log.id) ?? [];
      rows.push({ id, name, log });
      logsByMatch.set(log.id, rows);
    }
  }

  const fixturesById = new Map<string, ArchivedFixture>();
  for (const fixture of [...archive.fixtures, ...(archive.timelineFixtures ?? [])] as ArchivedFixture[]) {
    if (fixture.played && fixture.teamA && fixture.teamB) fixturesById.set(fixture.id, fixture);
  }
  return Array.from(fixturesById.values()).sort((a, b) => (a.date ?? "").localeCompare(b.date ?? "")
    || (a.time ?? "").localeCompare(b.time ?? "") || (a.matchNumber ?? 0) - (b.matchNumber ?? 0))
    .map((fixture) => {
      const rows = logsByMatch.get(fixture.id) ?? [];
      const aRows = rows.filter(({ log }) => log.opponentId === fixture.teamB);
      const bRows = rows.filter(({ log }) => log.opponentId === fixture.teamA);
      const scorecard = fixture.minorRecordScorecard ?? fixture.scorecard;
      const battingFirstTeamId = fixture.battingFirstTeamId ?? fixture.simulation?.battingFirstTeamId;
      // Older archives have result text and sometimes full innings, but no
      // explicit weather. Do not infer a full allocation from a short chase.
      const cleanResult = fixture.archivedResultText && !/dls|rain|abandon/i.test(fixture.archivedResultText);
      const fullAllocation = cleanResult || (!fixture.archivedResultText
        && [fixture.scoreA, fixture.scoreB].some((score) => score && score.overs >= 20));
      const weather = fixture.minorRecordWeather ?? fixture.simulation?.conditions?.weather;
      const rebuilt = { inningsA: inningsFromLogs(aRows, bRows), inningsB: inningsFromLogs(bRows, aRows) };
      const canRecoverExtras = Boolean(fixture.scoreA && fixture.scoreB && aRows.length >= 11 && bRows.length >= 11);
      if (canRecoverExtras) {
        rebuilt.inningsA.extras = fixture.scoreA!.runs - rebuilt.inningsA.batting.reduce((total, row) => total + (row.runs ?? 0), 0);
        rebuilt.inningsB.extras = fixture.scoreB!.runs - rebuilt.inningsB.batting.reduce((total, row) => total + (row.runs ?? 0), 0);
      }
      const match: MinorRecordMatch = {
        ...fixture,
        battingOrderUnknown: !battingFirstTeamId,
        scorecard: scorecard ?? rebuilt,
        simulation: {
          battingFirstTeamId,
          conditions: { weather },
          innings: fixture.minorRecordInnings ?? fixture.simulation?.innings ?? (fixture.minorRecordHatTricks ? [
            { battingTeamId: fixture.teamA, partnerships: [], bowlingHatTricks: fixture.minorRecordHatTricks },
          ] : undefined),
          superOver: fixture.simulation?.superOver ?? { played: /super over/i.test(fixture.archivedResultText ?? "") },
          playerOfTheMatchId: fixture.minorRecordPotmId ?? fixture.simulation?.playerOfTheMatchId,
          lineups: fixture.minorRecordLineups ?? fixture.simulation?.lineups ?? {
            [fixture.teamA]: { startingXI: aRows.map(({ id }) => id), finalXI: [] },
            [fixture.teamB]: { startingXI: bRows.map(({ id }) => id), finalXI: [] },
          },
        },
      };
      return { match, hasScorecard: Boolean(scorecard), hasPlayerLogs: rows.length > 0, canRecoverExtras, weatherKnown: Boolean(weather || fullAllocation) };
    });
}

/** Replay the smallest retained source that proves each achievement. */
export function recoverMinorRecordArchive(
  archives: MinorRecordSeasonEvidence[],
  teams: Record<string, { shortName?: string }>,
  players: Record<string, Player>,
  retired: Record<string, HistoricalPlayerSnapshot>,
  currentSeason: number,
  liveSeason?: Pick<MinorRecordSeasonEvidence, "playerStats" | "playerMatchLogs">,
): MinorRecord[] {
  const identities = { ...Object.fromEntries(Object.values(retired).map((player) => [player.id, retiredSnapshotPlayer(player)])), ...players };
  const names = Object.fromEntries(Object.values(identities).map((player) => [player.id, player.name]));
  let records = MINOR_RECORDS;
  const careerAwards: Record<string, number> = {};
  const priorStreakFixtures: MinorRecordMatch[] = [];
  const ordered = [...archives].sort((a, b) => a.season - b.season);
  const futureTotals = new Map<string, CareerTotals>();
  const removeFutureSeason = (season: Pick<MinorRecordSeasonEvidence, "playerStats" | "playerMatchLogs">, direction: number) => {
    for (const [id, entry] of Object.entries(season.playerStats)) {
      const stats = entry as CareerTotals;
      if (!stats) continue;
      const totals = futureTotals.get(id) ?? {};
      totals.matches = (totals.matches ?? 0) + (stats.matches ?? 0) * direction;
      totals.innings = (totals.innings ?? 0) + ((entry as { battingInnings?: number }).battingInnings ?? 0) * direction;
      totals.sixes = (totals.sixes ?? 0) + (stats.sixes ?? 0) * direction;
      totals.stumpings = (totals.stumpings ?? 0) + (stats.stumpings ?? 0) * direction;
      for (const log of (season.playerMatchLogs?.[id] ?? []) as ArchivedLog[]) {
        const runs = Number.parseInt(log.batting, 10);
        if (runs >= 100) totals.hundreds = (totals.hundreds ?? 0) + direction;
        else if (runs >= 50) totals.fifties = (totals.fifties ?? 0) + direction;
      }
      futureTotals.set(id, totals);
    }
  };
  ordered.forEach((archive) => removeFutureSeason(archive, 1));
  if (liveSeason) removeFutureSeason(liveSeason, 1);
  for (const archive of ordered) {
    removeFutureSeason(archive, -1);
    const stats = archivedMinorRecordStats(archive);
    const seasonPlayers = Object.fromEntries(Object.entries(identities).map(([id, player]) => {
      const anchorSeason = players[id] ? player.careerState?.lastAgedSeason ?? currentSeason : retired[id].retirementSeason;
      const debutSeason = Number(player.internationalDebutDate?.slice(0, 4) ?? player.internationalDebutSeason);
      const playedBeforeSeason = player.iplHistory.some((entry) =>
        Number(entry.season) < archive.season && ((entry.seasonStats?.matches ?? 0) > 0 || Number(entry.season) < 2027));
      const future = futureTotals.get(id);
      const career = { ...player.iplStats };
      for (const field of ["sixes", "hundreds", "fifties", "stumpings"] as const) {
        career[field] = Math.max(0, (career[field] ?? 0) - (future?.[field] ?? 0));
      }
      return [id, {
        ...player,
        age: stats[id]?.ageAtSeasonStart ?? player.age + archive.season - anchorSeason,
        isCapped: Number.isFinite(debutSeason) && debutSeason > 0 ? debutSeason <= archive.season : player.isCapped,
        iplStats: {
          ...career,
          matches: Math.max(Number(playedBeforeSeason), (career.matches ?? 0) - (future?.matches ?? 0) - (stats[id]?.matches ?? 0)),
          innings: Math.max(0, (career.innings ?? 0) - (future?.innings ?? 0)),
        },
      }];
    }));
    const seasonNames = { ...names, ...Object.fromEntries(Object.values(stats).map(({ id, name }) => [id, name])) };
    const sources = restoreFixtures(archive, seasonNames);
    for (const { match, hasScorecard, canRecoverExtras, weatherKnown } of sources) {
      const matchRecords = trackMinorRecordsOnMatchComplete(match, records, teams, archive.season, undefined, {
        players: seasonPlayers,
        canEvaluate: (id) => (!requiresFullLengthMinorRecord(id) || weatherKnown)
          && (hasScorecard || !scorecardRequired.test(id) || (id === "most-extras-in-innings" && canRecoverExtras))
          && id !== "first-ball-wicket-debut",
      });
      records = matchRecords.updatedRecords;
      for (const lineup of Object.values(match.simulation?.lineups ?? {})) {
        for (const id of Array.from(new Set([...lineup.startingXI, ...lineup.finalXI]))) {
          const player = seasonPlayers[id];
          if (player) player.iplStats.matches += 1;
        }
      }
    }
    const fixtures = sources.map(({ match }) => match);
    const canReplayScorecards = sources.length > 0 && sources.every(({ hasScorecard }) => hasScorecard);
    // A playoff-only archive would undercount the innings or matches needed
    // for milestones and use only playoff runs as the team's season total.
    const hasLeagueFixtures = fixtures.some((fixture) => !fixture.stage);
    const completeMatchLogs = hasLeagueFixtures && sources.every(({ match, hasScorecard, hasPlayerLogs }) =>
      hasScorecard || hasPlayerLogs || !match.scoreA || !match.scoreB);
    const cumulative = reconcileCumulativeMinorRecords(
      records.filter((record) => (canReplayScorecards || !seasonScorecardRequired.test(record.id))
        && (completeMatchLogs || !/^(fastest-\d+-wickets$|highest-percentage-team-runs$|most-consecutive-fifties-|consecutive-)/.test(record.id))
        && (liveSeason || !/^career-(sixes|centuries|fifties|stumpings)-/.test(record.id))),
      fixtures, stats, seasonPlayers, teams, archive.season, archive.minorRecordAuctionSales, careerAwards,
      collectArchivedMinorRecordHatTricks(archives, archive.season),
      priorStreakFixtures,
    );
    if (completeMatchLogs) priorStreakFixtures.push(...fixtures);
    else priorStreakFixtures.length = 0;
    for (const fixture of fixtures) {
      const id = fixture.simulation?.playerOfTheMatchId;
      if (id) careerAwards[id] = (careerAwards[id] ?? 0) + 1;
    }
    const byId = new Map(cumulative.map((record) => [record.id, record]));
    records = records.map((record) => byId.get(record.id) ?? record);
    records = updateAllTimeBattingSeasonRecords(records, stats, teams, archive.season);
    if (completeMatchLogs) records = reconcileFastestSeasonRunInningsRecords(records, fixtures, teams, archive.season);
  }
  return records;
}

function achievementValue(id: string, value: string): number {
  if (/^(youngest|oldest)-/.test(id)) {
    const [years = 0, days = 0] = (value.match(/\d+/g) ?? []).map(Number);
    return years * 366 + days;
  }
  if (id.startsWith("fastest-team-")) {
    const [overs = 0, balls = 0] = (value.match(/\d+/g) ?? []).map(Number);
    return overs * 6 + balls;
  }
  if (/^(best-bowling-final|death-overs-best-bowling|most-wickets-uncapped-debut)$/.test(id)) {
    const [wickets = 0, runs = 0] = value.split("/").map(Number);
    return wickets * 1000 - runs;
  }
  return Number.parseFloat(value.replace(/^[^\d]*/, ""));
}

/** Keep achievements that survived in the save and recover missing earlier breaks. */
export function mergeMinorRecordArchives(saved: MinorRecord[], recovered: MinorRecord[]): MinorRecord[] {
  const recoveredById = new Map(recovered.map((record) => [record.id, record]));
  const normalized = applyMinorRecordBaselineUpdates(saved);
  const result = normalized.map((record) => {
    const candidate = recoveredById.get(record.id);
    if (!candidate || (candidate.source !== "Career simulation" && !candidate.breakHistory?.length)) return record;
    const direction = /^(fastest-|lowest-|youngest-|powerplay-lowest-team$|season-best-economy$)/.test(record.id) ? -1 : 1;
    const candidateValue = achievementValue(record.id, candidate.value);
    const savedValue = achievementValue(record.id, record.value);
    const best = (candidateValue - savedValue) * direction > 0 ? candidate : record;
    const history = [...(record.breakHistory ?? []), ...(candidate.breakHistory ?? [])]
      .sort((a, b) => a.on.localeCompare(b.on) || a.sequence - b.sequence);
    const baseline = MINOR_RECORDS.find(({ id }) => id === record.id);
    let previous = baseline ? achievementValue(record.id, baseline.value) : Number.NaN;
    const matches = new Set<string>();
    let previousEvent = baseline;
    const breaks = history.flatMap((event) => {
      if (event.matched) {
        const key = `${event.on}:${event.holder}`;
        if (matches.has(key)) return [];
        matches.add(key);
        return [event];
      }
      const value = achievementValue(record.id, event.value);
      if (!Number.isFinite(value) || (Number.isFinite(previous) && (value - previous) * direction <= 0)) return [];
      previous = value;
      const repaired = previousEvent ? { ...event, previousHolder: previousEvent.holder, previousValue: previousEvent.value } : event;
      if (previousEvent) previousEvent = { ...previousEvent, holder: event.holder, value: event.value };
      return [repaired];
    });
    return breaks.length ? { ...best, breakHistory: breaks } : best;
  });
  const rankGroups = [
    "all-time-season-runs-", "all-time-season-wickets-", "career-sixes-", "career-centuries-",
    "career-fifties-", "career-potm-", "career-stumpings-",
  ];
  for (const prefix of rankGroups) {
    const slots = result.filter((record) => record.id.startsWith(prefix));
    if (slots.length === 0) continue;
    const candidates = [...slots, ...normalized, ...recovered]
      .filter((record) => record.id.startsWith(prefix))
      .sort((a, b) => achievementValue(b.id, b.value) - achievementValue(a.id, a.value));
    const seen = new Set<string>();
    const ranked = candidates.filter((record) => {
      const key = `${record.holder.toLowerCase()}:${prefix.startsWith("all-time-") ? record.season ?? "" : ""}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    slots.forEach((slot, position) => {
      const candidate = ranked[position];
      if (!candidate || (slot.holder === candidate.holder && slot.value === candidate.value && slot.season === candidate.season)) return;
      const index = result.findIndex((record) => record.id === slot.id);
      result[index] = {
        ...slot,
        holder: candidate.holder, value: candidate.value, season: candidate.season,
        notes: candidate.notes, source: candidate.source, verified: candidate.verified,
      };
    });
  }
  return result;
}
