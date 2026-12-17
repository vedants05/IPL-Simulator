"use client";

import { useState } from "react";
import type { Player, Team } from "@/lib/types";
import type { SmatCareerState } from "@/lib/logic/smat";
import type { InternationalCareerState } from "@/lib/logic/international";
import { getAuctionRating } from "@/lib/logic/auctionMarket";
import s from "./AuctionPlan.module.css";

const lists = ["Domestic Youth", "Domestic Experienced", "IPL Squad Players", "Intl New Players"] as const;
const pageSize = 3;
const maxPages = 5;

export default function MiniScouting({ pool, teams, smat, international, shortlist, open, toggle }: {
  pool: Player[]; teams: Record<string, Team>; smat: SmatCareerState;
  international: InternationalCareerState | null; shortlist: string[];
  open: (id: string) => void; toggle: (id: string) => void;
}) {
  const [list, setList] = useState<(typeof lists)[number]>(lists[0]);
  const [page, setPage] = useState(0);
  const internationalProfiles = new Map(Object.values(international?.profiles ?? {})
    .map(profile => [profile.fullPlayerId, profile]));
  const entries = pool.flatMap(player => {
    const domestic = smat.activeSeason?.playerStats["full:" + player.id];
    const profile = internationalProfiles.get(player.id);
    const stats = profile ? international?.careerStats[profile.id] : undefined;
    const matches = Math.max(stats?.matches ?? 0, player.t20iStats?.matches ?? 0);
    const ability = getAuctionRating(player);
    const club = teams[player.currentTeamId ?? ""];
    if (list === "Intl New Players") {
      if (!matches || matches > 10) return [];
      return [{ player, detail: matches + " T20I apps", score: ability + (stats?.runs ?? 0) / 30 + (stats?.wickets ?? 0) }];
    }
    if (list === "IPL Squad Players") {
      if (!club?.squad.includes(player.id)) return [];
      return [{ player, detail: club.shortName + " · Likely release", score: ability }];
    }
    const youth = list === "Domestic Youth";
    if (player.nationality !== "Indian" || (youth ? player.age > 23 : player.age < 24)) return [];
    const potential = Math.max(player.potentialBatting, player.potentialBowling);
    const form = domestic?.matches ? [domestic.runs ? domestic.runs + " runs" : "", domestic.wickets ? domestic.wickets + " wkts" : ""].filter(Boolean).join(" · ") : "";
    return [{
      player,
      detail: "Age " + player.age + (form ? " · SMAT " + form : ""),
      score: (youth ? potential * .65 + ability * .35 : ability) + Math.min(12, (domestic?.runs ?? 0) / 45 + (domestic?.wickets ?? 0) * .7),
    }];
  }).sort((a, b) => b.score - a.score || a.player.name.localeCompare(b.player.name))
    .slice(0, pageSize * maxPages);
  const pages = Math.max(1, Math.ceil(entries.length / pageSize));
  const current = Math.min(page, pages - 1);
  return <section className={s.miniScouting} aria-label="Mini Scouting">
    <h3>Mini Scouting {pages > 1 && <small className={s.generalPagination}>
      <button aria-label="Previous scouting players" disabled={!current} onClick={() => setPage(current - 1)}>←</button>
      {current + 1}/{pages}
      <button aria-label="Next scouting players" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>→</button>
    </small>}</h3>
    <div className={s.scoutingLists} role="group" aria-label="Scouting list">
      {lists.map(option => <button key={option} type="button" aria-pressed={list === option}
        onClick={() => { setList(option); setPage(0); }}>{option}</button>)}
    </div>
    <div className={s.scoutingRows}>
      {entries.slice(current * pageSize, (current + 1) * pageSize).map(({ player, detail }) => {
        const selected = shortlist.includes(player.id);
        return <div className={s.scoutingRow} key={player.id}>
          <div>
            <button className={s.scoutingName} onClick={() => open(player.id)}>{player.name}</button>
            <small>{player.role} · {detail}</small>
          </div>
          <button type="button" aria-pressed={selected} onClick={() => toggle(player.id)}>
            {selected ? "✓ Shortlisted" : "+ Shortlist"}
          </button>
        </div>;
      })}
      {!entries.length && <p>No matching auction prospects yet.</p>}
    </div>
  </section>;
}
