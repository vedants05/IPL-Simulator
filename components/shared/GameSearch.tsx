"use client";

import { useTeamProfileNavigation } from "@/components/team/TeamProfileNavigationShell";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useState } from "react";
import { ArrowRight, Briefcase, FileText, Globe, History, MapPin, Shield, UserRound } from "lucide-react";
import { HOME_STADIUMS } from "@/lib/data/pitchCurator";
import { internationalMatchVenues } from "@/lib/data/internationalVenues";
import { smatMatchVenues } from "@/lib/data/smatVenues";
import { GAME_OVERVIEW_TABS, gameProfileHref, getGameSubTabs, getSubTabLabel, PLAYER_PROFILE_PARAM, STAFF_PROFILE_PARAM, type GameOverviewTab } from "@/lib/logic/gameNavigation";
import { loadStaffDirectory, type StaffDirectoryPayload } from "@/lib/logic/staffDirectoryClient";
import { getCachedTeamProfileCareer } from "@/lib/logic/teamProfileCareerCache";
import { useEditorAccess } from "@/lib/store/editorAccessStore";
import { useGameStore } from "@/lib/store/gameStore";
import type { ProfileModalMatch } from "@/components/player/PlayerProfileModal";
import { getPlayerProfilePresentation, playerProfilePageHref } from "@/components/player/PlayerProfilePresentation";

import { PlayerProfileEntry as PlayerProfile } from "@/components/player/PlayerProfileEntry";
const StaffProfile = dynamic(() => import("@/components/club/StaffManagementPage").then(module => module.LinkedStaffProfile), { ssr: false });

const RESULT_CATEGORIES = {
  team: { label: "Teams", keyword: "Team profile", icon: Shield },
  player: { label: "Players", keyword: "Player", icon: UserRound },
  retired: { label: "Retired players", keyword: "Retired player", icon: History },
  staff: { label: "Staff", keyword: "Staff", icon: Briefcase },
  stadium: { label: "Stadiums", keyword: "Stadium profile", icon: MapPin },
  page: { label: "Game pages", keyword: "Page", icon: FileText },
} as const;

type ResultCategory = keyof typeof RESULT_CATEGORIES;

type SearchResult = {
  label: string;
  category: ResultCategory;
  detail?: string;
  aliases?: string;
  destination: { href: string } | { kind: "player" | "staff"; id: string };
};

const combiningMarks = new RegExp("\\p{M}", "gu");
const wordSeparators = new RegExp("[^\\p{L}\\p{N}]+", "gu");

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(combiningMarks, "").toLowerCase().replace(wordSeparators, " ").trim();
}

function matchScore(label: string, aliases: string, query: string, words: string[]) {
  if (label === query || aliases === query) return 0;
  if (label.startsWith(query)) return 1;
  if (label.includes(query)) return 2;
  if (words.every(word => label.includes(word))) return 3;
  if (words.every(word => `${label} ${aliases}`.includes(word))) return 4;
  return -1;
}

