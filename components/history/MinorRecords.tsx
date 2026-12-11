"use client";
import { useMemo, useState } from "react";
import styles from "./MinorRecords.module.css";
import { MINOR_RECORDS, type MinorRecord, type MinorRecordBreak } from "@/lib/data/minorRecords";
import { formatDateKeysInText, formatDisplayDate } from "@/lib/logic/displayDate";
import { LEAGUE_HISTORY_TEAMS } from "@/lib/data/leagueHistory";
import { isActualMinorRecordBenchmark } from "@/lib/logic/minorRecordTracker";

const labels: Record<string, string> = {
  all: "All records", batting_position: "Batting positions", partnership_position: "Partnerships",
  season_batting: "Season batting", season_bowling: "Season bowling", milestone: "Milestones",
  fielding: "Fielding", team: "Team records",
};

type RecordSection = "all" | "recently_broken" | "finals" | "team" | "match_batting" | "match_bowling" | "batting_positions" | "partnerships" | "season_batting" | "season_bowling" | "fielding" | "uncapped" | "age_debut" | "career" | "milestones" | "auction";

const recordSections: Array<{ id: RecordSection; label: string; description: string }> = [
  { id: "all", label: "All", description: "The complete specialist record archive" },
  { id: "recently_broken", label: "Record History", description: "Records broken during the career" },
  { id: "finals", label: "Finals", description: "Batting, bowling, team and captaincy records from IPL finals" },
  { id: "team", label: "Teams", description: "Totals, chases, margins, phases and winning streaks" },
  { id: "match_batting", label: "Match Batting", description: "Individual scores, scoring speed, boundaries and chase performances" },
  { id: "match_bowling", label: "Match Bowling", description: "Spells, overs, wickets, economy pressure and bowling extremes" },
  { id: "batting_positions", label: "Batting Positions", description: "Innings and season records for every position from one to eleven" },
  { id: "partnerships", label: "Partnerships", description: "Partnership records by batting position and match situation" },
  { id: "season_batting", label: "Season Batting", description: "Runs, centuries, fifties, boundaries and season-long dominance" },
  { id: "season_bowling", label: "Season Bowling", description: "Wickets, maidens, dot balls and season efficiency" },
  { id: "fielding", label: "Fielding & Keeping", description: "Catches, dismissals and wicketkeeping career records" },
  { id: "uncapped", label: "Uncapped", description: "Breakthrough innings, seasons and debut achievements" },
  { id: "age_debut", label: "Age & Debut", description: "Age-band, youngest, oldest and first-match records" },
  { id: "career", label: "Career", description: "Long-term six, fifty, century and award leaderboards" },
  { id: "milestones", label: "Race to Milestones", description: "Fastest season run and wicket thresholds" },
  { id: "auction", label: "Auction", description: "Record prices and spending landmarks" },
];

function recordSection(record: MinorRecord): RecordSection {
  const id = record.id;
  if (id.includes("final") || id.includes("captain-title")) return "finals";
  if (id.includes("uncapped")) return "uncapped";
  if (id.startsWith("highest-score-pos-") || id.startsWith("season-most-runs-pos-")) return "batting_positions";
  if (record.category === "partnership_position" || id.includes("partnership")) return "partnerships";
  if (record.category === "fielding" || id.includes("stumpings")) return "fielding";
  if (id.startsWith("runs-by-age-") || id.startsWith("wickets-by-age-") || id.includes("youngest") || id.includes("oldest") || id.includes("debut")) return "age_debut";
  if (id.startsWith("career-")) return "career";
  if (/^fastest-\d+-(balls|innings|wickets)$/.test(id)) return "milestones";
  if (id.includes("auction") || id.includes("purse")) return "auction";
  if (record.category === "season_batting") return "season_batting";
  if (record.category === "season_bowling") return "season_bowling";
  if (record.category === "team") return "team";
  if (/(bowling|bowler|wicket|spell|dot-ball|conceded|hat-trick|expensive-over)/.test(id)) return "match_bowling";
  return "match_batting";
}

function getHistoryTeam(holder: string) {
  return LEAGUE_HISTORY_TEAMS[holder]
    ?? Object.values(LEAGUE_HISTORY_TEAMS).find((team) => (
      team.name === holder || team.shortName === holder
    ));
}

function displayScore(value: string) {
  return value.match(/\d+\*?/)?.[0] ?? value;
}

function displayRecordValue(record: MinorRecord) {
  // Keep existing saved careers compatible with audited historical baselines.
  if (record.id === "all-time-season-wickets-3" && record.holder === "Kagiso Rabada" && record.season === "2020") return "30 wickets";
  return record.value;
}

function displaySeasonYear(season?: string) {
  return season?.match(/(?:19|20)\d{2}/)?.[0] ?? season ?? "—";
}

