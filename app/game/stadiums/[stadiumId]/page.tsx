"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import IndiaMap from "@svg-maps/india";
import { useSearchParams } from "next/navigation";
import { Activity, ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, MapPin, Target, Trophy } from "lucide-react";
import { readStadiumProfileLayout, type StadiumProfileLayout } from "@/components/club/stadiums/profileLayout";
import { hasStadiumPlanDefinition } from "@/components/club/stadiums/definitions";
import StadiumProfileLoading from "@/components/team/StadiumProfileLoading";
import StadiumPlan from "@/components/team/StadiumPlan";
import PitchSurfaceVisual from "@/components/club/PitchSurfaceVisual";
import { HOME_STADIUMS, type CuratorPitch } from "@/lib/data/pitchCurator";
import { buildCatalogueCuratorPitch, getCatalogueStadiumMetadata, getCatalogueTeamTheme } from "@/lib/data/catalogueStadiumMetadata";
import { INTERNATIONAL_TEAMS } from "@/lib/logic/international";
import { NationalTeamFlag } from "@/components/shared/NationalTeamFlag";
import { SMAT_TEAMS } from "@/lib/logic/smat";
import { internationalMatchVenues } from "@/lib/data/internationalVenues";
import { smatMatchVenues } from "@/lib/data/smatVenues";
import { useCatalogueStadiumFixtures } from "@/components/team/useCatalogueStadiumFixtures";
import { stadiumHomeTeams } from "@/lib/data/stadiumHomeTeams";
import { stadiumCoordinates } from "@/lib/data/stadiumCoordinates";
import { cityPlace, countryPlace, geographicPoint, isolatedCountryMap, worldShapes, worldView } from "@/components/world-search/geography";
import { HISTORICAL_LEAGUE_HISTORY } from "@/lib/data/leagueHistory";
import { readCareerSnapshot, parseCareerSnapshot } from "@/lib/logic/careerSnapshotStorage";
import { formatLongDisplayDate } from "@/lib/logic/displayDate";
import { PLAYOFF_TBD_TEAM_ID } from "@/lib/logic/leagueSchedule";
import { buildPitchMatchStats, buildVenuePitchMatchStats } from "@/lib/logic/pitchMatchStats";
import { collectStadiumFixtures, stadiumConditionsStats, stadiumRecentFirstInnings, stadiumRecords, stadiumWinTotals, type StadiumFixture } from "@/lib/logic/stadiumProfile";
import { resolveScheduledStadium } from "@/lib/logic/stadiumLinks";
import { getCachedTeamProfileCareer } from "@/lib/logic/teamProfileCareerCache";
import { compactMatchSimulation, loadMatchSimulations } from "@/lib/logic/matchSimulationStorage";
import { venueDewTendency, venueRainProbability, type MatchSimulationRecord } from "@/lib/logic/matchSimulation";
import { useGameStore } from "@/lib/store/gameStore";

const StadiumViewer = dynamic(() => import("@/components/team/StadiumProfileViewer"), {
  ssr: false, loading: () => <p role="status" className="p-4">Loading stadium plan…</p>,
});
const Scorecard = dynamic(() => import("@/components/match/MatchScorecardModal"), { ssr: false });

const tabs = [
  ["overview", "Overview"], ["view", "View Stadium"], ["pitches", "Pitches & Conditions"],
  ["fixtures", "Fixtures & Results"], ["records", "Stats & Records"],
] as const;
const emptyFixtures: StadiumFixture[] = [];
const indiaMapShapes = (IndiaMap.locations as typeof worldShapes).filter(region => region.id !== "an");
const number = (value: number) => value.toLocaleString("en-GB");
const dateLabel = (date?: string) => (date && formatLongDisplayDate(new Date(`${date.slice(0, 10)}T12:00:00`))) || "TBC";

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="min-w-0 border border-border bg-surface p-3">
      <h2 className="mb-2 border-b border-border/40 pb-1 font-anton text-lg uppercase">{title}</h2>
      {children}
    </section>
  );
}

