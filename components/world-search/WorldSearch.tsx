"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight, BriefcaseBusiness, ChevronRight, Globe, History, MapPin, Search, Shield, UserRound, X,
} from "lucide-react";
import { useGameStore } from "@/lib/store/gameStore";
import { stadiumCoordinates } from "@/lib/data/stadiumCoordinates";
import { loadStaffDirectory, type StaffDirectoryPayload } from "@/lib/logic/staffDirectoryClient";
import { internationalStorageKey, type InternationalCareerState } from "@/lib/logic/international";
import { loadInternationalCareer, subscribeInternationalCareer } from "@/lib/storage/internationalStorage";
import { smatStorageKey, type SmatCareerState } from "@/lib/logic/smat";
import { parseSmatCareer } from "@/lib/logic/smatStorage";
import WorldSearchMap from "./WorldSearchMap";
import { cities, countries, countryNames, normalize, regions, type Place } from "./geography";
import { buildWorldIndex, categories, type Category, type IndexedEntry } from "./searchIndex";

const icons = { player: UserRound, retired: History, staff: BriefcaseBusiness, team: Shield, stadium: MapPin };
const kinds = Object.keys(categories) as Category[];
const filterClass = "min-w-0 rounded border border-border bg-surface px-2 py-1.5 text-xs text-text-primary focus-visible:outline-accent";
const stepClass = "shrink-0 text-text-secondary hover:text-accent focus-visible:outline-accent";
const pageSize = 40;

function matchesPlace(place: Place | undefined, country: string, region: string, city: string) {
  return !country || Boolean(place?.countries.includes(country) && (!region || place.region === region) && (!city || place.city === city));
}

function EntryPreview({ entry, origin, close, mapPlace, showOnMap }: {
  entry: IndexedEntry; origin: string; close: () => void; mapPlace?: Place; showOnMap: () => void;
}) {
  const Icon = icons[entry.kind];
  const location = entry.origin;
  const placeLabel = location?.city ? cities[location.city][0] : location?.region ? regions[location.region] :
    location?.countries.length === 1 ? countryNames.get(location.countries[0]) : undefined;
  const venue = entry.venue;
  return (
    <section className="shrink-0 border-b border-border bg-accent/5 p-3" aria-label="Result preview">
      <div className="flex items-start gap-2">
        <Icon size={18} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h3 className="font-anton text-lg leading-tight">{entry.name}</h3>
          <p className="mt-1 text-xs text-text-secondary">{entry.detail || placeLabel || categories[entry.kind]}</p>
          {placeLabel && (entry.kind === "player" || entry.kind === "retired" || entry.kind === "staff") &&
            <p className="mt-0.5 text-xs text-text-secondary">From {placeLabel}</p>}
        </div>
        <button type="button" aria-label="Close preview" onClick={close} className="rounded border border-border p-1 hover:border-accent"><X size={14} /></button>
      </div>
      {venue && (
        <div className="mt-2 space-y-1 text-xs">
          <p><strong>Boundaries</strong> <span className="text-text-secondary">{venue.straightMetres} m straight · {venue.wideMetres} m square</span></p>
          <p><strong>Pitches</strong> <span className="text-text-secondary">{venue.pitches.map(pitch => pitch.label).join(", ")}</span></p>
          {!stadiumCoordinates[entry.id] && <p className="text-text-secondary">Ground coordinates unavailable.</p>}
        </div>
      )}
      {(entry.href || mapPlace) && <div className="mt-3 flex flex-wrap gap-2">
        {entry.href && <Link href={entry.href + "?" + new URLSearchParams({ returnTo: origin })}
          className="inline-flex items-center gap-1 rounded border border-accent px-2 py-1 text-xs font-bold text-accent hover:bg-accent/10">
          Open profile <ArrowUpRight size={13} aria-hidden="true" />
        </Link>}
        {mapPlace && <button type="button" onClick={showOnMap} className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-xs font-bold hover:border-accent">
          Show on map <MapPin size={13} aria-hidden="true" />
        </button>}
      </div>}
    </section>
  );
}