function displayOpponent(notes?: string) {
  const opponent = notes?.match(/\bvs\.?\s+([^·|,(]+)/i)?.[1]?.trim();
  return opponent ? `vs ${opponent}` : "—";
}

function displayRecordContext(notes?: string) {
  const opponent = displayOpponent(notes);
  if (opponent !== "—") return opponent;
  const firstDetail = notes?.split(/[·|]/)[0]?.trim();
  return formatDateKeysInText(firstDetail || "—");
}

const realLifeBenchmarks = new Map(MINOR_RECORDS.map((record) => [record.id, record]));
const careerBenchmarkKey = (record: MinorRecord) =>
  `${record.id.replace(/-\d+$/, "")}:${record.holder}:${record.value}`;
const realLifeCareerBenchmarks = new Set(
  MINOR_RECORDS.filter((record) => record.id.startsWith("career-")).map(careerBenchmarkKey),
);

function recordOrigin(record: MinorRecord) {
  if (record.source === "IPL records") return "real";
  if (record.source !== "Career simulation") return undefined;
  // Some older saves relabelled historical career totals when their rank moved.
  return realLifeCareerBenchmarks.has(careerBenchmarkKey(record)) ? "real" : "simulated";
}

function RankedRecordTable({ title, description, records }: { title: string; description: string; records: MinorRecord[] }) {
  if (records.length === 0) return null;
  return <div className="rounded-lg border border-border bg-bg p-4 overflow-hidden"><div className="mb-3 border-b border-border/40 pb-2"><h3 className="font-anton text-xs uppercase tracking-wider text-text-primary">{title}</h3><p className="font-space-mono text-[9px] text-text-secondary">{description}</p></div><div className="space-y-1 font-space-mono text-[11px]"><div className="grid grid-cols-[42px_minmax(0,1fr)_90px_58px] border-b border-border pb-1 text-[9px] font-bold uppercase text-text-secondary"><span>Rank</span><span>Player</span><span className="text-right">Record</span><span className="text-right">Season</span></div>{records.map((record, index) => <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[42px_minmax(0,1fr)_90px_58px] items-center rounded px-1 py-1 hover:bg-surface/5"><span className="font-anton text-accent">#{index + 1}</span><span className="truncate font-bold text-text-primary">{record.holder}</span><span className="text-right font-bold text-accent">{displayRecordValue(record)}</span><span className="text-right text-[10px] text-text-secondary">{displaySeasonYear(record.season)}</span></div>)}</div></div>;
}

interface MinorRecordsProps {
  minorRecords?: MinorRecord[];
  currentSeason: number;
}

function brokenSeason(on?: string) {
  const year = on?.match(/(?:19|20)\d{2}/)?.[0];
  return year ? Number.parseInt(year, 10) : undefined;
}

export default function MinorRecords({ minorRecords = MINOR_RECORDS, currentSeason }: MinorRecordsProps) {
  const [category, setCategory] = useState<RecordSection>("all");
  const [historySeason, setHistorySeason] = useState("recent");
  const [highlightReal, setHighlightReal] = useState(false);
  const [highlightSimulated, setHighlightSimulated] = useState(false);

  // Group and sort team highest scores
  const highestScores = useMemo(() => {
    return minorRecords.filter(r => r.category === "team" && r.id.startsWith("highest-score-"))
      .sort((a, b) => {
        const valA = parseInt(a.value.split('/')[0]);
        const valB = parseInt(b.value.split('/')[0]);
        return valB - valA;
      });
  }, [minorRecords]);

  // Group and sort team lowest scores
  const lowestScores = useMemo(() => {
    return minorRecords.filter(r => r.category === "team" && r.id.startsWith("lowest-score-") && r.id !== "lowest-score-defended")
      .sort((a, b) => {
        const valA = parseInt(a.value.split('/')[0]);
        const valB = parseInt(b.value.split('/')[0]);
        return valA - valB;
      });
  }, [minorRecords]);

  // Group and sort batting position highest scores
  const battingPosScores = useMemo(() => {
    return minorRecords.filter(r => r.id.startsWith("highest-score-pos-"))
      .sort((a, b) => {
        const posA = parseInt(a.id.split('-').pop() ?? "0");
        const posB = parseInt(b.id.split('-').pop() ?? "0");
        return posA - posB;
      });
  }, [minorRecords]);

  // Group and sort batting position highest season runs
  const seasonBattingPosRuns = useMemo(() => {
    return minorRecords.filter(r => r.id.startsWith("season-most-runs-pos-"))
      .sort((a, b) => {
        const posA = parseInt(a.id.split('-').pop() ?? "0");
        const posB = parseInt(b.id.split('-').pop() ?? "0");
        return posA - posB;
      });
  }, [minorRecords]);

  const allTimeBattingSeasons = useMemo(() => minorRecords
    .filter((record) => record.id.startsWith("all-time-season-runs-"))
    .sort((left, right) => Number.parseInt(right.value, 10) - Number.parseInt(left.value, 10))
    .slice(0, 10), [minorRecords]);

  const allTimeBowlingSeasons = useMemo(() => minorRecords
    .filter((record) => record.id.startsWith("all-time-season-wickets-"))
    .sort((left, right) => Number.parseInt(right.value, 10) - Number.parseInt(left.value, 10))
    .slice(0, 10), [minorRecords]);

  // Group and sort partnerships by position
  const partnershipPosScores = useMemo(() => {
    return minorRecords.filter(r => r.id.startsWith("highest-partnership-pos-"))
      .sort((a, b) => {
        const posA = parseInt(a.id.split('-').pop() ?? "0");
        const posB = parseInt(b.id.split('-').pop() ?? "0");
        return posA - posB;
      });
  }, [minorRecords]);



  // Group and sort lowest defended totals by team
  const lowestDefendedTotals = useMemo(() => {
    return minorRecords.filter(r => r.id.startsWith("lowest-defended-totals-"))
      .sort((a, b) => {
        const valA = parseInt(a.value.split('/')[0]);
        const valB = parseInt(b.value.split('/')[0]);
        return valA - valB;
      });
  }, [minorRecords]);

  // Group and sort highest successful run chases by team
  const highestRunsChased = useMemo(() => {
    return minorRecords.filter(r => r.id.startsWith("highest-runs-chased-"))
      .sort((a, b) => {
        const valA = parseInt(a.value.split('/')[0]);
        const valB = parseInt(b.value.split('/')[0]);
        return valB - valA;
      });
  }, [minorRecords]);



  // Group and sort runs by age (21-44)
  const runsByAge = useMemo(() => {
    return minorRecords.filter(r => r.id.startsWith("runs-by-age-"))
      .sort((a, b) => {
        const ageA = parseInt(a.id.split('-').pop() ?? "0");
        const ageB = parseInt(b.id.split('-').pop() ?? "0");
        return ageA - ageB;
      });
  }, [minorRecords]);

  // Group and sort wickets by age (21-44)
  const wicketsByAge = useMemo(() => {
    return minorRecords.filter(r => r.id.startsWith("wickets-by-age-"))
      .sort((a, b) => {
        const ageA = parseInt(a.id.split('-').pop() ?? "0");
        const ageB = parseInt(b.id.split('-').pop() ?? "0");
        return ageA - ageB;
      });
  }, [minorRecords]);

  // Group fastest to wickets in season (ends with -wickets)
  const fastestWickets = useMemo(() => {
    return minorRecords.filter(r => r.id.startsWith("fastest-") && r.id.endsWith("-wickets"))
      .sort((a, b) => {
        const wktA = parseInt(a.id.split('-')[1]);
        const wktB = parseInt(b.id.split('-')[1]);
        return wktA - wktB;
      });
  }, [minorRecords]);

  // Group fastest to season runs by balls (ends with -balls, excludes sixes)
  const fastestSeasonRunsBalls = useMemo(() => {
    return minorRecords.filter(r => r.id.startsWith("fastest-") && r.id.endsWith("-balls") && !r.id.includes("sixes"))
      .sort((a, b) => {
        const runsA = parseInt(a.id.split('-')[1]);
        const runsB = parseInt(b.id.split('-')[1]);
        return runsA - runsB;
      });
  }, [minorRecords]);

  // Group fastest to season runs by innings (ends with -innings)
  const fastestSeasonRunsInnings = useMemo(() => {
    return minorRecords.filter(r => r.id.startsWith("fastest-") && r.id.endsWith("-innings"))
      .sort((a, b) => {
        const runsA = parseInt(a.id.split('-')[1]);
        const runsB = parseInt(b.id.split('-')[1]);
        return runsA - runsB;
      });
  }, [minorRecords]);

  const rankedFamily = (prefix: string) => minorRecords
    .filter((record) => record.id.startsWith(prefix))
    .sort((left, right) => Number.parseInt(left.id.split("-").pop() ?? "0", 10) - Number.parseInt(right.id.split("-").pop() ?? "0", 10));



  // Check if a record belongs to any of our grouped tables
  const isGroupedRecord = (record: MinorRecord) => {
    const id = record.id;
    return (record.category === "team" && (id.startsWith("highest-score-") || id.startsWith("lowest-score-"))) ||
           id.startsWith("highest-score-pos-") ||
           id.startsWith("highest-partnership-pos-") ||
           id.startsWith("all-time-season-runs-") ||
           id.startsWith("all-time-season-wickets-") ||
           id.startsWith("season-most-runs-") ||
           id.startsWith("season-most-wickets-") ||
           id.startsWith("lowest-defended-totals-") ||
           id.startsWith("highest-runs-chased-") ||
           id.startsWith("career-runs-") ||
           id.startsWith("career-wickets-") ||
           id.startsWith("career-sixes-") ||
           id.startsWith("career-centuries-") ||
           id.startsWith("career-fifties-") ||
           id.startsWith("career-potm-") ||
           id.startsWith("career-stumpings-") ||
           id.startsWith("runs-by-age-") ||
           id.startsWith("wickets-by-age-") ||
           (id.startsWith("fastest-") && (
             id.endsWith("-wickets") ||
             (id.endsWith("-balls") && !id.includes("sixes")) ||
             id.endsWith("-innings") ||
             id.includes("-runs-matches") ||
             id.includes("-sixes-balls") ||
             id.includes("-wickets-spinners")
           ));
  };

  const records = useMemo(() => minorRecords.filter((record) => {
    return (
      (category === "all" || (category === "recently_broken" ? isActualMinorRecordBenchmark(record) : recordSection(record) === category)) &&
      (!(["all", "team", "batting_positions", "partnerships", "age_debut", "milestones", "season_batting", "season_bowling", "career", "fielding"] as RecordSection[]).includes(category) || !isGroupedRecord(record))
    );
  }), [category, minorRecords]);

  const timelineEvents = useMemo(() => records.flatMap((record) => {
    const history: MinorRecordBreak[] = record.breakHistory ?? (record.lastBrokenOn ? [{
      on: record.lastBrokenOn,
      sequence: record.breakSequence ?? 0,
      holder: record.holder,
      value: record.value,
      previousHolder: record.previousHolder ?? "Previous holder",
      previousValue: record.previousValue ?? "—",
    }] : []);
    return history.map((event) => ({ record, event }));
  }).sort((left, right) => right.event.on.localeCompare(left.event.on) || right.event.sequence - left.event.sequence), [records]);
  const historyYears = Array.from(new Set(timelineEvents.map(({ event }) => brokenSeason(event.on))))
    .filter((year): year is number => year != null).sort((a, b) => b - a);
  const visibleEvents = timelineEvents.filter(({ event }) => {
    const year = brokenSeason(event.on);
    return historySeason === "all" || (historySeason === "recent"
      ? year === currentSeason || year === currentSeason - 1
      : year === Number(historySeason));
  });

  const teamGameRecords = useMemo(() => {
    return records.filter(r => 
      r.category === "team" && 
      (r.id === "largest-victory-runs" || 
       r.id === "most-runs-in-match" || 
       r.id === "most-sixes-in-match" || 
       r.id === "most-boundaries-in-match" || 
       r.id === "lowest-score-defended" || 
       r.id === "most-extras-in-innings")
    );
  }, [records]);

  const teamSeasonalRecords = useMemo(() => {
    return records.filter(r => 
      r.category === "team" && 
      (r.id === "most-consecutive-wins" || 
       r.id === "highest-auction-purse-spent" || 
       r.id === "most-ipl-finals-team")
    );
  }, [records]);

  const nonTeamRecords = useMemo(() => {
    return category === "all" ? records.filter(r => r.category !== "team") : category === "team" ? [] : records;
  }, [category, records]);

  return (
    <section
      className={`${styles.records} compact-history min-h-[calc(100vh-200px)] bg-surface px-5 py-5 text-text-primary sm:px-8`}
      data-highlight-real={highlightReal}
      data-highlight-simulated={highlightSimulated}
    >
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 lg:flex-nowrap">
        <div aria-label="Record categories" className="flex min-w-0 flex-nowrap gap-0.5 overflow-x-auto pb-1">
          {recordSections.map((section) => (
            <button
              key={section.id}
              type="button"
              onClick={() => setCategory(section.id)}
              title={section.description}
              className={`shrink-0 whitespace-nowrap rounded border px-1 py-1.5 font-barlow-condensed text-[11px] font-bold uppercase tracking-wide ${category === section.id ? "border-accent bg-accent/10 text-accent" : "border-border text-text-secondary hover:text-text-primary"}`}
            >
              {section.label}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Record highlights" className="ml-auto grid shrink-0 gap-0.5 whitespace-nowrap font-barlow-condensed text-[11px] font-semibold">
          <label className="flex cursor-pointer items-center gap-1.5" title="Highlight records from the real IPL">
            <input type="checkbox" checked={highlightReal} onChange={(event) => setHighlightReal(event.target.checked)} className="size-3 accent-amber-600" />
            <span aria-hidden="true" className="size-1.5 rounded-full bg-amber-600" />
            Highlight old records
          </label>
          <label className="flex cursor-pointer items-center gap-1.5" title="Highlight records set in this career">
            <input type="checkbox" checked={highlightSimulated} onChange={(event) => setHighlightSimulated(event.target.checked)} className="size-3 accent-cyan-600" />
            <span aria-hidden="true" className="size-1.5 rounded-full bg-cyan-600" />
            Highlight broken records
          </label>
        </div>
      </div>

      {category !== "all" && <div className="mb-5 flex flex-wrap items-end justify-between gap-4 rounded-lg border border-border bg-bg/60 px-4 py-3">
        <div>
          <p className="font-anton text-lg uppercase text-text-primary">{recordSections.find((section) => section.id === category)?.label}</p>
          <p className="mt-1 text-[11px] text-text-secondary">{recordSections.find((section) => section.id === category)?.description}</p>
        </div>
        <div className="flex items-center gap-3">
          {category === "recently_broken" && <select aria-label="Record history season" value={historySeason} onChange={(event) => setHistorySeason(event.target.value)} className="rounded border border-border bg-bg px-2 py-1 text-xs text-text-primary">
            <option value="recent">Last two seasons</option>
            <option value="all">All seasons</option>
            {historyYears.map(year => <option key={year} value={year}>{year}</option>)}
          </select>}
          <span className="shrink-0 font-space-mono text-[9px] font-bold uppercase text-accent">{category === "recently_broken" ? visibleEvents.length : records.length} records</span>
        </div>
      </div>}

      {category === "recently_broken" && visibleEvents.length === 0 && (
        <div className="mb-8 flex min-h-52 flex-col items-center justify-center rounded-xl border border-dashed border-border bg-bg/40 px-6 text-center">
          <p className="font-anton text-lg uppercase text-text-primary">No records broken in this period</p>
        </div>
      )}

      {category === "recently_broken" && visibleEvents.length > 0 && (
        <div className="relative mb-8 ml-2 border-l-2 border-accent/25 pl-6 sm:ml-4 sm:pl-8">
          {visibleEvents.map(({ record, event }, index) => {
            const baseline = realLifeBenchmarks.get(record.id);
            const previousOrigin = baseline?.holder === event.previousHolder && baseline.value === event.previousValue
              ? "real" : "simulated";
            return (
              <article key={`${record.id}-${event.sequence}-${event.on}`} className={`relative ${index === visibleEvents.length - 1 ? "pb-0" : "pb-6"}`}>
                <span className="absolute -left-[1.95rem] top-5 flex size-3.5 rounded-full border-[3px] border-surface bg-accent shadow-sm sm:-left-[2.45rem]" />
                <div className="overflow-hidden rounded-xl border border-border bg-bg shadow-sm transition-colors hover:border-accent/60">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-surface/70 px-4 py-2.5">
                    <span className="font-space-mono text-[9px] font-bold uppercase tracking-[0.14em] text-accent">{event.matched ? "Matched" : event.extended ? "Extended" : "Broken"} {formatDisplayDate(event.on)}</span>
                    <span className="rounded-full border border-border bg-bg px-2 py-1 font-space-mono text-[7px] font-bold uppercase tracking-wider text-text-secondary">{labels[record.category] ?? recordSection(record).replaceAll("_", " ")}</span>
                  </div>
                  <div className="grid gap-4 p-4 md:grid-cols-[minmax(0,1fr)_minmax(15rem,0.8fr)] md:items-center">
                    <div className="min-w-0">
                      <h2 className="text-[14px] font-semibold leading-5 text-text-primary">{record.title}</h2>
                      {record.lastExtendedOn && event.on === record.lastBrokenOn && !record.breakHistory?.some((entry) => entry.extended && entry.on === record.lastExtendedOn) && (
                        <p className="mt-2 font-space-mono text-[8px] font-bold uppercase text-warning">Extended by the holder on {formatDisplayDate(record.lastExtendedOn)}</p>
                      )}
                    </div>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 rounded-lg border border-border/70 bg-surface/70 p-3">
                      <div data-record-origin={previousOrigin} className="min-w-0 rounded px-2 py-1">
                        <p className="font-space-mono text-[7px] font-bold uppercase text-text-secondary">Previous benchmark</p>
                        <p className="mt-1 truncate text-[10px] font-semibold text-text-secondary">{event.previousHolder}</p>
                        <p className="mt-0.5 font-anton text-lg leading-none text-text-secondary">{event.previousValue}</p>
                      </div>
                      <span className="font-anton text-xl text-accent">→</span>
                      <div data-record-origin="simulated" className="min-w-0 rounded px-2 py-1 text-right">
                        <p className="font-space-mono text-[7px] font-bold uppercase text-accent">{event.matched ? "Matched record" : "New record"}</p>
                        <p className="mt-1 truncate text-[10px] font-semibold text-text-primary">{event.holder}</p>
                        <p className="mt-0.5 font-anton text-2xl leading-none text-accent [overflow-wrap:anywhere]">{event.value}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* --- INNINGS TOTAL TABLES (1/2 Columns) --- */}
      {(category === "all" || category === "team") && (
        <div className="space-y-6 mb-8">
          <div className="grid gap-6 md:grid-cols-2">
            {/* Highest Scores List */}
            <div className="rounded-lg border border-border bg-bg p-4 overflow-hidden">
              <div className="mb-3 border-b border-border/40 pb-2">
                <h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">Highest Innings Totals</h3>
                <p className="font-space-mono text-[9px] text-text-secondary">League franchise records (active teams)</p>
              </div>
              <div className="space-y-1 font-space-mono text-[11px] overflow-hidden">
                <div className="grid grid-cols-[25px_1fr_65px_50px] text-[9px] font-bold text-text-secondary uppercase border-b border-border pb-1 mb-1 whitespace-nowrap">
                  <span>#</span>
                  <span>Team</span>
                  <span className="text-right">Score</span>
                  <span className="text-right">Season</span>
                </div>
                {highestScores.map((record, index) => {
                  const teamInfo = getHistoryTeam(record.holder);
                  const primaryColor = teamInfo?.primaryColor ?? "#ccc";
                  return (
                    <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[25px_1fr_65px_50px] items-center py-1 px-1 rounded hover:bg-surface/5 whitespace-nowrap overflow-hidden text-ellipsis">
                      <span className="font-anton text-[11px] text-accent">{index + 1}</span>
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="size-2 rounded-full border border-border shrink-0" style={{ backgroundColor: primaryColor }} />
                        <span className="truncate font-bold text-text-primary">{teamInfo?.name ?? record.holder}</span>
                      </div>
                      <span className="text-right font-bold text-accent">{record.value}</span>
                      <span className="text-right text-text-secondary text-[10px] truncate">{displaySeasonYear(record.season)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Lowest Scores List */}
            <div className="rounded-lg border border-border bg-bg p-4 overflow-hidden">
              <div className="mb-3 border-b border-border/40 pb-2">
                <h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">Lowest Innings Totals</h3>
                <p className="font-space-mono text-[9px] text-text-secondary">League franchise records (active teams)</p>
              </div>
              <div className="space-y-1 font-space-mono text-[11px] overflow-hidden">
                <div className="grid grid-cols-[25px_1fr_65px_50px] text-[9px] font-bold text-text-secondary uppercase border-b border-border pb-1 mb-1 whitespace-nowrap">
                  <span>#</span>
                  <span>Team</span>
                  <span className="text-right">Score</span>
                  <span className="text-right">Season</span>
                </div>
                {lowestScores.map((record, index) => {
                  const teamInfo = getHistoryTeam(record.holder);
                  const primaryColor = teamInfo?.primaryColor ?? "#ccc";
                  return (
                    <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[25px_1fr_65px_50px] items-center py-1 px-1 rounded hover:bg-surface/5 whitespace-nowrap overflow-hidden text-ellipsis">
                      <span className="font-anton text-[11px] text-accent">{index + 1}</span>
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="size-2 rounded-full border border-border shrink-0" style={{ backgroundColor: primaryColor }} />
                        <span className="truncate font-bold text-text-primary">{teamInfo?.name ?? record.holder}</span>
                      </div>
                      <span className="text-right font-bold text-accent">{record.value}</span>
                      <span className="text-right text-text-secondary text-[10px] truncate">{displaySeasonYear(record.season)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {/* Lowest Defended Totals by Team */}
            <div className="rounded-lg border border-border bg-bg p-4 overflow-hidden">
              <div className="mb-3 border-b border-border/40 pb-2">
                <h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">Lowest Defended Totals</h3>
                <p className="font-space-mono text-[9px] text-text-secondary">Lowest score successfully defended in full 20 overs</p>
              </div>
              <div className="space-y-1 font-space-mono text-[11px] overflow-hidden">
                <div className="grid grid-cols-[25px_1fr_65px_50px_100px] text-[9px] font-bold text-text-secondary uppercase border-b border-border pb-1 mb-1 whitespace-nowrap">
                  <span>#</span>
                  <span>Team</span>
                  <span className="text-right">Defended</span>
                  <span className="text-right">Season</span>
                  <span className="text-right">Opponent</span>
                </div>
                {lowestDefendedTotals.map((record, index) => {
                  const teamInfo = getHistoryTeam(record.holder);
                  const primaryColor = teamInfo?.primaryColor ?? "#ccc";
                  return (
                    <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[25px_1fr_65px_50px_100px] items-center py-1 px-1 rounded hover:bg-surface/5 whitespace-nowrap overflow-hidden text-ellipsis">
                      <span className="font-anton text-[11px] text-accent">{index + 1}</span>
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="size-2 rounded-full border border-border shrink-0" style={{ backgroundColor: primaryColor }} />
                        <span className="truncate font-bold text-text-primary">{teamInfo?.name ?? record.holder}</span>
                      </div>
                      <span className="text-right font-bold text-accent">{record.value}</span>
                      <span className="text-right text-text-secondary text-[10px] truncate">{displaySeasonYear(record.season)}</span>
                      <span className="text-right text-text-secondary text-[10px] truncate">{displayRecordContext(record.notes)}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Highest Runs Chased by Team */}
            <div className="rounded-lg border border-border bg-bg p-4 overflow-hidden">
              <div className="mb-3 border-b border-border/40 pb-2">
                <h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">Highest Runs Chased</h3>
                <p className="font-space-mono text-[9px] text-text-secondary">Highest successful run chase by active franchise</p>
              </div>
              <div className="space-y-1 font-space-mono text-[11px] overflow-hidden">
                <div className="grid grid-cols-[25px_1fr_65px_50px_100px] text-[9px] font-bold text-text-secondary uppercase border-b border-border pb-1 mb-1 whitespace-nowrap">
                  <span>#</span>
                  <span>Team</span>
                  <span className="text-right">Target</span>
                  <span className="text-right">Season</span>
                  <span className="text-right">Opponent</span>
                </div>
                {highestRunsChased.map((record, index) => {
                  const teamInfo = getHistoryTeam(record.holder);
                  const primaryColor = teamInfo?.primaryColor ?? "#ccc";
                  return (
                    <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[25px_1fr_65px_50px_100px] items-center py-1 px-1 rounded hover:bg-surface/5 whitespace-nowrap overflow-hidden text-ellipsis">
                      <span className="font-anton text-[11px] text-accent">{index + 1}</span>
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="size-2 rounded-full border border-border shrink-0" style={{ backgroundColor: primaryColor }} />
                        <span className="truncate font-bold text-text-primary">{teamInfo?.name ?? record.holder}</span>
                      </div>
                      <span className="text-right font-bold text-accent">{record.value}</span>
                      <span className="text-right text-text-secondary text-[10px] truncate">{displaySeasonYear(record.season)}</span>
                      <span className="text-right text-text-secondary text-[10px] truncate">{displayRecordContext(record.notes)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* --- ALL-TIME HIGHEST SEASONS (BATTING & BOWLING) --- */}
      {category === "all" ? (
        <div className="mb-8 grid gap-6 md:grid-cols-2">
          {/* Batting Top 10 */}
          <div className="rounded-lg border border-border bg-bg p-4 overflow-hidden">
            <div className="mb-3 border-b border-border/40 pb-2">
              <h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">Top 10 Highest-Run Batting Seasons</h3>
              <p className="font-space-mono text-[9px] text-text-secondary">Most runs scored by a player in a single IPL season</p>
            </div>
            <div className="space-y-1 font-space-mono text-[11px] overflow-hidden">
              <div className="grid grid-cols-[35px_minmax(0,1fr)_70px_65px_55px] border-b border-border pb-1 mb-1 text-[9px] font-bold uppercase text-text-secondary whitespace-nowrap">
                <span>#</span><span>Player</span><span className="text-right">Runs</span><span className="text-right">Team</span><span className="text-right">Season</span>
              </div>
              {allTimeBattingSeasons.map((record, index) => {
                const teamSnippet = record.notes ? record.notes.split('·')[0].trim() : undefined;
                const teamInfo = teamSnippet ? getHistoryTeam(teamSnippet) : undefined;
                return (
                  <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[35px_minmax(0,1fr)_70px_65px_55px] items-center rounded px-1 py-1 hover:bg-surface/5 whitespace-nowrap">
                    <span className="font-anton text-[11px] text-accent">{index + 1}</span>
                    <span className="truncate font-bold text-text-primary">{record.holder}</span>
                    <span className="text-right font-bold text-accent">{Number.parseInt(displayRecordValue(record), 10)}</span>
                    <span className="flex items-center justify-end gap-1.5 text-right font-bold text-text-primary">
                      <span className="size-2 shrink-0 rounded-full border border-border" style={{ backgroundColor: teamInfo?.primaryColor ?? "#ccc" }} />
                      {teamInfo?.shortName ?? teamSnippet ?? "—"}
                    </span>
                    <span className="text-right text-[10px] text-text-secondary">{displaySeasonYear(record.season)}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bowling Top 10 */}
          <div className="rounded-lg border border-border bg-bg p-4 overflow-hidden">
            <div className="mb-3 border-b border-border/40 pb-2">
              <h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">Top 10 Highest-Wicket Bowling Seasons</h3>
              <p className="font-space-mono text-[9px] text-text-secondary">Most wickets taken by a bowler in a single IPL season</p>
            </div>
            <div className="space-y-1 font-space-mono text-[11px] overflow-hidden">
              <div className="grid grid-cols-[35px_minmax(0,1fr)_70px_65px_55px] border-b border-border pb-1 mb-1 text-[9px] font-bold uppercase text-text-secondary whitespace-nowrap">
                <span>#</span><span>Bowler</span><span className="text-right">Wickets</span><span className="text-right">Team</span><span className="text-right">Season</span>
              </div>
              {allTimeBowlingSeasons.map((record, index) => {
                const teamSnippet = record.notes ? record.notes.split('·')[0].trim() : undefined;
                const teamInfo = teamSnippet ? getHistoryTeam(teamSnippet) : undefined;
                return (
                  <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[35px_minmax(0,1fr)_70px_65px_55px] items-center rounded px-1 py-1 hover:bg-surface/5 whitespace-nowrap">
                    <span className="font-anton text-[11px] text-accent">{index + 1}</span>
                    <span className="truncate font-bold text-text-primary">{record.holder}</span>
                    <span className="text-right font-bold text-accent">{Number.parseInt(displayRecordValue(record), 10)}</span>
                    <span className="flex items-center justify-end gap-1.5 text-right font-bold text-text-primary">
                      <span className="size-2 shrink-0 rounded-full border border-border" style={{ backgroundColor: teamInfo?.primaryColor ?? "#ccc" }} />
                      {teamInfo?.shortName ?? teamSnippet ?? "—"}
                    </span>
                    <span className="text-right text-[10px] text-text-secondary">{displaySeasonYear(record.season)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <>
          {category === "season_batting" && (
            <div className="mb-8 rounded-lg border border-border bg-bg p-4 overflow-hidden">
              <div className="mb-3 border-b border-border/40 pb-2">
                <h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">Top 10 Highest-Run Batting Seasons</h3>
                <p className="font-space-mono text-[9px] text-text-secondary">Most runs scored by a player in a single IPL season</p>
              </div>
              <div className="space-y-1 font-space-mono text-[11px] overflow-hidden">
                <div className="grid grid-cols-[35px_minmax(0,1fr)_70px_65px_55px] border-b border-border pb-1 mb-1 text-[9px] font-bold uppercase text-text-secondary whitespace-nowrap">
                  <span>#</span><span>Player</span><span className="text-right">Runs</span><span className="text-right">Team</span><span className="text-right">Season</span>
                </div>
                {allTimeBattingSeasons.map((record, index) => {
                  const teamSnippet = record.notes ? record.notes.split('·')[0].trim() : undefined;
                  const teamInfo = teamSnippet ? getHistoryTeam(teamSnippet) : undefined;
                  return (
                    <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[35px_minmax(0,1fr)_70px_65px_55px] items-center rounded px-1 py-1 hover:bg-surface/5 whitespace-nowrap">
                      <span className="font-anton text-[11px] text-accent">{index + 1}</span>
                      <span className="truncate font-bold text-text-primary">{record.holder}</span>
                      <span className="text-right font-bold text-accent">{Number.parseInt(displayRecordValue(record), 10)}</span>
                      <span className="flex items-center justify-end gap-1.5 text-right font-bold text-text-primary">
                        <span className="size-2 shrink-0 rounded-full border border-border" style={{ backgroundColor: teamInfo?.primaryColor ?? "#ccc" }} />
                        {teamInfo?.shortName ?? teamSnippet ?? "—"}
                      </span>
                      <span className="text-right text-[10px] text-text-secondary">{displaySeasonYear(record.season)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {category === "season_bowling" && (
            <div className="mb-8 rounded-lg border border-border bg-bg p-4 overflow-hidden">
              <div className="mb-3 border-b border-border/40 pb-2">
                <h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">Top 10 Highest-Wicket Bowling Seasons</h3>
                <p className="font-space-mono text-[9px] text-text-secondary">Most wickets taken by a bowler in a single IPL season</p>
              </div>
              <div className="space-y-1 font-space-mono text-[11px] overflow-hidden">
                <div className="grid grid-cols-[35px_minmax(0,1fr)_70px_65px_55px] border-b border-border pb-1 mb-1 text-[9px] font-bold uppercase text-text-secondary whitespace-nowrap">
                  <span>#</span><span>Bowler</span><span className="text-right">Wickets</span><span className="text-right">Team</span><span className="text-right">Season</span>
                </div>
                {allTimeBowlingSeasons.map((record, index) => {
                  const teamSnippet = record.notes ? record.notes.split('·')[0].trim() : undefined;
                  const teamInfo = teamSnippet ? getHistoryTeam(teamSnippet) : undefined;
                  return (
                    <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[35px_minmax(0,1fr)_70px_65px_55px] items-center rounded px-1 py-1 hover:bg-surface/5 whitespace-nowrap">
                      <span className="font-anton text-[11px] text-accent">{index + 1}</span>
                      <span className="truncate font-bold text-text-primary">{record.holder}</span>
                      <span className="text-right font-bold text-accent">{Number.parseInt(displayRecordValue(record), 10)}</span>
                      <span className="flex items-center justify-end gap-1.5 text-right font-bold text-text-primary">
                        <span className="size-2 shrink-0 rounded-full border border-border" style={{ backgroundColor: teamInfo?.primaryColor ?? "#ccc" }} />
                        {teamInfo?.shortName ?? teamSnippet ?? "—"}
                      </span>
                      <span className="text-right text-[10px] text-text-secondary">{displaySeasonYear(record.season)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* --- BATTING POSITIONS COMPARISON TABLE --- */}
      {(category === "all" || category === "batting_positions") && (
        <div className="mb-8 rounded-lg border border-border bg-bg p-4 overflow-hidden">
          <div className="mb-3 border-b border-border/40 pb-2">
            <h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">Highest Individual Scores by Batting Position</h3>
            <p className="font-space-mono text-[9px] text-text-secondary">IPL historical bests for positions #1 through #11</p>
          </div>
          <div className="space-y-1 font-space-mono text-[11px] overflow-hidden">
            <div className="grid grid-cols-[35px_1fr_65px_50px_140px] text-[9px] font-bold text-text-secondary uppercase border-b border-border pb-1 mb-1 whitespace-nowrap">
              <span>Pos</span>
              <span>Batsman</span>
              <span className="text-right">Score</span>
              <span className="text-right">Season</span>
              <span className="text-right text-ellipsis overflow-hidden">Match Context</span>
            </div>
            {battingPosScores.map((record) => (
              <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[35px_1fr_65px_50px_140px] items-center py-1 px-1 rounded hover:bg-surface/5 whitespace-nowrap overflow-hidden text-ellipsis">
                <span className="font-anton text-[11px] text-accent">#{record.id.split('-').pop()}</span>
                <span className="truncate font-bold text-text-primary">{record.holder}</span>
                <span className="text-right font-bold text-accent">{displayScore(record.value)}</span>
                <span className="text-right text-text-secondary text-[10px] truncate">{displaySeasonYear(record.season)}</span>
                <span className="text-right text-text-secondary text-[10px] truncate">{displayOpponent(record.notes)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* --- HIGHEST SCORING BATTING SEASONS BY POSITION TABLE --- */}
      {(category === "all" || category === "batting_positions") && (
        <div className="mb-8 rounded-lg border border-border bg-bg p-4 overflow-hidden">
          <div className="mb-3 border-b border-border/40 pb-2">
            <h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">Highest Scoring Batting Season by Position</h3>
            <p className="font-space-mono text-[9px] text-text-secondary">IPL single-season run record holders for positions #1 through #11</p>
          </div>
          <div className="space-y-1 font-space-mono text-[11px] overflow-hidden">
            <div className="grid grid-cols-[35px_1fr_65px_50px_140px] text-[9px] font-bold text-text-secondary uppercase border-b border-border pb-1 mb-1 whitespace-nowrap">
              <span>Pos</span>
              <span>Batsman</span>
              <span className="text-right">Runs</span>
              <span className="text-right">Season</span>
              <span className="text-right text-ellipsis overflow-hidden">Franchise</span>
            </div>
            {seasonBattingPosRuns.map((record) => {
              const pos = record.id.split('-').pop();
              const posLabel = pos === "1" || pos === "2" ? "Opener" : `#${pos}`;
              return (
                <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[35px_1fr_65px_50px_140px] items-center py-1 px-1 rounded hover:bg-surface/5 whitespace-nowrap overflow-hidden text-ellipsis">
                  <span className="font-anton text-[10px] text-accent">{posLabel}</span>
                  <span className="truncate font-bold text-text-primary">{record.holder}</span>
                  <span className="text-right font-bold text-accent">{record.value}</span>
                  <span className="text-right text-text-secondary text-[10px] truncate">{displaySeasonYear(record.season)}</span>
                  <span className="text-right text-text-secondary text-[10px] truncate">{displayRecordContext(record.notes)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* --- PARTNERSHIPS BY POSITION COMPARISON TABLE --- */}
      {(category === "all" || category === "partnerships") && (
        <div className="mb-8 rounded-lg border border-border bg-bg p-4 overflow-hidden">
          <div className="mb-3 border-b border-border/40 pb-2">
            <h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">Highest Partnerships by Wicket/Position</h3>
            <p className="font-space-mono text-[9px] text-text-secondary">IPL standouts involving batting positions #1 through #11</p>
          </div>
          <div className="space-y-1 font-space-mono text-[11px] overflow-hidden">
            <div className="grid grid-cols-[35px_1.5fr_65px_50px_180px] text-[9px] font-bold text-text-secondary uppercase border-b border-border pb-1 mb-1 whitespace-nowrap">
              <span>Pos</span>
              <span>Partners</span>
              <span className="text-right">Stand</span>
              <span className="text-right">Season</span>
              <span className="text-right text-ellipsis overflow-hidden">Wicket & Opponent</span>
            </div>
            {partnershipPosScores.map((record) => (
              <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[35px_1.5fr_65px_50px_180px] items-center py-1 px-1 rounded hover:bg-surface/5 whitespace-nowrap overflow-hidden text-ellipsis">
                <span className="font-anton text-[11px] text-accent">#{record.id.split('-').pop()}</span>
                <span className="truncate font-bold text-text-primary">{record.holder}</span>
                <span className="text-right font-bold text-accent">{record.value}</span>
                <span className="text-right text-text-secondary text-[10px] truncate">{displaySeasonYear(record.season)}</span>
                <span className="text-right text-text-secondary text-[10px] truncate">{displayRecordContext(record.notes)}</span>
              </div>
            ))}
          </div>
        </div>
      )}


      {/* --- RUNS BY AGE (U21-44) TABLE --- */}
      {(category === "all" || category === "age_debut") && (
        <div className="mb-8 rounded-lg border border-border bg-bg p-4 overflow-hidden">
          <div className="mb-3 border-b border-border/40 pb-2">
            <h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">Most Runs in a Single Season by Age</h3>
            <p className="font-space-mono text-[9px] text-text-secondary">Record run totals scored by players at each age from U21 to 44</p>
          </div>
          <div className="space-y-1 font-space-mono text-[11px] overflow-hidden">
            <div className="grid grid-cols-[50px_1.5fr_80px_60px] text-[9px] font-bold text-text-secondary uppercase border-b border-border pb-1 mb-1 whitespace-nowrap">
              <span>Age</span>
              <span>Batsman</span>
              <span className="text-right">Runs</span>
              <span className="text-right">Season</span>
            </div>
            {runsByAge.map((record) => {
              const ageToken = record.id.split('-').pop();
              const ageLabel = ageToken === "20" ? "U21" : `${ageToken} y/o`;
              return (
                <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[50px_1.5fr_80px_60px] items-center py-1 px-1 rounded hover:bg-surface/5 whitespace-nowrap overflow-hidden text-ellipsis">
                  <span className="font-anton text-[11px] text-accent">{ageLabel}</span>
                  <span className="truncate font-bold text-text-primary">{record.holder}</span>
                  <span className="text-right font-bold text-accent">{record.value}</span>
                  <span className="text-right text-text-secondary text-[10px]">{displaySeasonYear(record.season)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* --- WICKETS BY AGE (U21-44) TABLE --- */}
      {(category === "all" || category === "age_debut") && (
        <div className="mb-8 rounded-lg border border-border bg-bg p-4 overflow-hidden">
          <div className="mb-3 border-b border-border/40 pb-2">
            <h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">Most Wickets in a Single Season by Age</h3>
            <p className="font-space-mono text-[9px] text-text-secondary">Record wicket totals taken by bowlers at each age from U21 to 44</p>
          </div>
          <div className="space-y-1 font-space-mono text-[11px] overflow-hidden">
            <div className="grid grid-cols-[50px_1.5fr_80px_60px] text-[9px] font-bold text-text-secondary uppercase border-b border-border pb-1 mb-1 whitespace-nowrap">
              <span>Age</span>
              <span>Bowler</span>
              <span className="text-right">Wickets</span>
              <span className="text-right">Season</span>
            </div>
            {wicketsByAge.map((record) => {
              const ageToken = record.id.split('-').pop();
              const ageLabel = ageToken === "20" ? "U21" : `${ageToken} y/o`;
              return (
                <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[50px_1.5fr_80px_60px] items-center py-1 px-1 rounded hover:bg-surface/5 whitespace-nowrap overflow-hidden text-ellipsis">
                  <span className="font-anton text-[11px] text-accent">{ageLabel}</span>
                  <span className="truncate font-bold text-text-primary">{record.holder}</span>
                  <span className="text-right font-bold text-accent">{record.value}</span>
                  <span className="text-right text-text-secondary text-[10px]">{displaySeasonYear(record.season)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}


      {/* --- MILESTONE SPEED RECORDS --- */}
      {(category === "all" || category === "milestones") && (
        <div className="space-y-6 mb-8">
          <div className="grid gap-6 md:grid-cols-1">
            {/* Fastest to Wickets */}
            <div className="rounded-lg border border-border bg-bg p-4 overflow-hidden">
              <div className="mb-3 border-b border-border/40 pb-2">
                <h3 className="font-anton text-xs uppercase tracking-wider text-text-primary">Fastest to Wicket Milestones</h3>
                <p className="font-space-mono text-[9px] text-text-secondary">Fewest matches to reach wickets in a season</p>
              </div>
              <div className="space-y-1 font-space-mono text-[11px] overflow-hidden">
                <div className="grid grid-cols-[80px_1fr_60px_50px] text-[9px] font-bold text-text-secondary uppercase border-b border-border pb-1 mb-1 whitespace-nowrap">
                  <span>Milestone</span>
                  <span>Bowler</span>
                  <span className="text-right">Matches</span>
                  <span className="text-right text-ellipsis overflow-hidden">Season</span>
                </div>
                {fastestWickets.map((record) => (
                  <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[80px_1fr_60px_50px] items-center py-1 px-1 rounded hover:bg-surface/5 whitespace-nowrap overflow-hidden text-ellipsis">
                    <span className="font-bold text-accent truncate">{record.id.split('-')[1]} Wkts</span>
                    <span className="truncate text-text-primary">{record.holder}</span>
                    <span className="text-right font-bold text-text-primary">{record.value}</span>
                    <span className="text-right text-text-secondary text-[10px] truncate">{displaySeasonYear(record.season)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {/* Fastest Season Runs by Balls */}
            <div className="rounded-lg border border-border bg-bg p-4 overflow-hidden">
              <div className="mb-3 border-b border-border/40 pb-2">
                <h3 className="font-anton text-xs uppercase tracking-wider text-text-primary">Fastest to Season Runs (Balls)</h3>
                <p className="font-space-mono text-[9px] text-text-secondary">Fewest deliveries faced to reach milestones</p>
              </div>
              <div className="space-y-1 font-space-mono text-[11px] overflow-hidden">
                <div className="grid grid-cols-[80px_1fr_60px_50px] text-[9px] font-bold text-text-secondary uppercase border-b border-border pb-1 mb-1 whitespace-nowrap">
                  <span>Milestone</span>
                  <span>Batsman</span>
                  <span className="text-right">Balls</span>
                  <span className="text-right">Season</span>
                </div>
                {fastestSeasonRunsBalls.map((record) => (
                  <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[80px_1fr_60px_50px] items-center py-1 px-1 rounded hover:bg-surface/5 whitespace-nowrap overflow-hidden text-ellipsis">
                    <span className="font-bold text-accent truncate">{record.id.split('-')[1]} Runs</span>
                    <span className="truncate text-text-primary">{record.holder}</span>
                    <span className="text-right font-bold text-text-primary">{record.value}</span>
                    <span className="text-right text-text-secondary text-[10px] truncate">{displaySeasonYear(record.season)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Fastest Season Runs by Innings */}
            <div className="rounded-lg border border-border bg-bg p-4 overflow-hidden">
              <div className="mb-3 border-b border-border/40 pb-2">
                <h3 className="font-anton text-xs uppercase tracking-wider text-text-primary">Fastest to Season Runs (Innings)</h3>
                <p className="font-space-mono text-[9px] text-text-secondary">Fewest innings played to reach milestones</p>
              </div>
              <div className="space-y-1 font-space-mono text-[11px] overflow-hidden">
                <div className="grid grid-cols-[80px_1fr_60px_50px] text-[9px] font-bold text-text-secondary uppercase border-b border-border pb-1 mb-1 whitespace-nowrap">
                  <span>Milestone</span>
                  <span>Batsman</span>
                  <span className="text-right">Innings</span>
                  <span className="text-right">Season</span>
                </div>
                {fastestSeasonRunsInnings.map((record) => (
                  <div key={record.id} data-record-origin={recordOrigin(record)} className="grid grid-cols-[80px_1fr_60px_50px] items-center py-1 px-1 rounded hover:bg-surface/5 whitespace-nowrap overflow-hidden text-ellipsis">
                    <span className="font-bold text-accent truncate">{record.id.split('-')[1]} Runs</span>
                    <span className="truncate text-text-primary">{record.holder}</span>
                    <span className="text-right font-bold text-text-primary">{record.value}</span>
                    <span className="text-right text-text-secondary text-[10px] truncate">{displaySeasonYear(record.season)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {(category === "all" || category === "career") && (
        <div className="mb-8 grid gap-6 md:grid-cols-2">
          <RankedRecordTable title="Career Six-Hitting Leaders" description="The top five career six totals" records={rankedFamily("career-sixes-")} />
          <RankedRecordTable title="Career Century Leaders" description="The top five career century totals" records={rankedFamily("career-centuries-")} />
          <RankedRecordTable title="Career Fifty-Plus Leaders" description="The top five career fifty-plus totals" records={rankedFamily("career-fifties-")} />
          <RankedRecordTable title="Player of the Match Leaders" description="The top five career award totals" records={rankedFamily("career-potm-")} />
        </div>
      )}

      {(category === "all" || category === "fielding") && (
        <div className="mb-8">
          <RankedRecordTable title="Career Stumping Leaders" description="The top five wicketkeepers by IPL stumpings" records={rankedFamily("career-stumpings-")} />
        </div>
      )}

      {/* Team Records Grouped Sections */}
      {(category === "all" || category === "team") && (
        <>
          {teamGameRecords.length > 0 && (
            <div className="mb-8">
              <div className="mb-4 border-b border-border/40 pb-2">
                <h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">Team Game Records (Match-Specific)</h3>
                <p className="font-space-mono text-[9px] text-text-secondary">Single match records and peak game-level statistics</p>
              </div>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {teamGameRecords.map((record) => (
                  <article key={record.id} data-record-origin={recordOrigin(record)} className="flex min-h-[13rem] flex-col overflow-hidden rounded-xl border border-border bg-surface p-4 shadow-sm transition-colors hover:border-accent/60">
                    <p className="order-1 font-space-mono text-[8px] font-bold uppercase tracking-[0.16em] text-text-secondary">
                      {labels[record.category]}
                    </p>
                    <h2 className="order-3 mt-3 text-[13px] font-semibold leading-5 text-text-primary">{record.title}</h2>
                    <p className="order-2 mt-3 font-anton text-3xl leading-none text-accent [overflow-wrap:anywhere]">{record.value}</p>
                    <div className="order-4 mt-auto border-t border-border/60 pt-3 text-xs text-text-secondary">
                      <div className="flex items-center justify-between gap-3"><span className="min-w-0 truncate font-semibold text-text-primary">{record.holder}</span><span className="shrink-0 font-space-mono text-[9px]">{displaySeasonYear(record.season)}</span></div>
                      {record.notes && <p className="mt-1 truncate text-[10px]">{displayRecordContext(record.notes)}</p>}
                    </div>
                    <p className={`order-5 mt-2 text-[9px] ${record.verified ? "text-success" : "text-warning"}`}>
                      {record.verified ? "Verified record" : "Requires source verification"}
                      {record.source ? ` · ${record.source}` : ""}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          )}

          {teamSeasonalRecords.length > 0 && (
            <div className="mb-8">
              <div className="mb-4 border-b border-border/40 pb-2">
                <h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">Team Seasonal & Tournament Records</h3>
                <p className="font-space-mono text-[9px] text-text-secondary">Season-long performance benchmarks and tournament milestones</p>
              </div>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {teamSeasonalRecords.map((record) => (
                  <article key={record.id} data-record-origin={recordOrigin(record)} className="flex min-h-[13rem] flex-col overflow-hidden rounded-xl border border-border bg-surface p-4 shadow-sm transition-colors hover:border-accent/60">
                    <p className="order-1 font-space-mono text-[8px] font-bold uppercase tracking-[0.16em] text-text-secondary">
                      {labels[record.category]}
                    </p>
                    <h2 className="order-3 mt-3 text-[13px] font-semibold leading-5 text-text-primary">{record.title}</h2>
                    <p className="order-2 mt-3 font-anton text-3xl leading-none text-accent [overflow-wrap:anywhere]">{record.value}</p>
                    <div className="order-4 mt-auto border-t border-border/60 pt-3 text-xs text-text-secondary">
                      <div className="flex items-center justify-between gap-3"><span className="min-w-0 truncate font-semibold text-text-primary">{record.holder}</span><span className="shrink-0 font-space-mono text-[9px]">{displaySeasonYear(record.season)}</span></div>
                      {record.notes && <p className="mt-1 truncate text-[10px]">{displayRecordContext(record.notes)}</p>}
                    </div>
                    <p className={`order-5 mt-2 text-[9px] ${record.verified ? "text-success" : "text-warning"}`}>
                      {record.verified ? "Verified record" : "Requires source verification"}
                      {record.source ? ` · ${record.source}` : ""}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Grid of Other Individual Cards (Non-Team) */}
      {category !== "recently_broken" && nonTeamRecords.length > 0 && (
        <div className="mb-8">
          {category === "all" ? (
            <div className="mb-4 border-b border-border/40 pb-2">
              <h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">Other Individual Records</h3>
              <p className="font-space-mono text-[9px] text-text-secondary">General player milestones and specialist records</p>
            </div>
          ) : <div className="mb-4 border-b border-border/40 pb-2"><h3 className="font-anton text-sm uppercase tracking-wider text-text-primary">{recordSections.find((section) => section.id === category)?.label} records</h3><p className="font-space-mono text-[9px] text-text-secondary">{recordSections.find((section) => section.id === category)?.description}</p></div>}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {nonTeamRecords.map((record) => (
              <article key={record.id} data-record-origin={recordOrigin(record)} className="flex min-h-[13rem] flex-col overflow-hidden rounded-xl border border-border bg-surface p-4 shadow-sm transition-colors hover:border-accent/60">
                <p className="order-1 font-space-mono text-[8px] font-bold uppercase tracking-[0.16em] text-text-secondary">
                  {labels[record.category]}
                </p>
                <h2 className="order-3 mt-3 text-[13px] font-semibold leading-5 text-text-primary">{record.title}</h2>
                <p className="order-2 mt-3 font-anton text-3xl leading-none text-accent [overflow-wrap:anywhere]">{record.value}</p>
                <div className="order-4 mt-auto border-t border-border/60 pt-3 text-xs text-text-secondary">
                  <div className="flex items-center justify-between gap-3"><span className="min-w-0 truncate font-semibold text-text-primary">{record.holder}</span><span className="shrink-0 font-space-mono text-[9px]">{displaySeasonYear(record.season)}</span></div>
                  {record.notes && <p className="mt-1 truncate text-[10px]">{displayRecordContext(record.notes)}</p>}
                </div>
                <p className={`order-5 mt-2 text-[9px] ${record.verified ? "text-success" : "text-warning"}`}>
                  {record.verified ? "Verified record" : "Requires source verification"}
                  {record.source ? ` · ${record.source}` : ""}
                </p>
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