export default function GameSearch({ seasonAvailable }: { seasonAvailable: boolean }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const router = useRouter();
  const openTeam = useTeamProfileNavigation();
  const listId = useId();
  const teams = useGameStore(state => state.teams);
  const players = useGameStore(state => state.players);
  const retiredPlayers = useGameStore(state => state.retiredPlayerSnapshots);
  const staff = useGameStore(state => state.careerStaff);
  const { enabled: editorEnabled } = useEditorAccess();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [directory, setDirectory] = useState<StaffDirectoryPayload["members"] | null>(null);
  const [directoryFailed, setDirectoryFailed] = useState(false);
  const normalizedQuery = normalizeSearch(query);
  const isOpen = focused && normalizedQuery.length >= 2;

  useEffect(() => {
    if (!isOpen || directory) return;
    let active = true;
    setDirectoryFailed(false);
    loadStaffDirectory().then(result => {
      if (active) setDirectory(result.members);
    }).catch(() => {
      if (active) setDirectoryFailed(true);
    });
    return () => { active = false; };
  }, [directory, isOpen]);

  const index = useMemo(() => {
    if (!isOpen) return [];
    const entries: SearchResult[] = [
      { label: "Auction", category: "page", destination: { href: "/game/auction" } },
      { label: "World Search", category: "page", aliases: "globe map world viewer", destination: { href: "/game/world-search" } },
    ];
    if (seasonAvailable) {
      for (const tab of Object.keys(GAME_OVERVIEW_TABS) as GameOverviewTab[]) {
        const { label: section } = GAME_OVERVIEW_TABS[tab];
        for (const subtab of getGameSubTabs(tab, editorEnabled)) {
          entries.push({
            label: subtab === "overview" ? section : getSubTabLabel(subtab),
            category: "page",
            detail: section,
            aliases: `${section} ${subtab}`,
            destination: { href: `/game/overview?tab=${tab}&subtab=${subtab}` },
          });
        }
      }
      for (const team of Object.values(teams)) {
        entries.push({
          label: team.name, category: "team", detail: team.shortName, aliases: team.shortName,
          destination: { href: `/game/teams/${encodeURIComponent(team.id)}` },
        });
      }
    }
    for (const player of Object.values(players)) {
      if (retiredPlayers[player.id]) continue;
      const team = player.currentTeamId ? teams[player.currentTeamId]?.shortName : undefined;
      entries.push({
        label: player.name, category: "player", detail: team,
        destination: { kind: "player", id: player.id },
      });
    }
    for (const player of Object.values(retiredPlayers)) {
      entries.push({
        label: player.name, category: "retired",
        destination: { kind: "player", id: player.id },
      });
    }
    const staffEntries = new Map<string, SearchResult>();
    for (const member of directory ?? []) {
      if (typeof member.full_name !== "string") continue;
      staffEntries.set(member.id, {
        label: member.full_name, category: "staff",
        aliases: typeof member.known_as === "string" ? member.known_as : undefined,
        destination: { kind: "staff", id: member.id },
      });
    }
    for (const member of Object.values(staff.generatedProfiles)) {
      staffEntries.set(member.id, {
        label: member.full_name, category: "staff", aliases: member.known_as ?? undefined,
        destination: { kind: "staff", id: member.id },
      });
    }
    for (const contract of Object.values(staff.contracts)) {
      staffEntries.set(contract.staffId, {
        label: contract.fullName, category: "staff", detail: contract.primaryRole.replaceAll("_", " "),
        aliases: staffEntries.get(contract.staffId)?.aliases,
        destination: { kind: "staff", id: contract.staffId },
      });
    }
    staffEntries.forEach(entry => entries.push(entry));
    const seenStadiums = new Set<string>();
    for (const stadium of [...HOME_STADIUMS, ...smatMatchVenues.all, ...internationalMatchVenues.all]) {
      if (seenStadiums.has(stadium.id)) continue;
      seenStadiums.add(stadium.id);
      const aliases = "aliases" in stadium && Array.isArray(stadium.aliases) ? stadium.aliases.join(" ") : "";
      entries.push({
        label: stadium.name,
        category: "stadium",
        detail: stadium.location,
        aliases: `${stadium.location} ${aliases} stadium profile`,
        destination: { href: `/game/stadiums/${stadium.id}` },
      });
    }
    return entries.map(entry => ({
      entry,
      label: normalizeSearch(entry.label),
      aliases: normalizeSearch(`${entry.aliases ?? ""} ${RESULT_CATEGORIES[entry.category].keyword} ${entry.detail ?? ""}`),
      exactAlias: normalizeSearch(entry.aliases ?? ""),
    }));
  }, [isOpen, directory, editorEnabled, players, retiredPlayers, seasonAvailable, staff.contracts, staff.generatedProfiles, teams]);

  const { groups, results } = useMemo(() => {
    const byCategory = new Map<ResultCategory, SearchResult[]>();
    if (!isOpen) return { groups: [], results: [] };
    const words = normalizedQuery.split(" ");
    const matches = index.flatMap(({ entry, label, aliases, exactAlias }) => {
      const score = exactAlias === normalizedQuery ? 0 : matchScore(label, aliases, normalizedQuery, words);
      return score < 0 ? [] : [{ entry, score }];
    }).sort((a, b) => a.score - b.score || a.entry.label.localeCompare(b.entry.label)).slice(0, 9);
    // The strongest match stays first, and keyboard navigation follows the grouped display.
    for (const { entry } of matches) {
      const group = byCategory.get(entry.category);
      if (group) group.push(entry);
      else byCategory.set(entry.category, [entry]);
    }
    const results: SearchResult[] = [];
    const groups = Array.from(byCategory, ([category, entries]) => {
      const start = results.length;
      results.push(...entries);
      return { category, entries, start };
    });
    return { groups, results };
  }, [index, isOpen, normalizedQuery]);

  const highlighted = Math.min(activeIndex, results.length - 1);
  const openResult = (entry: SearchResult) => {
    setQuery("");
    setFocused(false);
    setActiveIndex(0);
    const { destination } = entry;
    if (!("href" in destination) && destination.kind === "staff") {
      const origin = pathname.startsWith("/game/staff/")
        ? searchParams.get("returnTo") ?? "/game/overview"
        : gameProfileHref(pathname, searchParams.toString());
      openTeam(`/game/staff/${encodeURIComponent(destination.id)}?returnTo=${encodeURIComponent(origin)}`);
      return;
    }
    if (!("href" in destination) && destination.kind === "player" && getPlayerProfilePresentation() === "page") {
      const origin = pathname.startsWith("/game/players/")
        ? searchParams.get("returnTo") ?? "/game/overview"
        : gameProfileHref(pathname, searchParams.toString());
      openTeam(playerProfilePageHref(destination.id, origin));
      return;
    }
    if ("href" in destination && destination.href.startsWith("/game/teams/") && destination.href !== pathname) {
      openTeam(destination.href);
      return;
    }
    router.push("href" in destination ? destination.href : gameProfileHref(pathname, searchParams.toString(), destination), { scroll: false });
  };

  const playerId = pathname !== "/game/overview" ? searchParams.get(PLAYER_PROFILE_PARAM) : null;
  const staffId = searchParams.get(STAFF_PROFILE_PARAM);
  const { saveId, userTeamId } = useGameStore.getState();
  const fixtures = playerId || staffId
    ? getCachedTeamProfileCareer<{ fixtures: ProfileModalMatch[] }>(saveId, userTeamId)?.fixtures
    : undefined;
  const closeProfile = () => router.replace(gameProfileHref(pathname, searchParams.toString()), { scroll: false });

  return (
    <>
      <div className="app-game-search relative w-[176px] shrink-0">
        <Link
          href="/game/world-search"
          prefetch={false}
          aria-label="World Search"
          aria-current={pathname === "/game/world-search" ? "page" : undefined}
          title="World Search"
          className="absolute inset-y-0.5 left-0.5 z-10 flex w-6 items-center justify-center rounded text-text-secondary hover:bg-accent/15 hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent aria-[current=page]:text-accent"
          onClick={(event) => {
            setFocused(false);
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (pathname !== "/game/world-search") {
              router.push("/game/world-search");
            }
          }}
        >
          <Globe size={14} aria-hidden="true" />
        </Link>
        <input
          aria-label="Search the game"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={isOpen ? listId : undefined}
          aria-activedescendant={isOpen && highlighted >= 0 ? `${listId}-${highlighted}` : undefined}
          autoComplete="off"
          placeholder="Search the game"
          value={query}
          onFocus={() => setFocused(true)}
          onClick={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChange={event => {
            setQuery(event.target.value);
            setFocused(true);
            setActiveIndex(0);
          }}
          onKeyDown={event => {
            if (event.key === "Escape" && isOpen) {
              event.preventDefault();
              setFocused(false);
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              if (!isOpen) {
                setFocused(true);
                setActiveIndex(0);
              } else if (results.length) {
                const direction = event.key === "ArrowDown" ? 1 : -1;
                setActiveIndex((highlighted + direction + results.length) % results.length);
              }
            } else if (event.key === "Enter" && isOpen && results[highlighted]) {
              event.preventDefault();
              openResult(results[highlighted]);
            }
          }}
          className="h-7 w-full rounded border border-border bg-surface pl-7 pr-2 text-[11px] text-text-primary placeholder:text-text-secondary focus:border-accent focus:outline-none"
        />
        {isOpen && (
          <div className="absolute left-0 top-full z-[80] mt-1.5 w-[352px] overflow-hidden rounded-xl border border-border bg-surface text-text-primary shadow-2xl">
            <div className="flex items-center justify-between border-b border-border bg-bg px-3 py-2">
              <span className="font-space-mono text-[9px] font-bold uppercase tracking-wider">Search results</span>
              {results.length > 0 && <span className="font-space-mono text-[9px] text-text-secondary">{results.length} shown</span>}
            </div>
            <div id={listId} role="listbox" aria-label="Game search results" className="divide-y divide-border/70 px-2">
              {groups.map(({ category, entries, start }) => {
                const { label, icon: Icon } = RESULT_CATEGORIES[category];
                const headingId = `${listId}-${category}`;
                return (
                  <div key={category} role="group" aria-labelledby={headingId} className="py-1.5">
                    <div id={headingId} className="flex items-center gap-1.5 px-2 pb-1 font-space-mono text-[9px] font-bold uppercase tracking-wider text-text-secondary">
                      <Icon size={13} aria-hidden="true" className="text-accent" />
                      {label}
                    </div>
                    {entries.map((entry, offset) => {
                      const index = start + offset;
                      const selected = highlighted === index;
                      return (
                        <div
                          key={"href" in entry.destination ? entry.destination.href : entry.destination.id}
                          id={`${listId}-${index}`}
                          role="option"
                          aria-selected={selected}
                          onMouseMove={() => setActiveIndex(index)}
                          onMouseDown={event => event.preventDefault()}
                          onClick={() => openResult(entry)}
                          className={`flex min-h-8 cursor-pointer items-center gap-2 rounded-md border px-2 py-1 text-xs ${selected ? "border-accent/30 bg-accent/15" : "border-transparent"}`}
                        >
                          <span className="min-w-0 flex-1 truncate font-semibold">{entry.label}</span>
                          {entry.detail && <span className="max-w-[45%] truncate rounded border border-border/70 bg-bg px-1.5 py-0.5 text-[9px] capitalize text-text-secondary">{entry.detail}</span>}
                          <ArrowRight size={13} aria-hidden="true" className={`shrink-0 text-accent ${selected ? "" : "invisible"}`} />
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
            {results.length > 0 ? (
              <div aria-hidden="true" className="flex gap-3 border-t border-border bg-bg px-3 py-2 font-space-mono text-[9px] text-text-secondary">
                <span>↑ ↓ Navigate</span><span>Enter Open</span><span>Esc Close</span>
              </div>
            ) : (
              <p role="status" className="px-3 py-4 text-xs text-text-secondary">
                {!directory && !directoryFailed ? "Checking the staff directory…" : "No matches found"}
              </p>
            )}
          </div>
        )}
      </div>
      {playerId && <PlayerProfile playerId={playerId} customFixtures={fixtures} onClose={closeProfile}
        onOpenPlayer={id => router.replace(gameProfileHref(pathname, searchParams.toString(), { kind: "player", id }), { scroll: false })} />}
      {staffId && <StaffProfile staffId={staffId} customFixtures={fixtures} onClose={closeProfile} />}
    </>
  );
}