export default function WorldSearch() {
  const params = useSearchParams();
  const initialCity = params.get("city") ?? "";
  const initialRegion = params.get("state") ?? "";
  const initialCountry = params.get("country") ?? "";
  const [country, setCountry] = useState(countryNames.has(initialCountry) ? initialCountry : "");
  const [region, setRegion] = useState(initialCountry === "in" && Object.hasOwn(regions, initialRegion) ? initialRegion : "");
  const [city, setCity] = useState(Object.hasOwn(cities, initialCity)
    && cities[initialCity][1] === initialCountry && (!initialRegion || cities[initialCity][4] === initialRegion) ? initialCity : "");
  const [query, setQuery] = useState(params.get("q") ?? "");
  const initialKind = params.get("type") as Category;
  const [category, setCategory] = useState<Category | "all">(kinds.includes(initialKind) ? initialKind : "all");
  const [mode, setMode] = useState<"origin" | "based">(params.get("location") === "based" ? "based" : "origin");
  const [selected, setSelected] = useState(params.get("entry") ?? "");
  const [limit, setLimit] = useState(pageSize);
  const queryText = useDeferredValue(normalize(query));
  const players = useGameStore(state => state.players);
  const teams = useGameStore(state => state.teams);
  const retired = useGameStore(state => state.retiredPlayerSnapshots);
  const staff = useGameStore(state => state.careerStaff);
  const saveId = useGameStore(state => state.saveId);
  const seed = useGameStore(state => state.fixtureSeed);
  const teamId = useGameStore(state => state.userTeamId);

  const [directory, setDirectory] = useState<StaffDirectoryPayload["members"]>([]);
  const [staffUnavailable, setStaffUnavailable] = useState(false);
  const [international, setInternational] = useState<InternationalCareerState | null>(null);
  const [smat, setSmat] = useState<SmatCareerState | null>(null);
  useEffect(() => {
    let active = true;
    let updated = false;
    const internationalKey = internationalStorageKey(saveId || seed || teamId || "career");
    const unsubscribe = subscribeInternationalCareer((key, value) => {
      if (key === internationalKey) {
        updated = true;
        setInternational(value);
      }
    });
    void loadInternationalCareer(internationalKey).then(value => {
      if (active && !updated) setInternational(value);
    }).catch(() => {});
    void loadStaffDirectory().then(value => {
      if (active) { setDirectory(value.members); setStaffUnavailable(false); }
    }).catch(() => { if (active) setStaffUnavailable(true); });
    try {
      const stored = localStorage.getItem(smatStorageKey(saveId || teamId || seed || "career"));
      setSmat(stored ? parseSmatCareer(stored) : null);
    } catch { setSmat(null); }
    return () => { active = false; unsubscribe(); };
  }, [saveId, seed, teamId]);

  const index = useMemo(() => buildWorldIndex({ players, retired, teams, staff, directory, international, smat }),
    [players, retired, teams, staff, directory, international, smat]);
  const venues = useMemo(() => index.filter(entry => entry.kind === "stadium"), [index]);
  const countriesWithResults = useMemo(() => new Set(index.flatMap(entry => [...(entry.origin?.countries ?? []), ...(entry.based?.countries ?? [])])), [index]);
  const cityOptions = useMemo(() => {
    if (!country) return [];
    const ids = new Set(index.flatMap(({ origin, based }) => [origin, based].flatMap(place =>
      place?.city && matchesPlace(place, country, region, "") ? [place.city] : [])));
    return Array.from(ids).sort((a, b) => cities[a][0].localeCompare(cities[b][0]));
  }, [country, region, index]);

  const { matches, counts } = useMemo(() => {
    const words = queryText.split(" ").filter(Boolean);
    const available = index.filter(entry => matchesPlace(entry[mode], country, region, city)
      && words.every(word => entry.search.includes(word)));
    const counts = { player: 0, retired: 0, staff: 0, team: 0, stadium: 0 };
    for (const entry of available) counts[entry.kind]++;
    if (queryText) {
      const rank = (entry: IndexedEntry) => entry.normalizedName === queryText ? 0 : entry.normalizedName.startsWith(queryText) ? 1 : entry.normalizedName.includes(queryText) ? 2 : 3;
      available.sort((a, b) => rank(a) - rank(b));
    }
    return { matches: available, counts };
  }, [index, queryText, mode, country, region, city]);
  const rows = category === "all" ? matches : matches.filter(entry => entry.kind === category);
  const current = index.find(entry => entryKey(entry) === selected);
  const mapPlace = current?.kind === "stadium" && !stadiumCoordinates[current.id] ? undefined : current?.[mode];

  const urlParams = new URLSearchParams();
  if (country) urlParams.set("country", country);
  if (region) urlParams.set("state", region);
  if (city) urlParams.set("city", city);
  if (query) urlParams.set("q", query);
  if (category !== "all") urlParams.set("type", category);
  if (mode !== "origin") urlParams.set("location", mode);
  if (selected) urlParams.set("entry", selected);
  const url = "/game/world-search" + (urlParams.size ? "?" + urlParams.toString() : "");
  useEffect(() => {
    if (window.location.pathname + window.location.search !== url) window.history.replaceState(null, "", url);
  }, [url]);

  function resetResults() { setSelected(""); setLimit(pageSize); }
  function chooseCountry(value: string) { setCountry(value); setRegion(""); setCity(""); resetResults(); }
  function chooseRegion(value: string) { setRegion(value); setCity(""); resetResults(); }
  function chooseCity(value: string) {
    setCity(value);
    if (value && country === "in") setRegion(cities[value][4] ?? "");
    resetResults();
  }
  const location = city ? cities[city][0] : region ? regions[region] : country ? countryNames.get(country) : "World";

  return (
    <div className="app-theme-background flex h-[calc(100dvh-3rem)] min-h-[530px] flex-col gap-3 p-3">
      <header className="flex shrink-0 items-center justify-between gap-4 border border-border bg-surface px-4 py-2">
        <div className="flex shrink-0 items-center gap-2.5">
          <Globe size={20} className="text-accent" aria-hidden="true" />
          <h1 className="font-anton text-xl uppercase">World Search</h1>
        </div>
        <label className="relative flex w-full max-w-xl items-center">
          <Search size={15} className="pointer-events-none absolute left-2.5 text-text-secondary" aria-hidden="true" />
          <input type="search" aria-label="Search players, staff, teams and stadiums" placeholder="Search players, staff, teams and stadiums"
            value={query} onChange={event => { setQuery(event.target.value); resetResults(); }}
            className={filterClass + " w-full bg-bg pl-8"} />
        </label>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(340px,30%)] gap-3">
        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden border border-border bg-surface" aria-label="Explore the map">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
            <nav aria-label="Map location" className="flex min-w-0 items-center gap-1.5 text-xs font-bold">
              <button type="button" className={stepClass} onClick={() => chooseCountry("")} aria-current={!country ? "location" : undefined}>World</button>
              {country && <><ChevronRight size={12} aria-hidden="true" /><button type="button" className={stepClass} onClick={() => chooseCountry(country)} aria-current={!region && !city ? "location" : undefined}>{countryNames.get(country)}</button></>}
              {region && <><ChevronRight size={12} aria-hidden="true" /><button type="button" className={stepClass} onClick={() => chooseRegion(region)} aria-current={!city ? "location" : undefined}>{regions[region]}</button></>}
              {city && <><ChevronRight size={12} aria-hidden="true" /><span className="truncate" aria-current="location">{cities[city][0]}</span></>}
            </nav>
            <div className="flex min-w-0 gap-1.5">
              <select aria-label="Find a country" value={country} onChange={event => chooseCountry(event.target.value)} className={filterClass + " max-w-[170px]"}>
                <option value="">All countries</option>{countries.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
              </select>
              {country === "in" && <select aria-label="Find an Indian state" value={region} onChange={event => chooseRegion(event.target.value)} className={filterClass + " max-w-[165px]"}>
                <option value="">All states</option>{Object.entries(regions).sort(([, a], [, b]) => a.localeCompare(b)).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>}
              {cityOptions.length > 0 && <select aria-label="Find a city" value={city} onChange={event => {
                if (!event.target.value) { setCity(""); resetResults(); }
                else chooseCity(event.target.value);
              }} className={filterClass + " max-w-[145px]"}>
                <option value="">All cities</option>{cityOptions.map(id => <option key={id} value={id}>{cities[id][0]}</option>)}
              </select>}
            </div>
          </div>
          <WorldSearchMap country={country} region={region} city={city} venueEntries={venues} selectedVenue={current?.kind === "stadium" ? current.id : undefined}
            countriesWithResults={countriesWithResults} onCountry={chooseCountry} onRegion={chooseRegion}
            onVenue={entry => { setQuery(""); setCategory("stadium"); setSelected(entryKey(entry)); }} />
        </section>

        <aside aria-label="Search results" className="flex min-h-0 min-w-0 flex-col overflow-hidden border border-border bg-surface">
          <div className="shrink-0 border-b border-border px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="truncate font-anton text-xl">{location}</h2>
              {country && <select aria-label="Location filter" value={mode} onChange={event => {
                setMode(event.target.value === "based" ? "based" : "origin"); resetResults();
              }} className={filterClass}>
                <option value="origin">From here</option><option value="based">Based here</option>
              </select>}
            </div>
            <div className="mt-2 grid grid-cols-3 overflow-hidden rounded border border-border" role="group" aria-label="Result categories">
              {(["all", ...kinds] as const).map((key, index) => (
                <button type="button" key={key} aria-pressed={category === key}
                  onClick={() => { setCategory(key); resetResults(); }}
                  className={"min-w-0 px-1 py-1.5 text-[11px] font-semibold aria-pressed:bg-accent aria-pressed:text-[var(--on-accent)] hover:bg-accent/10 "
                    + (index < 3 ? "border-b border-border " : "") + (index % 3 !== 2 ? "border-r border-border" : "")}>
                  {key === "all" ? "All" : categories[key]} <span className="opacity-75">{key === "all" ? matches.length : counts[key]}</span>
                </button>
              ))}
            </div>
          </div>
          {current && <EntryPreview entry={current} origin={url} close={() => setSelected("")}
            mapPlace={mapPlace} showOnMap={() => {
              if (!mapPlace) return;
              setCountry(mapPlace.countries.includes(country) ? country : mapPlace.countries[0]);
              setRegion(mapPlace.region ?? "");
              setCity(mapPlace.city ?? "");
              setLimit(pageSize);
            }} />}
          <div className="min-h-0 flex-1 overflow-y-auto" aria-label="Matching records">
            {rows.slice(0, limit).map(entry => {
              const Icon = icons[entry.kind];
              return (
                <button type="button" key={entryKey(entry)} aria-pressed={entryKey(entry) === selected}
                  onClick={() => setSelected(entryKey(entry))}
                  className="flex w-full items-center gap-2.5 border-b border-hairline px-3 py-2 text-left hover:bg-accent/5 aria-pressed:bg-accent/10">
                  <Icon size={15} className="shrink-0 text-accent" aria-hidden="true" />
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-sm">{entry.name}</strong>
                    <span className="block truncate text-[11px] text-text-secondary">{entry.detail || categories[entry.kind]}</span>
                  </span>
                  <ChevronRight size={13} className="shrink-0 text-text-secondary" aria-hidden="true" />
                </button>
              );
            })}
            {!rows.length && <p role="status" className="p-4 text-sm text-text-secondary">{query ? "No results match this search." : "No game records for this selection."}</p>}
            {staffUnavailable && (category === "all" || category === "staff") && <p className="px-3 py-2 text-xs text-text-secondary">The external staff directory could not be loaded. Staff in this save are still listed.</p>}
            {rows.length > limit && <button type="button" onClick={() => setLimit(value => value + pageSize)}
              className="w-full border-b border-border p-2.5 text-xs font-bold text-accent hover:bg-accent/10">
              Show more · {limit} of {rows.length}
            </button>}
          </div>
        </aside>
      </div>
    </div>
  );
}

function entryKey(entry: IndexedEntry) { return entry.kind + ":" + entry.id; }