function Figures({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
      {rows.map(([label, value]) => (
        <div key={label} className="border-b border-border/20 pb-1.5">
          <dt className="font-space-mono text-[10px] uppercase text-text-secondary">{label}</dt>
          <dd className="mt-0.5 font-barlow font-bold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function StadiumProfilePage({ params }: { params: { stadiumId: string } }) {
  return <StadiumProfile key={params.stadiumId} stadiumId={params.stadiumId} />;
}

function StadiumProfile({ stadiumId }: { stadiumId: string }) {
  const query = useSearchParams();
  const section = query.get("section");
  const tab = tabs.find(([id]) => id === section)?.[0] ?? "overview";
  const iplStadium = HOME_STADIUMS.find(venue => venue.id === stadiumId);
  const catalogueVenue = internationalMatchVenues.venue(stadiumId) ?? smatMatchVenues.venue(stadiumId);
  const stadium = iplStadium ?? catalogueVenue;
  const teamId = iplStadium?.teamId;
  const returnTo = query.get("returnTo");
  const back = returnTo && /^\/game(?:\/|\?|$)/.test(returnTo) && !returnTo.includes("\\")
    ? returnTo : teamId ? `/game/teams/${teamId}` : "/game/world-search";
  const saveId = useGameStore(state => state.saveId);
  const userTeamId = useGameStore(state => state.userTeamId);
  const season = useGameStore(state => state.currentSeason);
  const fixtureSeed = useGameStore(state => state.fixtureSeed);
  const date = useGameStore(state => state.currentDate);
  const teams = useGameStore(state => state.teams);
  const players = useGameStore(state => state.players);
  const retired = useGameStore(state => state.retiredPlayerSnapshots);
  const archives = useGameStore(state => state.careerSeasonArchives);
  const leagueHistory = useGameStore(state => state.simulatedLeagueHistory);
  const customPitches = useGameStore(state => teamId ? state.customPitchesByTeam[teamId] : undefined);
  const pitchProject = useGameStore(state => teamId ? state.pitchProjectsByTeam[teamId] : undefined);
  const selectedPitchId = useGameStore(state => teamId ? state.homePitchSelections[teamId] : undefined);
  const pitchPreparations = useGameStore(state => state.pitchPreparations);
  const dimensions = useGameStore(state => teamId ? state.homeBoundaryDimensions[teamId] : undefined);
  const [loaded, setLoaded] = useState<{ key: string; fixtures: StadiumFixture[]; layout: StadiumProfileLayout | null }>();
  const [fixturesYear, setFixturesYear] = useState<number>();
  const [recordsYear, setRecordsYear] = useState<number>();
  const [scorecard, setScorecard] = useState<StadiumFixture>();
  const [pitchIndex, setPitchIndex] = useState(0);
  const fixtureTileRef = useRef<HTMLElement>(null);
  const [fixtureCapacity, setFixtureCapacity] = useState(3);
  const key = `${saveId}:${userTeamId}:${season}:${stadium?.id}`;

  useEffect(() => {
    const tile = fixtureTileRef.current;
    if (!tile || tab !== "overview") return;
    const observer = new ResizeObserver(([entry]) => {
      setFixtureCapacity(Math.max(1, Math.floor((entry.contentRect.height - 32) / 26)));
    });
    observer.observe(tile);
    return () => observer.disconnect();
  }, [tab, loaded?.key, key]);

  useEffect(() => {
    if (!teamId || !userTeamId) return;
    const cached = getCachedTeamProfileCareer<{ fixtures: StadiumFixture[]; standings?: { teamId: string }[] }>(saveId, userTeamId);
    let fixtures = cached?.fixtures ?? emptyFixtures;
    let standings = cached?.standings;
    if (!cached) {
      try {
        const saved = readCareerSnapshot(localStorage, saveId, userTeamId);
        const parsed = saved ? parseCareerSnapshot(saved.serialized) : undefined;
        if (Array.isArray(parsed?.fixtures)) fixtures = parsed.fixtures;
        if (Array.isArray(parsed?.standings)) standings = parsed.standings;
      } catch (error) { console.error("Unable to load stadium fixtures:", error); }
    }
    const topFour = (standings ?? []).slice(0, 4).map(row => row.teamId);
    const previous = leagueHistory.find(entry => entry.season === season - 1)
      ?? HISTORICAL_LEAGUE_HISTORY.find(entry => entry.season === season - 1);
    const scheduled = fixtures.map(match => {
      if (match.played || !match.stage || match.stadiumId || topFour.length !== 4) return match;
      const { stadium: venue } = resolveScheduledStadium(match, season, topFour, previous);
      return venue ? { ...match, stadiumId: venue.id } : match;
    });
    setLoaded({ key, fixtures: scheduled, layout: readStadiumProfileLayout(saveId, teamId) });
  }, [key, leagueHistory, saveId, season, teamId, userTeamId]);

  const fixtures = loaded?.key === key ? loaded.fixtures : emptyFixtures;
  const catalogueMatches = useCatalogueStadiumFixtures(!teamId ? catalogueVenue?.id : undefined, saveId, userTeamId, fixtureSeed);
  const matches = useMemo(() => teamId
    ? collectStadiumFixtures(stadiumId, fixtures, archives, season) : catalogueMatches,
  [teamId, stadiumId, fixtures, archives, season, catalogueMatches]);
  const completed = useMemo(() => matches.filter(({ match }) => match.played), [matches]);
  const [phaseArchive, setPhaseArchive] = useState<{ key: string; simulations: Record<string, MatchSimulationRecord> }>();
  const phaseIds = useMemo(() => tab === "overview" ? completed.filter(row => row.season === season && !row.match.simulation?.innings?.[0]?.phaseRuns && !row.match.simulation?.innings?.[0]?.oversDetail?.length).slice(-10).map(row => row.match.id).join("|") : "", [tab, completed, season]);
  const phaseKey = `${userTeamId}:${season}:${fixtureSeed}:${phaseIds}`;
  useEffect(() => {
    if (!teamId || !userTeamId || !fixtureSeed || !phaseIds) return;
    let cancelled = false;
    void loadMatchSimulations(`${userTeamId}:${season}:${fixtureSeed}`, phaseIds.split("|"))
      .then(simulations => {
        if (cancelled) return;
        setPhaseArchive({ key: phaseKey, simulations: Object.fromEntries(Object.entries(simulations).map(([id, simulation]) => [id, compactMatchSimulation(simulation)])) });
      }).catch(error => console.error("Unable to load stadium innings details:", error));
    return () => { cancelled = true; };
  }, [teamId, userTeamId, season, fixtureSeed, phaseIds, phaseKey]);
  const pitchStats = useMemo(() => tab === "pitches"
    ? (iplStadium
      ? buildPitchMatchStats(fixtures, iplStadium.id, players, archives, season)
      : buildVenuePitchMatchStats(completed, stadiumId, players))
    : undefined, [tab, iplStadium, fixtures, players, archives, season, completed, stadiumId]);
  const recordMatches = useMemo(() => recordsYear && tab === "records"
    ? completed.filter(match => match.season === recordsYear) : completed, [completed, recordsYear, tab]);
  const records = useMemo(() => tab === "records"
    ? stadiumRecords(recordMatches, archives) : undefined, [tab, recordMatches, archives]);
  const overviewRecords = useMemo(() => tab === "overview" ? stadiumRecords(completed, archives) : undefined, [tab, completed, archives]);
  const groundStats = useMemo(() => tab === "records" ? stadiumConditionsStats(recordMatches, players) : undefined, [tab, recordMatches, players]);
  const overviewStats = useMemo(() => tab === "overview" ? stadiumRecentFirstInnings(completed.map(row => {
    const simulation = row.season === season && phaseArchive?.key === phaseKey ? phaseArchive.simulations[row.match.id] : undefined;
    return simulation ? { ...row, match: { ...row.match, simulation } } : row;
  }), players) : undefined, [tab, completed, players, phaseArchive, phaseKey, season]);
  const overviewWins = useMemo(() => tab === "overview" ? stadiumWinTotals(completed) : undefined, [tab, completed]);

  if (!stadium) return <div className="p-6"><p>Stadium unavailable.</p><Link href={back} className="underline">Back to game</Link></div>;
  if (teamId && userTeamId && loaded?.key !== key) return <StadiumProfileLoading />;

  const planId = teamId ?? (hasStadiumPlanDefinition(stadium.id) ? stadium.id : undefined);
  const host = teamId ? teams[teamId] : undefined;
  const homeTeams = stadiumHomeTeams(stadiumId);
  const boundaries = dimensions ?? iplStadium?.defaultBoundaryDimensions ?? {
    straightMetres: catalogueVenue!.straightMetres, wideMetres: catalogueVenue!.wideMetres,
  };
  const layout = loaded?.layout;
  const catalogueMeta = !iplStadium ? getCatalogueStadiumMetadata(stadium.id) : undefined;
  const capacity = layout?.modules.reduce((total, module) => total + (module.empty ? 0 : module.capacity), 0) ?? iplStadium?.capacity ?? catalogueMeta?.capacity;
  const opened = iplStadium?.opened ?? catalogueMeta?.opened;
  const outfield = iplStadium?.outfield ?? catalogueMeta?.outfield;
  const pitches: CuratorPitch[] = iplStadium ? [...iplStadium.pitches, ...(customPitches ?? [])] :
    (catalogueVenue?.pitches ?? []).map((pitch, index) => buildCatalogueCuratorPitch(pitch, catalogueVenue, index));
  const availablePitches = pitchProject?.kind === "destroy" ? pitches.filter(pitch => pitch.id !== pitchProject.pitchId) : pitches;
  const displayedPitchIndex = availablePitches.length ? pitchIndex % availablePitches.length : 0;
  const displayedPitch = availablePitches[displayedPitchIndex];
  const selectedPitch = pitches.find(pitch => pitch.id === (selectedPitchId ?? iplStadium?.defaultPitchId ?? catalogueVenue?.pitches[0]?.id));
  const isIndia = !!iplStadium || catalogueVenue?.country === "India";
  const mapCountry = cityPlace(stadium.location)?.countries[0] ?? countryPlace(catalogueVenue?.country)?.countries[0];
  const point = stadiumCoordinates[stadium.id];
  const mapPoint = point ? geographicPoint(...point, isIndia) : undefined;
  const countryMap = !isIndia ? isolatedCountryMap(mapCountry, mapPoint) : undefined;
  const mapViewBox = isIndia ? "-48 -20 708 708" : (countryMap?.viewBox ?? worldView.join(" "));
  const mapSpan = isIndia ? 708 : (countryMap?.span ?? 708);
  const recordTeamKey = teamId ?? homeTeams.inGame[0];
  const recordTeamName = teamId ? (host?.name ?? teamId) : (homeTeams.inGame[0] ?? homeTeams.other[0]);
  const officialShortName = recordTeamName
    ? (SMAT_TEAMS.find(team => team.name === recordTeamName)?.shortName
      ?? INTERNATIONAL_TEAMS.find(team => team.name === recordTeamName)?.shortName)
    : undefined;
  const recordTeamBadge = teamId ?? officialShortName ?? (recordTeamName
    ? (recordTeamName.includes(" ")
      ? recordTeamName.split(/\s+/).map(word => word[0]).join("").slice(0, 3).toUpperCase()
      : recordTeamName.slice(0, 3).toUpperCase())
    : undefined);
  const catalogueTheme = !host ? getCatalogueTeamTheme(recordTeamName, stadium.id) : undefined;
  const primaryColor = host?.primaryColor ?? catalogueTheme?.primaryColor ?? "#345b46";
  const secondaryColor = host?.secondaryColor ?? catalogueTheme?.secondaryColor ?? "#fff";
  const homeMatches = recordTeamKey ? completed.filter(({ match }) => match.teamA === recordTeamKey || match.teamB === recordTeamKey) : [];
  const homeWins = recordTeamKey ? homeMatches.filter(({ match }) => match.winner === recordTeamKey).length : 0;
  const homeLosses = recordTeamKey ? homeMatches.filter(({ match }) => match.winner && match.winner !== recordTeamKey && (match.winner === match.teamA || match.winner === match.teamB)).length : 0;
  const homeDecided = homeWins + homeLosses;
  const temperatures = completed.flatMap(({ match }) => match.simulation?.conditions?.weather?.temperatureCelsius == null ? [] : [match.simulation.conditions.weather.temperatureCelsius]);
  const averageTemperature = temperatures.length ? temperatures.reduce((sum, value) => sum + value, 0) / temperatures.length : undefined;
  const rainMin = Math.round(venueRainProbability(stadium.id, `${season}-03-25`) * 100);
  const rainMax = Math.round(venueRainProbability(stadium.id, `${season}-05-15`) * 100);
  const years = Array.from(new Set([season, ...matches.map(row => row.season)])).sort((a, b) => b - a);
  const selectTab = (id: (typeof tabs)[number][0]) => {
    if (tab === id) return;
    const url = new URL(window.location.href);
    if (id === "overview") url.searchParams.delete("section");
    else url.searchParams.set("section", id);
    window.history.pushState(null, "", url);
  };
  const playerName = (row?: { id: string; name?: string }) => row && (players[row.id]?.name ?? retired[row.id]?.name ?? row.name ?? "Name unavailable");
  const teamLabel = (id: string) => id === PLAYOFF_TBD_TEAM_ID ? "TBD" : teams[id]?.shortName ?? id;
  const upcoming = tab === "overview" ? matches.filter(({ match, season: year }) =>
    (!teamId || year === season) && !match.played && (!match.date || match.date >= date),
  ).sort((a, b) => (a.match.date ?? "9999").localeCompare(b.match.date ?? "9999")) : [];
  const overviewMatches = tab === "overview"
    ? [...upcoming.slice(0, fixtureCapacity), ...completed.slice().sort((a, b) => (b.match.date ?? "").localeCompare(a.match.date ?? "")).slice(0, Math.max(0, fixtureCapacity - upcoming.length))]
      .sort((a, b) => (a.match.date ?? "9999").localeCompare(b.match.date ?? "9999"))
    : [];
  const fixtureHeadingHeight = 32;
  const fixtureRowHeight = 26;
  const tileGap = 12;
  const fixtureTileSpace = fixtureHeadingHeight + fixtureRowHeight * Math.max(1, Math.min(3, upcoming.length + completed.length)) + tileGap + 2;
  return (
    <div className="season-team-page flex h-[calc(100vh-3rem)] min-h-0 flex-col bg-bg text-text-primary">
      <header className="flex min-h-28 shrink-0 items-center gap-4 border-b border-border px-6 py-3"
        style={{ background: `linear-gradient(110deg, color-mix(in srgb, ${primaryColor} 72%, #101812), #14251f)`, color: "#fff" }}>
        <MapPin className="size-12 shrink-0 rounded-full border border-white/40 p-3" />
        <svg viewBox={mapViewBox} role="img" aria-label={`Map showing ${stadium.location}`} className="h-20 w-20 shrink-0">
          <g fill="rgba(255,255,255,.28)" stroke="rgba(255,255,255,.58)" strokeWidth={isIndia ? "0.6" : "1.15"}>
            {isIndia
              ? indiaMapShapes.map(region => <path key={region.id} d={region.path} vectorEffect="non-scaling-stroke" />)
              : countryMap
                ? <path d={countryMap.path} vectorEffect="non-scaling-stroke" />
                : worldShapes.map(region => <path key={region.id} d={region.path} vectorEffect="non-scaling-stroke" />)}
          </g>
          {mapPoint && <g>
            <circle cx={mapPoint[0]} cy={mapPoint[1]} r={mapSpan * 0.038} fill="#14251f" fillOpacity=".85" stroke="#fff" strokeWidth={mapSpan * 0.0075} />
            <circle cx={mapPoint[0]} cy={mapPoint[1]} r={mapSpan * 0.023} fill="#ffce36" />
          </g>}
        </svg>
        <div className="min-w-0 flex-1">
          <p className="font-space-mono text-[10px] font-bold uppercase tracking-widest">{stadium.location} · {iplStadium ? "IPL stadium" : internationalMatchVenues.venue(stadiumId) ? "International stadium" : "Domestic stadium"}</p>
          <h1 className="font-anton text-3xl uppercase leading-tight">{stadium.name}</h1>
          {(teamId || homeTeams.inGame.length > 0) && <p className="flex flex-wrap items-center gap-x-2 text-xs">
            <span className="text-white/75">Home teams</span>
            {teamId && <Link href={`/game/teams/${teamId}`} className="font-semibold underline">{host?.name ?? teamId}</Link>}
            {homeTeams.inGame.map(name => <strong key={name}>{name}</strong>)}
          </p>}
          {homeTeams.other.length > 0 && <p className="mt-0.5 text-xs text-white/65">
            Other tenants · {homeTeams.other.join(" · ")}
          </p>}
        </div>
        <div className="flex shrink-0 items-center gap-5 text-right">
          <div><div className="font-anton text-2xl">{capacity == null ? "—" : number(capacity)}</div><p className="font-space-mono text-[9px] uppercase">Seats</p></div>
          <div><div className="font-anton text-2xl">{opened ?? "—"}</div><p className="font-space-mono text-[9px] uppercase">Opened</p></div>
          <Link href={back} className="flex items-center gap-1 rounded border border-white/50 px-3 py-2 text-xs font-bold"><ArrowLeft size={14} /> Back</Link>
        </div>
      </header>
      <nav aria-label="Stadium profile tabs" className="flex shrink-0 gap-2 overflow-x-auto border-b border-border bg-surface px-4">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} className={`whitespace-nowrap border-b-2 px-3 py-3 font-space-mono text-[10px] font-bold uppercase ${tab === id ? "border-accent text-accent" : "border-transparent text-text-secondary hover:text-text-primary"}`}
            onClick={() => selectTab(id)}>{label}</button>
        ))}
      </nav>
      <div className={`min-h-0 flex-1 p-4 ${tab === "overview" ? "overflow-hidden [container-type:size]" : tab === "fixtures" ? "overflow-hidden" : "overflow-y-auto"}`}>
        {tab === "overview" && (
          <div className="flex h-full min-h-0 gap-3">
          <div className="flex h-full min-h-0 w-full flex-col" style={{ maxWidth: `min(27rem, max(0px, calc(100cqh - ${fixtureTileSpace}px)))`, gap: tileGap }}>
            <div className="relative aspect-square shrink-0 overflow-hidden rounded-sm border border-border bg-[#14251e]">
              <h2 className="absolute left-3 top-3 font-anton text-lg uppercase text-[#edf6ed]">Stadium View</h2>
              {planId && <StadiumPlan teamId={planId} savedModules={layout?.modules} pitches={availablePitches} colour={primaryColor} boundaries={boundaries} showCreases />}
            </div>
            <section ref={fixtureTileRef} className="flex min-h-0 flex-1 flex-col border border-border bg-surface">
              <h2 className="flex shrink-0 items-center border-b border-border/40 px-3 font-anton text-lg uppercase leading-none" style={{ height: fixtureHeadingHeight }}>
                Fixtures & results
              </h2>
              {overviewMatches.length ? (
                <ul className="grid min-h-0 flex-1 auto-rows-fr divide-y divide-border/30 px-3">
                  {overviewMatches.map(({ match, season: year }) => (
                    <li key={`${year}:${match.id}`} className="grid min-h-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-xs">
                      <span className="whitespace-nowrap font-space-mono text-[10px] text-text-secondary">{dateLabel(match.date)}</span>
                      <span className="truncate font-bold">
                        {teamLabel(match.teamA)} vs {teamLabel(match.teamB)}
                        {match.stage && match.stage !== "league" && <span className="ml-1 font-normal text-text-secondary">· {match.label ?? match.stage}</span>}
                      </span>
                      {match.played ? (
                        <button type="button" onClick={() => setScorecard(match)} className="truncate text-right text-[10px] font-bold text-accent hover:underline"
                          title={match.simulation?.resultText ?? match.archivedResultText ?? (match.winner ? `${teamLabel(match.winner)} won` : "No result")}>
                          {match.winner ? `${teamLabel(match.winner)} won` : "No result"}
                        </button>
                      ) : <span className="font-space-mono text-[10px] text-text-secondary">{match.time ?? "TBC"}</span>}
                    </li>
                  ))}
                </ul>
              ) : <p className="flex items-center truncate px-3 text-xs text-text-secondary" style={{ height: fixtureRowHeight }}>No fixtures or results recorded at this ground.</p>}
            </section>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="grid min-w-0 grid-cols-4 gap-3">
            {[
              { label: "Matches recorded", value: number(completed.length), detail: "At this stadium", icon: CalendarDays },
              { label: "Avg first innings", value: overviewStats?.average?.toFixed(1) ?? "—", detail: `Last ${overviewStats?.count ?? 0} full innings · max 10`, icon: Activity },
              { label: "Bat first wins", value: overviewWins ? number(overviewWins.firstWins) : "—", detail: "All recorded seasons", icon: Trophy },
              { label: "Chasing wins", value: overviewWins ? number(overviewWins.chaseWins) : "—", detail: "All recorded seasons", icon: Target },
            ].map(stat => (
              <section key={stat.label} className="min-w-0 border border-border bg-surface p-3 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-space-mono text-[8px] font-bold uppercase tracking-[0.14em] text-text-secondary">{stat.label}</h2>
                  <stat.icon className="size-3 text-accent" aria-hidden="true" />
                </div>
                <p className="mt-1.5 truncate font-anton text-[22px] uppercase leading-none text-text-primary">{stat.value}</p>
                <p className="mt-1 truncate font-space-mono text-[7px] uppercase text-text-secondary">{stat.detail}</p>
              </section>
            ))}
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-4 items-stretch gap-3" style={{ gridTemplateRows: "auto 1fr" }}>
          <section className="relative col-span-3 col-start-1 min-w-0 border border-border bg-surface p-3">
            <svg aria-hidden="true" className="absolute -top-3 left-0 h-3 w-full text-accent" viewBox="0 0 100 12" preserveAspectRatio="none">
              <path d="M50 0 C50 6 48 6 45 6 H5 Q1 6 1 12 M50 0 C50 6 52 6 55 6 H95 Q99 6 99 12" fill="none" stroke="currentColor" vectorEffect="non-scaling-stroke" />
            </svg>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-anton text-lg uppercase">First-innings trends</h2>
              <p className="text-right font-space-mono text-[8px] uppercase text-text-secondary">Last {overviewStats?.count ?? 0} qualifying innings · maximum 10</p>
            </div>
            <dl className="mt-3 grid grid-cols-[repeat(6,max-content)] items-start justify-between gap-x-1 whitespace-nowrap">
              {[
                ["Avg winning score", overviewStats?.winningAverage?.toFixed(1) ?? "—", `${overviewStats?.defendedCount ?? 0} defended`],
                ["Run-rate difference", overviewStats?.rateDifference == null ? "—" : Math.abs(overviewStats.rateDifference) < 0.005 ? "Level" : `+${Math.abs(overviewStats.rateDifference).toFixed(2)} in ${overviewStats.rateDifference > 0 ? "1st" : "2nd"} innings`, `${overviewStats?.rateCount ?? 0} matches`],
                ["High score", overviewStats?.highest == null ? "—" : `${overviewStats.highest} runs`, ""],
                ["Low score", overviewStats?.lowest == null ? "—" : `${overviewStats.lowest} runs`, ""],
                ["Pace economy", overviewStats?.paceEconomy?.toFixed(2) ?? "—", "Runs per over"],
                ["Spin economy", overviewStats?.spinEconomy?.toFixed(2) ?? "—", "Runs per over"],
              ].map(([label, value, detail]) => (
                <div key={label} className="min-w-0">
                  <dt className="font-space-mono text-[8px] font-bold uppercase tracking-[0.1em] text-text-secondary">{label}</dt>
                  <dd className="mt-1 font-anton text-xl leading-none text-text-primary">{value}</dd>
                  {detail && <dd className="mt-1 font-space-mono text-[8px] uppercase text-text-secondary">{detail}</dd>}
                </div>
              ))}
            </dl>
            <dl className="mt-3 grid grid-cols-8 items-start gap-x-2">
              {[
                ["Avg wkts", overviewStats?.averageWickets?.toFixed(1) ?? "—", "First innings"],
                ["200+ totals", overviewStats?.count ? overviewStats.totals200 : "—", "First innings"],
                ["Avg PP", overviewStats?.powerplayAverage?.toFixed(1) ?? "—", `${overviewStats?.powerplayCount ?? 0} innings`],
                ["Avg death", overviewStats?.deathAverage?.toFixed(1) ?? "—", `${overviewStats?.deathCount ?? 0} innings`],
                ["Top chase", overviewStats?.highestChase == null ? "—" : `${overviewStats.highestChase} runs`, "Successful"],
                ["Low def.", overviewStats?.lowestDefended == null ? "—" : `${overviewStats.lowestDefended} runs`, "First innings"],
                ["Def. mgn", overviewStats?.defenceMargin == null ? "—" : `${overviewStats.defenceMargin.toFixed(1)} runs`, ""],
                ["Chase mgn", overviewStats?.chaseMargin == null ? "—" : `${overviewStats.chaseMargin.toFixed(1)} wkts`, ""],
              ].map(([label, value, detail]) => (
                <div key={label} className="min-w-0">
                  <dt className="whitespace-nowrap font-space-mono text-[8px] font-bold uppercase text-text-secondary">{label}</dt>
                  <dd className="mt-1 font-anton text-xl leading-none text-text-primary">{value}</dd>
                  {detail && <dd className="mt-1 font-space-mono text-[8px] uppercase text-text-secondary">{detail}</dd>}
                </div>
              ))}
            </dl>
          </section>
          <section className="col-start-4 row-start-1 flex min-h-0 min-w-0 flex-col border border-border bg-surface p-3">
            <h2 className="border-b border-border/40 pb-2 font-anton text-lg uppercase">Ground conditions</h2>
            <dl className="grid flex-1 grid-cols-2 content-evenly gap-x-3 gap-y-2 pt-2">
              {[
                ...(outfield ? [
                  ["Outfield", outfield.speed],
                  ["Grass", outfield.grass],
                  ["Drainage", outfield.drainage],
                  ["Night dew", venueDewTendency(stadium.id)],
                ] : [
                  ["Straight boundary", `${boundaries.straightMetres} m`],
                  ["Square boundary", `${boundaries.wideMetres} m`],
                ]),
              ].map(([label, value]) => (
                <div key={label} className={`min-w-0 border-b border-border/25 pb-1 ${label === "Drainage" || label === "Night dew" ? "col-span-2" : ""}`}>
                  <dt className="font-space-mono text-[8px] font-bold uppercase tracking-[0.1em] text-text-secondary">{label}</dt>
                  <dd className="mt-0.5 font-barlow text-xs font-bold leading-tight">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="col-start-1 row-start-2 flex min-h-0 min-w-0 w-full flex-col overflow-hidden border bg-surface shadow-sm" style={{ height: "min(100%, 100cqw)", aspectRatio: "1 / 1", borderColor: primaryColor }}>
            {recordTeamName ? <>
            <div className="flex items-center gap-2 px-3 py-2 text-white" style={{ background: `linear-gradient(120deg, color-mix(in srgb, ${primaryColor} 75%, #101812), #14251f)` }}>
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full border-2 font-anton text-xs" style={{ borderColor: secondaryColor, color: secondaryColor }}>{recordTeamBadge}</span>
              <div className="min-w-0">
                <h2 className="font-anton text-base uppercase leading-tight">{recordTeamName} record</h2>
                <p className="mt-0.5 truncate font-space-mono text-[7px] uppercase text-white/75">At {stadium.name}</p>
              </div>
            </div>
            <dl className="grid flex-1 grid-cols-[3rem_minmax(0,1fr)] content-evenly gap-2 px-3 py-2">
              {[
                ["Played", homeMatches.length], ["Wins / Losses", `${homeWins} / ${homeLosses}`],
              ].map(([label, value]) => <div key={label}>
                <dt className="font-space-mono text-[8px] font-bold uppercase text-text-secondary">{label}</dt>
                <dd className={`whitespace-nowrap font-anton leading-tight text-text-primary ${label === "Wins / Losses" ? "text-6xl" : "text-2xl"}`}>
                  {label === "Wins / Losses" ? <><span className="text-green-600">{homeWins}</span> / <span className="text-red-600">{homeLosses}</span></> : value}
                </dd>
              </div>)}
            </dl>
            <p className="border-t border-border/30 px-3 py-2 font-space-mono text-[8px] uppercase text-text-secondary" style={{ backgroundColor: `color-mix(in srgb, ${primaryColor} 10%, transparent)` }}>Win rate · <strong className="text-text-primary">{homeDecided ? `${(homeWins / homeDecided * 100).toFixed(1)}%` : "—"}</strong> of decided matches</p>
            </> : <h2 className="px-3 py-2 font-anton text-base uppercase">Home team record</h2>}
          </section>
          <section className="col-span-2 col-start-2 row-start-2 flex min-h-0 min-w-0 flex-col overflow-hidden border border-border bg-surface p-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-anton text-lg uppercase">Pitches</h2>
              <div className="flex items-center gap-2">
                <button type="button" aria-label="Previous pitch" disabled={availablePitches.length < 2} onClick={() => setPitchIndex((displayedPitchIndex + availablePitches.length - 1) % availablePitches.length)} className="rounded border border-border p-1 hover:border-accent disabled:opacity-40"><ChevronLeft className="size-3" /></button>
                <span className="font-space-mono text-[9px] text-text-secondary">{availablePitches.length ? displayedPitchIndex + 1 : 0} / {availablePitches.length}</span>
                <button type="button" aria-label="Next pitch" disabled={availablePitches.length < 2} onClick={() => setPitchIndex((displayedPitchIndex + 1) % availablePitches.length)} className="rounded border border-border p-1 hover:border-accent disabled:opacity-40"><ChevronRight className="size-3" /></button>
              </div>
            </div>
            {displayedPitch ? <>
              <div className="mb-2 mt-1 flex min-w-0 items-center gap-2"><span className="truncate font-barlow text-sm font-bold">{displayedPitch.name}</span><span className="truncate font-space-mono text-[8px] uppercase text-text-secondary">{displayedPitch.type}</span>{displayedPitch.id === selectedPitch?.id && <span className="shrink-0 rounded bg-accent px-1.5 py-0.5 font-space-mono text-[8px] font-bold uppercase text-bg">In use</span>}</div>
              <PitchSurfaceVisual pitch={displayedPitch} preparation={teamId && teamId === userTeamId ? pitchPreparations[displayedPitch.id] : undefined} date={date} compact />
              <dl className="mt-auto grid grid-cols-2 gap-2 pt-1">
                {[["Favours", displayedPitch.favours], ["Less suited", displayedPitch.doesNotFavour]].map(([label, values]) => (
                  <div key={label as string} className="min-w-0">
                    <dt className={`font-space-mono text-[8px] font-bold uppercase ${label === "Favours" ? "text-green-600" : "text-red-600"}`}>{label}</dt>
                    <dd className="mt-0.5 flex flex-wrap gap-0.5">
                      {(values as readonly string[]).length ? (values as readonly string[]).map(value => (
                        <span key={value} className={`rounded border px-1 py-0.5 font-space-mono text-[7px] font-bold uppercase leading-none ${label === "Favours" ? "border-success bg-success/[0.07] text-success" : "border-danger bg-danger/[0.06] text-danger"}`}>
                          {value.replaceAll("-", " ")}
                        </span>
                      )) : <span className="font-space-mono text-[7px] uppercase text-text-secondary">No registered disadvantage</span>}
                    </dd>
                  </div>
                ))}
              </dl>
            </> : <p className="mt-2 text-xs text-text-secondary">No pitches available.</p>}
          </section>
          <div className="col-start-4 row-start-2 grid min-h-0 grid-rows-[minmax(0,0.86fr)_minmax(0,1.14fr)] gap-3">
            <section className="min-h-0 overflow-hidden border border-border bg-surface p-3">
              <h2 className="font-anton text-lg uppercase leading-tight">Weather</h2>
              <dl className="mt-0 grid grid-cols-2 gap-2">
                <div><dt className="font-space-mono text-[8px] font-bold uppercase text-text-secondary">{teamId ? "IPL rain chance" : "Rain chance"}</dt><dd className="font-anton text-lg leading-tight">{rainMin}–{rainMax}%</dd><dd className="font-space-mono text-[7px] uppercase text-text-secondary">{teamId ? "March–May model" : "Seasonal model"}</dd></div>
                <div><dt className="font-space-mono text-[8px] font-bold uppercase text-text-secondary">Avg match temp</dt><dd className="font-anton text-lg leading-tight">{averageTemperature == null ? "—" : `${averageTemperature.toFixed(1)}°C`}</dd><dd className="font-space-mono text-[7px] uppercase text-text-secondary">{temperatures.length} recorded</dd></div>
              </dl>
            </section>
            <section className="min-h-0 overflow-hidden border border-border bg-surface p-3">
              <h2 className="font-anton text-lg uppercase leading-tight">Ground leaders</h2>
              <dl className="mt-2 space-y-1">
                {[["Runs", overviewRecords?.runLeaders[0]], ["Wickets", overviewRecords?.wicketLeaders[0]]].map(([label, row]) => {
                  const leader = typeof row === "object" ? row : undefined;
                  return <div key={label as string} className="flex min-w-0 items-baseline justify-between gap-2 font-barlow text-xs">
                    <dt className="min-w-0 truncate"><span className="mr-1 font-space-mono text-[8px] uppercase text-text-secondary">{label as string}</span>{leader ? players[leader.id] ? <Link href={`/game/players/${leader.id}`} className="font-bold hover:underline">{playerName(leader)}</Link> : <strong>{playerName(leader)}</strong> : "—"}</dt>
                    <dd className="shrink-0 font-anton text-base">{leader ? label === "Runs" ? leader.runs : leader.wickets : "—"}</dd>
                  </div>;
                })}
              </dl>
              <p className="mt-1 font-space-mono text-[7px] uppercase text-text-secondary">{overviewRecords?.individualMatches ?? 0} matches with player figures</p>
            </section>
          </div>
          </div>
          </div>
          </div>
        )}
        {tab === "view" && (planId
          ? <StadiumViewer key={stadium.id} teamId={planId} savedModules={layout?.modules} currentDate={date} boundaries={boundaries} pitches={pitches} allow3D={Boolean(teamId)} colour={primaryColor} />
          : <Panel title="Stadium view"><Figures rows={[["Straight boundary", `${boundaries.straightMetres} m`], ["Square boundary", `${boundaries.wideMetres} m`]]} /></Panel>)}
        {tab === "pitches" && (
          <div className="grid min-h-full grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))] items-stretch gap-3">
            {availablePitches.map(pitch => {
              const stats = pitchStats?.get(pitch.id);
              return <article key={pitch.id} className="flex min-w-0 flex-col overflow-hidden rounded border border-border bg-surface shadow-sm">
                <div className="flex items-start justify-between gap-2 border-b border-border px-3 py-2">
                  <div className="min-w-0"><h2 className="font-anton text-lg uppercase leading-tight">{pitch.name}</h2><p className="mt-0.5 font-space-mono text-[8px] font-bold uppercase text-text-secondary">{pitch.type}</p></div>
                  {selectedPitch?.id === pitch.id && <span className="shrink-0 rounded-full bg-accent px-2 py-1 font-space-mono text-[8px] font-bold uppercase text-bg">In use</span>}
                </div>
                <div className="border-b border-border px-3 py-2"><p className="font-space-mono text-[8px] font-bold uppercase tracking-wider text-text-secondary">Expected first innings</p><p className="mt-1 font-anton text-xl leading-none">{pitch.expectedFirstInningsScore.min}–{pitch.expectedFirstInningsScore.max}</p></div>
                <div className="space-y-3 px-3 py-3">
                  <section><h3 className="mb-1 font-space-mono text-[8px] font-bold uppercase tracking-wider text-text-secondary">Surface characteristics</h3><ul className="space-y-1 text-xs leading-snug">{pitch.characteristics.map(note => <li key={note} className="flex gap-2"><span className="text-accent">•</span><span>{note}</span></li>)}</ul></section>
                  {([["Favours", pitch.favours], ["Less suited", pitch.doesNotFavour]] as const).map(([label, values]) => <section key={label}>
                    <h3 className={`mb-1 font-space-mono text-[8px] font-bold uppercase tracking-wider ${label === "Favours" ? "text-success" : "text-danger"}`}>{label}</h3>
                    <div className="flex flex-wrap gap-1">{values.length ? values.map(value => <span key={value} className={`rounded border px-1.5 py-1 font-space-mono text-[7px] font-bold uppercase ${label === "Favours" ? "border-success bg-success/[0.07] text-success" : "border-danger bg-danger/[0.06] text-danger"}`}>{value.replaceAll("-", " ")}</span>) : <span className="font-space-mono text-[8px] text-text-secondary">None recorded</span>}</div>
                  </section>)}
                </div>
                <section className="mx-3 mb-2 mt-auto rounded border border-border bg-bg/25 px-2 py-1.5">
                  <div className="mb-1 flex flex-wrap items-baseline justify-between gap-1"><h3 className="font-space-mono text-[9px] font-bold uppercase">Pitch stats</h3><span className="font-space-mono text-[8px] text-text-secondary">Last 10 · {stats?.matches ?? 0} played</span></div>
                  {stats?.matches ? <dl className="grid grid-cols-3 gap-x-2 gap-y-1">{[
                    ["Avg 1st innings", (stats.firstRuns / stats.matches).toFixed(1)],
                    ["Avg winning 1st", stats.firstWins ? (stats.winningFirstRuns / stats.firstWins).toFixed(1) : "—"],
                    ["Pace avg", stats.pace.wickets ? (stats.pace.runs / stats.pace.wickets).toFixed(1) : "—"],
                    ["Spin avg", stats.spin.wickets ? (stats.spin.runs / stats.spin.wickets).toFixed(1) : "—"],
                    ["Bat first wins", stats.firstWins], ["Chasing wins", stats.chaseWins],
                  ].map(([label, value]) => <div key={label}><dt className="font-space-mono text-[8px] text-text-secondary">{label}</dt><dd className="font-anton text-sm">{value}</dd></div>)}</dl> : <p className="text-xs text-text-secondary">No full-length matches recorded on this pitch.</p>}
                </section>
                <div className="mx-3 mb-2 h-[clamp(56px,9vh,90px)] overflow-hidden rounded [&>section]:h-full [&_svg]:h-full"><PitchSurfaceVisual pitch={pitch} preparation={teamId && teamId === userTeamId ? pitchPreparations[pitch.id] : undefined} date={date} compact /></div>
              </article>;
            })}
            {!availablePitches.length && <p className="text-xs text-text-secondary">No pitches available at this ground.</p>}
          </div>
        )}
        {tab === "fixtures" && (
          <section className="flex h-full min-h-0 flex-col overflow-hidden border border-border bg-surface">
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-border px-5 py-3">
              <div><p className="font-space-mono text-[8px] font-bold uppercase tracking-wider text-accent">{stadium.name}</p><h2 className="font-anton text-xl uppercase">Fixtures &amp; results</h2></div>
              <label className="font-space-mono text-[9px] font-bold uppercase text-text-secondary">Season <select className="ml-2 border border-border bg-bg p-1 text-text-primary" value={fixturesYear ?? season} onChange={event => setFixturesYear(Number(event.target.value))}>{years.map(year => <option key={year} value={year}>{year}</option>)}</select></label>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto bg-bg/40 p-3">
              {(() => {
                const rows = matches.filter(row => row.season === (fixturesYear ?? season));
                return rows.length ? <div className="grid h-full grid-cols-2 auto-rows-fr gap-2">
                  {rows.map(({ match, season: year }) => {
                    const result = match.simulation?.resultText ?? match.archivedResultText ?? (match.winner ? `${teamLabel(match.winner)} won` : "No result recorded");
                    return <article key={`${year}:${match.id}`} className="relative flex min-h-[84px] min-w-0 flex-col overflow-hidden rounded border border-border bg-surface px-3 py-2 shadow-sm">
                      <div className="absolute inset-x-0 top-0 flex h-1"><span className="w-1/2" style={{ backgroundColor: teams[match.teamA]?.primaryColor ?? "var(--accent)" }} /><span className="w-1/2" style={{ backgroundColor: teams[match.teamB]?.primaryColor ?? "var(--accent)" }} /></div>
                      <div className="flex items-center justify-between gap-2 font-space-mono text-[8px] font-bold uppercase text-text-secondary"><span>Match {match.matchNumber} · {dateLabel(match.date)} · {match.time ?? "TBC"}</span>{match.played ? <button type="button" className="shrink-0 text-accent hover:underline" onClick={() => setScorecard(match)}>{match.simulation || match.scorecard ? "Scorecard →" : "Result →"}</button> : <span className="shrink-0 rounded border border-accent/40 bg-accent/10 px-2 py-0.5 text-accent">Upcoming</span>}</div>
                      <div className="flex min-h-0 flex-1 items-center justify-between gap-2 py-1">
                        {[{ id: match.teamA, score: match.scoreA }, { id: match.teamB, score: match.scoreB }].map((side, index) => <div key={`${side.id}:${index}`} className={`flex min-w-0 flex-1 items-center gap-2 ${index ? "flex-row-reverse text-right" : ""}`}>
                          {(() => {
                            const nationalTeam = match.label !== "SMAT" && !teams[side.id]
                              ? INTERNATIONAL_TEAMS.find(team => team.id === side.id || team.name === side.id)
                              : undefined;
                            return nationalTeam
                              ? <NationalTeamFlag teamId={nationalTeam.id} className="size-8 shrink-0 rounded-full border border-border object-cover" />
                              : <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full border font-anton text-[10px]" style={{ backgroundColor: teams[side.id]?.primaryColor ?? "#34433b", color: teams[side.id]?.secondaryColor ?? "#fff", borderColor: teams[side.id]?.secondaryColor ?? "#fff" }}>{teams[side.id]?.shortName ?? teamLabel(side.id).slice(0, 3).toUpperCase()}</span>;
                          })()}
                          <div className="min-w-0"><p className="truncate font-barlow text-xs font-bold">{teams[side.id]?.name ?? teamLabel(side.id)}</p>{match.played && side.score && <p className="font-anton text-lg leading-none">{side.score.runs}/{side.score.wickets}</p>}</div>
                        </div>)}
                        <span className="rounded-full border border-border/50 px-1.5 py-0.5 font-space-mono text-[8px] font-bold text-text-secondary">VS</span>
                      </div>
                      {match.played && <p className="truncate border-t border-border/30 pt-1 text-center font-barlow text-xs font-semibold text-text-secondary">{result}</p>}
                    </article>;
                  })}
                </div> : <p className="py-2 text-xs text-text-secondary">No fixtures recorded for this season.</p>;
              })()}
            </div>
          </section>
        )}
        {tab === "records" && records && groundStats && (
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 border border-border bg-surface p-3">
              <label className="text-xs font-bold">Record period <select className="ml-2 border border-border bg-bg p-1" value={recordsYear ?? ""} onChange={event => setRecordsYear(Number(event.target.value) || undefined)}>
                <option value="">Career</option>{years.map(year => <option key={year} value={year}>{year}</option>)}
              </select></label>
              <p className="mt-1 text-xs text-text-secondary">{recordMatches.length} recorded results · {records.individualMatches} with player figures</p>
            </div>
            <Panel title="Ground records"><Figures rows={[
              ["Highest total", records.highestTotal ? `${records.highestTotal.runs}/${records.highestTotal.wickets} · ${records.highestTotal.teamId}` : "—"],
              ["Highest successful chase", records.highestChase ? `${records.highestChase.runs}/${records.highestChase.wickets} · ${records.highestChase.teamId}` : "—"],
              ["Highest individual score", records.highScore ? `${records.highScore.runs} · ${playerName(records.highScore)}` : "—"],
              ["Best bowling figures", records.bestBowling ? `${records.bestBowling.wickets}/${records.bestBowling.runs} · ${playerName(records.bestBowling)}` : "—"],
            ]} /></Panel>
            <Panel title="Pace vs spin"><Figures rows={Object.entries(groundStats.bowling).map(([family, figures]) => [
              family, `${figures.wickets} wickets · ${figures.wickets ? (figures.runs / figures.wickets).toFixed(1) : "—"} average`,
            ])} /><p className="mt-2 text-xs text-text-secondary">{groundStats.fullMatches} recorded full-length matches</p></Panel>
            <Panel title="Leading run-scorers">{records.runLeaders.length ? <Figures rows={records.runLeaders.map(row => [playerName(row) ?? "—", row.runs])} /> : <p className="text-xs">No batting figures recorded.</p>}</Panel>
            <Panel title="Leading wicket-takers">{records.wicketLeaders.length ? <Figures rows={records.wicketLeaders.map(row => [playerName(row) ?? "—", row.wickets])} /> : <p className="text-xs">No bowling figures recorded.</p>}</Panel>
          </div>
        )}
      </div>
      {scorecard && <Scorecard match={scorecard} teams={teams} players={players} isOpen onClose={() => setScorecard(undefined)} />}
    </div>
  );
}
