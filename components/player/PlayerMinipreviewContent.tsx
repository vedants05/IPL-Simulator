"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import PlayerFormTile, { type FormMatch } from "@/components/player/PlayerFormTile";
import type { TeamLeadershipContinuity } from "@/lib/logic/captaincy";
import { buildPlayerAnalysisTotals, emptyPlayerAnalysisTotals, type PlayerAnalysisFixture } from "@/lib/logic/playerAnalysisMetrics";
import type { Player, Team } from "@/lib/types";
import { formatDisplayDate } from "@/lib/logic/displayDate";
import { formatTopSevenBattingPositions } from "@/lib/logic/playerBattingPositions";
import { classifyBowlingUsage } from "@/lib/logic/playerBowlingUsage";
import { getPlayerCareerStage, type CareerStageSeason } from "@/lib/logic/playerCareerStage";
import { getInternationalCareerStatus } from "@/lib/logic/internationalCareerStatus";
import { buildInternationalSelectionPerformance } from "@/lib/logic/internationalSelectionPerformance";
import type { InternationalCareerState } from "@/lib/logic/international";
import { evaluateCareerHallOfFame } from "@/lib/logic/hallOfFame";
import { getClubFigures } from "@/lib/data/clubFigures";
import { hallOfFameStanding, clubLegacyStanding } from "@/lib/logic/playerProfileLabels";
import { useGameStore } from "@/lib/store/gameStore";
import { formatPrice } from "@/lib/logic/auctionRules";
import { playerFaceRecipe } from "@/lib/logic/regenFace";

const PlayerPortrait = dynamic(() => import("@/components/shared/RegenFacePortrait"), { ssr: false });

export type MinipreviewFixture = PlayerAnalysisFixture & { matchNumber?: number };

export default function PlayerMinipreviewContent({ player, players, team, teams, leadership, season, fixtures, internationalCareer, anchor, onClose, zIndex }: {
  player: Player;
  players: Record<string, Player>;
  internationalCareer: InternationalCareerState | null;
  team?: Team;
  teams: Record<string, Team>;
  leadership?: TeamLeadershipContinuity;
  season: number;
  fixtures: MinipreviewFixture[];
  anchor: DOMRect;
  onClose: () => void;
  zIndex?: number;
}) {
  const dialogRef = useRef<HTMLElement>(null);
  const retiredPlayers = useGameStore((state) => state.retiredPlayerSnapshots);
  const leagueHistory = useGameStore((state) => state.simulatedLeagueHistory);
  const clubProgression = useGameStore((state) => state.clubFigureProgression);
  const clubOverrides = useGameStore((state) => state.clubFigureTierOverrides);
  const history = [...player.iplHistory].sort((a, b) => Number(b.season) - Number(a.season));
  const legacyTeam = team ?? teams[history.find((entry) => teams[entry.teamId])?.teamId ?? ""];
  const hallOfFame = useMemo(() => evaluateCareerHallOfFame(players, retiredPlayers, leagueHistory)
    .find((entry) => entry.playerId === player.id), [players, retiredPlayers, leagueHistory, player.id]);
  const clubFigure = useMemo(() => legacyTeam ? getClubFigures(legacyTeam.id, players, clubOverrides, clubProgression, retiredPlayers)
    .find((entry) => entry.playerId === player.id) : undefined, [legacyTeam?.id, players, clubOverrides, clubProgression, retiredPlayers, player.id]);
  const detailRowRef = useRef<HTMLDivElement>(null);
  const detailContentRef = useRef<HTMLDivElement>(null);
  const [detailScale, setDetailScale] = useState(1);
  useLayoutEffect(() => {
    const row = detailRowRef.current;
    const content = detailContentRef.current;
    if (!row || !content) return;
    const fit = () => setDetailScale(Math.min(1, row.clientWidth / Math.max(1, content.scrollWidth)));
    const observer = new ResizeObserver(fit);
    observer.observe(row);
    observer.observe(content);
    fit();
    return () => observer.disconnect();
  }, [player]);
  const [position, setPosition] = useState({ left: 12, top: 12, scale: 1, ready: false });
  useLayoutEffect(() => {
    const card = dialogRef.current;
    if (!card) return;
    const place = () => {
      const scale = Math.min(1, (window.innerWidth - 24) / card.offsetWidth, (window.innerHeight - 24) / card.offsetHeight);
      const width = card.offsetWidth * scale;
      const height = card.offsetHeight * scale;
      const below = anchor.bottom + 8;
      const top = below + height <= window.innerHeight - 12 ? below : Math.max(12, Math.min(anchor.top - height - 8, window.innerHeight - height - 12));
      setPosition({ left: Math.max(12, Math.min(anchor.right + 8, window.innerWidth - width - 12)), top, scale, ready: true });
    };
    const observer = new ResizeObserver(place);
    observer.observe(card);
    place();
    return () => observer.disconnect();
  }, [anchor]);
  useEffect(() => {
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", dismiss);
    window.addEventListener("resize", onClose);
    window.addEventListener("scroll", onClose, true);
    return () => {
      document.removeEventListener("keydown", dismiss);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("scroll", onClose, true);
    };
  }, [onClose]);
  const seasonFixtures = fixtures.filter((fixture) => fixture.played && (!fixture.date || Number(fixture.date.slice(0, 4)) === season));
  const totals = buildPlayerAnalysisTotals(seasonFixtures, { [player.id]: player })[player.id] ?? emptyPlayerAnalysisTotals();
  const recentForm: FormMatch[] = seasonFixtures.flatMap((fixture) => {
    const innings = fixture.simulation?.innings ?? (fixture.scorecard ? [fixture.scorecard.inningsA, fixture.scorecard.inningsB] : []);
    const batting = innings.flatMap((entry) => entry.batting).find((entry) => entry.id === player.id);
    const bowling = innings.flatMap((entry) => entry.bowling).find((entry) => entry.id === player.id);
    const lineupTeam = Object.entries(fixture.simulation?.lineups ?? {}).find(([, lineup]) => lineup.startingXI?.includes(player.id) || lineup.finalXI?.includes(player.id))?.[0];
    if (!batting && !bowling && !lineupTeam) return [];
    const playerTeam = lineupTeam ?? player.currentTeamId;
    const opponentId = fixture.teamA === playerTeam ? fixture.teamB : fixture.teamA;
    const didNotBat = !batting || batting.dismissal === "did not bat" || (!(batting.balls ?? 0) && !(batting.runs ?? 0) && (!batting.dismissal || batting.dismissal === "not out"));
    return [{
      id: fixture.id, matchNumber: fixture.matchNumber, date: fixture.date,
      opponent: opponentId ? teams[opponentId]?.shortName ?? opponentId : "Match",
      runs: didNotBat ? undefined : batting?.runs, balls: batting?.balls, didNotBat,
      notOut: Boolean(batting && ("notOut" in batting ? batting.notOut : batting.dismissal === "not out")),
      wickets: bowling?.wickets, conceded: bowling?.runsConceded, bowled: (bowling?.overs ?? 0) > 0,
    }];
  }).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || (b.matchNumber ?? 0) - (a.matchNumber ?? 0));
  const appointment = leadership?.captainId === player.id ? "Captain" : leadership?.viceCaptainId === player.id ? "Vice-captain" : team ? "Squad member" : "";
  const seasonStats = [
    ["Matches", totals.matches], ["Runs", totals.runs],
    ["Average", totals.dismissals ? (totals.runs / totals.dismissals).toFixed(1) : "—"],
    ["Strike rate", totals.balls ? (totals.runs / totals.balls * 100).toFixed(1) : "—"],
    ["Wickets", totals.wickets], ["Economy", totals.bowlBalls ? (totals.conceded / totals.bowlBalls * 6).toFixed(2) : "—"],
  ];
  const careerStats = [
    ["Matches", player.iplStats?.matches ?? 0], ["Runs", player.iplStats?.runs ?? 0],
    ["Average", player.iplStats?.battingAverage?.toFixed(1) ?? "—"],
    ["Strike rate", player.iplStats?.strikeRate?.toFixed(1) ?? "—"],
    ["Wickets", player.iplStats?.wickets ?? 0], ["Economy", player.iplStats?.economy?.toFixed(2) ?? "—"],
  ];
  const statRows = [{ label: String(season), values: seasonStats }, { label: "Career", values: careerStats }];
  const usage = player.bowlingUsage ?? classifyBowlingUsage(player);
  const usageLabel = { frontline: "Frontline", regular: "Regular", part_time: "Part-time", emergency: "Emergency", does_not_bowl: "Does Not Bowl" }[usage];
  const bowlingStyle = player.bowlingStyle === "Pacer"
    ? (player.paceSpeedBand ? { express: "Express Fast (150+ km/h)", fast: "Fast (140–150 km/h)", fast_medium: "Fast-Medium (130–140 km/h)", medium: "Medium (<130 km/h)" }[player.paceSpeedBand] : "Pacer")
    : (player.spinStyle ? { off_spin: "Off-spin", leg_spin: "Leg-spin", left_arm_orthodox: "Orthodox", left_arm_wrist_spin: "Wrist-spin", mystery_spin: "Mystery Spin" }[player.spinStyle] : player.bowlingStyle);
  const ratings = [
    { label: "BAT", current: player.currentBatting, potential: player.potentialBatting },
    { label: "BOWL", current: player.currentBowling, potential: player.potentialBowling },
  ] as const;
  const visibleRatings = usage === "does_not_bowl" ? ratings.slice(0, 1) : ratings;
  const careerSeasons = new Map<number, CareerStageSeason>();
  player.iplHistory.forEach((entry) => {
    if (!entry.seasonStats || Number(entry.season) === season) return;
    const year = Number(entry.season);
    const prior = careerSeasons.get(year) ?? { season: year, matches: 0, runs: 0, wickets: 0 };
    careerSeasons.set(year, {
      season: year, matches: prior.matches + entry.seasonStats.matches,
      runs: prior.runs + entry.seasonStats.runs, wickets: prior.wickets + entry.seasonStats.wickets,
    });
  });
  careerSeasons.set(season, { season, matches: totals.matches, runs: totals.runs, wickets: totals.wickets });
  const performance = useMemo(() => buildInternationalSelectionPerformance(fixtures, season), [fixtures, season]);
  const clubHistory = history.filter((entry) => entry.teamId === legacyTeam?.id);
  const clubProgress = Object.values(clubProgression).find((entry) => entry.teamId === legacyTeam?.id && entry.playerId === player.id);
  const clubPoints = clubFigure?.legacyPoints ?? clubProgress?.points ?? 0;
  const clubTier = clubFigure?.tier ?? clubProgress?.tier ?? null;
  const currentClub = Boolean(legacyTeam && player.currentTeamId === legacyTeam.id);
  const noAppearances = clubHistory.length > 0 && clubHistory.every((entry) => entry.seasonStats && entry.seasonStats.matches === 0);
  const otherClubIndex = history.findIndex((entry) => entry.teamId !== legacyTeam?.id && entry.teamId !== "UNSOLD");
  const returned = currentClub && otherClubIndex >= 0 && history.slice(otherClubIndex + 1).some((entry) => entry.teamId === legacyTeam?.id);
  const statuses = [
    { label: "International career", value: getInternationalCareerStatus(player, internationalCareer, players, performance), color: "border-l-sky-500 bg-sky-500/10", text: "text-sky-700 dark:text-sky-400" },
    { label: "Career stage", value: getPlayerCareerStage(player, Array.from(careerSeasons.values())), color: "border-l-emerald-500 bg-emerald-500/10", text: "text-emerald-700 dark:text-emerald-400" },
    { label: hallOfFame?.inducted ? "IPL status · HOF inducted" : "IPL status", value: hallOfFameStanding(hallOfFame?.score ?? 0), color: "border-l-amber-500 bg-amber-500/10", text: "text-amber-700 dark:text-amber-400" },
    { label: legacyTeam ? `Club legacy · ${legacyTeam.shortName}` : "Club legacy", value: legacyTeam ? clubLegacyStanding(clubPoints, clubTier, currentClub, returned, noAppearances) : "No Club Yet", color: "border-l-accent bg-accent/10", text: "text-accent" },
  ];
  const teamHistory = player.iplHistory
    .filter((entry) => Number(entry.season) <= season && teams[entry.teamId])
    .slice().sort((a, b) => Number(b.season) - Number(a.season)).slice(0, 4);
  const careerRecords = [
    ["High score", player.iplStats?.highScore ?? "—"],
    ["Best bowling", player.iplStats?.bestBowlingFigures ?? "—"],
    ["50s / 100s", `${player.iplStats?.fifties ?? 0} / ${player.iplStats?.hundreds ?? 0}`],
  ];
  const portrait = playerFaceRecipe(player);
  return createPortal(
    <section
      ref={dialogRef}
      role="dialog"
      aria-label={`Player preview for ${player.name}`}
      style={{ left: position.left, top: position.top, transform: `scale(${position.scale})`, visibility: position.ready ? "visible" : "hidden", zIndex }}
      className="pointer-events-none fixed z-[130] flex w-[720px] origin-top-left flex-col rounded-lg border-2 border-border bg-surface text-text-primary shadow-2xl"
    >
        <header className="relative shrink-0 rounded-t-lg border-b-2 border-border bg-surface px-3 py-2">
          <div className="flex items-stretch gap-3">
            {portrait && <div className="size-16 shrink-0 self-center overflow-hidden rounded border border-border">
              <PlayerPortrait recipe={portrait} age={player.age} playerId={player.id} />
            </div>}
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 font-space-mono text-[9px] font-bold uppercase text-text-secondary">
                <span>{player.role} ·</span>
                <span className="rounded-[2px] px-1 py-0.5 text-[9px] leading-none" style={{ backgroundColor: team?.primaryColor ?? "var(--accent)", color: team?.secondaryColor ?? "var(--text-primary)" }}>{team?.shortName ?? "Unsold"}</span>
                <span className="text-accent">{appointment}</span>
              </div>
              <div className="mt-1 flex items-center gap-3">
                <h2 className="min-w-0 shrink break-words font-anton text-[29px] uppercase leading-none">{player.name}</h2>
                <div className="min-w-0 max-w-[48%] space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 font-space-mono text-[9px] font-bold uppercase leading-tight text-text-secondary">
                    <span>{player.country || player.nationality}{player.state ? ` (${player.state})` : ""}</span>
                    {player.nationality === "Overseas" && <span className="rounded-[2px] px-1 text-[8px]" style={{ backgroundColor: team?.primaryColor ?? "var(--accent)", color: team?.secondaryColor ?? "var(--text-primary)" }}>OS</span>}
                    <span className={`rounded-[2px] border px-1 text-[8px] ${player.isCapped ? "border-blue-500/50 bg-blue-500/10 text-blue-600 dark:text-blue-400" : "border-border text-text-secondary"}`}>{player.isCapped ? "Capped" : "Uncapped"}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 font-space-mono text-[9px] font-bold uppercase leading-tight text-text-secondary">
                    <span>Age {player.age}{player.dateOfBirth ? ` · ${formatDisplayDate(player.dateOfBirth)}` : ""}</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="flex shrink-0 items-stretch">
              {visibleRatings.map(({ label, current, potential }) => (
                <div key={label} className="flex min-w-[82px] flex-col justify-center border-l border-border/70 pl-2 pr-1">
                  <div><div className="flex items-start gap-1"><span className="font-anton text-[38px] leading-none">{current}</span><span className="pt-0.5 text-text-secondary"><span className="block font-space-mono text-[7px] font-bold leading-none">PA</span><span className="font-anton text-[16px] leading-none">{potential}</span></span></div><span className="font-anton text-[12px] leading-none text-text-secondary">{label}</span></div>
                </div>
              ))}
            </div>
          </div>
          <div ref={detailRowRef} className="mt-2 overflow-hidden">
          <div ref={detailContentRef} className="flex w-max flex-nowrap gap-x-3 whitespace-nowrap font-space-mono text-[8px] leading-tight" style={{ transform: `scaleX(${detailScale})`, transformOrigin: "left center" }}>
            <span><span className="uppercase text-text-secondary">Batting</span> <strong>{player.battingStyle}</strong></span>
            <span><span className="uppercase text-text-secondary">Bats at</span> <strong>{formatTopSevenBattingPositions(player)}</strong></span>
            {usage !== "does_not_bowl" && player.bowlingStyle && <span><span className="uppercase text-text-secondary">Bowling</span> <strong>{player.bowlingHand === "Left-hand" ? "Left-arm" : "Right-arm"} {bowlingStyle}</strong></span>}
            <span><span className="uppercase text-text-secondary">Bowling usage</span> <strong>{usageLabel}</strong></span>
          </div>
          </div>
        </header>
        <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] grid-rows-[minmax(150px,auto)_auto] gap-1 p-1">
          <div className="min-w-0 border-t-2 border-sky-500 bg-sky-500/5">
            <PlayerFormTile matches={recentForm} role={player.role} expandable={false} />
          </div>
          <section aria-label="Player status" className="grid min-w-0 grid-rows-4 gap-1 rounded border border-border bg-bg p-1">
            {statuses.map(({ label, value, color, text }) => <div key={label} className={`flex min-w-0 flex-col justify-center border-l-[3px] px-2 py-1 ${color}`}>
              <h3 className="text-[8px] font-bold uppercase leading-tight tracking-wide text-text-secondary">{label}</h3>
              <p className={`mt-0.5 break-words font-barlow-condensed text-[17px] font-bold leading-none ${text}`}>{value}</p>
            </div>)}
          </section>
          <section className="flex min-w-0 flex-col rounded border border-border border-t-2 border-t-amber-500 bg-amber-500/5 px-2 py-1.5">
            <table className="w-full table-fixed text-right text-[10px] leading-tight">
              <caption className="mb-1 text-left text-xs font-bold uppercase text-amber-700 dark:text-amber-400">IPL statistics</caption>
              <thead><tr className="text-[9px] text-text-secondary"><th className="w-[45px] py-1 text-left font-normal">Period</th>{seasonStats.map(([label]) => <th key={label} className="py-1 font-normal">{label}</th>)}</tr></thead>
              <tbody>
                {statRows.map(({ label, values }) => (
                  <tr key={label} className="border-t border-amber-500/20">
                    <th className="py-1.5 text-left font-semibold text-text-secondary">{label}</th>
                    {values.map(([key, value]) => <td key={key} className="py-1.5 font-bold text-text-primary">{value}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="mt-auto grid grid-cols-3 gap-2 border-t border-amber-500/25 pt-1.5">{careerRecords.map(([label, value]) => <div key={label}>
              <dt className="text-[9px] uppercase text-text-secondary">{label}</dt>
              <dd className="text-xs font-bold text-text-primary">{value}</dd>
            </div>)}</dl>
          </section>
          <section className="flex min-w-0 flex-col rounded border border-border border-t-2 border-t-teal-500 bg-teal-500/5 p-2">
            <h3 className="border-b border-teal-500/25 pb-1 text-xs font-bold uppercase text-teal-700 dark:text-teal-400">Team history</h3>
            <div className="flex flex-1 flex-col justify-evenly gap-1 pt-1">
              {teamHistory.length ? teamHistory.map((entry, index) => <div key={`${entry.season}-${entry.teamId}-${index}`} className="flex items-center gap-1.5 text-[10px]">
                <span className="w-7 shrink-0 text-text-secondary">{entry.season}</span>
                <span className="rounded-[2px] px-1 text-[9px] font-bold" title={teams[entry.teamId].name} style={{ backgroundColor: teams[entry.teamId].primaryColor, color: teams[entry.teamId].secondaryColor }}>{teams[entry.teamId].shortName}</span>
                <span className="ml-auto whitespace-nowrap font-semibold text-text-primary">{entry.price > 0 ? formatPrice(entry.price) : "—"}</span>
              </div>) : <p className="text-[10px] text-text-secondary">No IPL contracts recorded.</p>}
            </div>
          </section>
        </div>
    </section>,
    document.body,
  );
}
