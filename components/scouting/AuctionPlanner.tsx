"use client";

import { useMemo, useState } from "react";
import type { AuctionState, Player, Team } from "@/lib/types";
import type { SmatCareerState } from "@/lib/logic/smat";
import type { InternationalCareerState } from "@/lib/logic/international";
import type { ScoutingReport } from "@/lib/logic/scoutingAssignments";
import { getBestPlayerScoutingReport, getPlayerScoutingConfidence } from "@/lib/logic/scoutingAssignments";
import { estimateAuctionValue } from "@/lib/logic/auctionValueEstimate";
import { getAuctionTypeForSeason } from "@/lib/logic/auctionCycle";
import { evaluateMiniAuctionRetention } from "@/lib/logic/miniAuctionRetention";
import AuctionPlan from "./AuctionPlan";
import AuctionTrends, { collectAuctionSales } from "./AuctionTrends";

type Props = {
  players: Record<string, Player>; teams: Record<string, Team>; team: Team;
  auction: AuctionState | null; season: number; saveId: string; shortlist: string[];
  reports: ScoutingReport[]; smat: SmatCareerState; international: InternationalCareerState | null;
  archives: Array<{ season: number; minorRecordAuctionSales?: Array<{playerId: string; teamId: string; price: number}> }>;
  toggle: (id: string) => void; open: (id: string) => void; analyse: (id: string) => void;
};

const money = (lakhs: number) => `₹${(lakhs / 100).toFixed(2)} Cr`;
const tabs = ["Overview", "Shortlist", "Alumni", "Auction Trends", "Auction Plan"] as const;
const control = "rounded border border-border bg-surface px-2 py-1.5 text-xs text-text-primary";

export default function AuctionPlanner(p: Props) {
  const [tab, setTab] = useState<typeof tabs[number]>("Overview");
  const players = useMemo(() => Object.values(p.players).filter(player => !player.isIplRetired), [p.players]);
  const squad = p.team.squad.map(id => p.players[id]).filter((player): player is Player => !!player);
  const targets = p.shortlist.map(id => p.players[id]).filter((player): player is Player => !!player);
  const planningAuction = p.auction && p.auction.phase !== "completed" ? p.auction : null;
  const planSeason = planningAuction?.season ?? p.season + 1;
  const planType = planningAuction?.type ?? getAuctionTypeForSeason(planSeason);
  const roles = ["WK-Batsman", "Batsman", "All-Rounder", "Pace Bowler", "Spin Bowler"];
  const needs = roles.map(name => ({ name, count: squad.filter(player => player.role === name).length,
    target: name === "WK-Batsman" ? 2 : name === "Batsman" ? 5 : name === "All-Rounder" ? 3 : 4 }));
  const value = (player: Player) => estimateAuctionValue(player, p.players, p.teams, p.auction, p.season);
  const priceRange = (player: Player) => { const estimate = value(player); return `${money(estimate.low)}–${money(estimate.high)}`; };
  const smatStats = (player: Player) => p.smat.activeSeason?.playerStats[`full:${player.id}`];
  const internationalStats = (player: Player) => {
    const profile = Object.values(p.international?.profiles ?? {}).find(item => item.fullPlayerId === player.id);
    return profile ? p.international?.seasonStats[profile.id] : undefined;
  };
  const performance = (player: Player) => {
    const domestic = smatStats(player);
    const international = internationalStats(player);
    if (domestic?.matches) return { competition: "SMAT", ...domestic };
    if (international?.matches) return { competition: "International", ...international };
    return null;
  };
  const ranked = useMemo(() => {
    const internationalByPlayer = new Map(Object.values(p.international?.profiles ?? {}).filter(x => x.fullPlayerId).map(x => [x.fullPlayerId!, p.international?.seasonStats[x.id]]));
    return players.map(player => {
      const domestic = p.smat.activeSeason?.playerStats[`full:${player.id}`];
      const international = internationalByPlayer.get(player.id);
      return { player, score: (domestic?.runs ?? 0) + (domestic?.wickets ?? 0) * 24 + (international?.runs ?? 0) + (international?.wickets ?? 0) * 24 };
    }).sort((a, b) => b.score - a.score || a.player.name.localeCompare(b.player.name));
  }, [players, p.smat, p.international]);
  const alumni = ranked.map(row => row.player).filter(player => player.currentTeamId !== p.team.id && player.iplHistory.some(entry => entry.teamId === p.team.id));
  const sales = useMemo(() => collectAuctionSales([...p.archives.flatMap(archive => (archive.minorRecordAuctionSales ?? []).map(sale => ({ ...sale, season: archive.season }))),
    ...(p.auction?.saleHistory ?? []).map(sale => ({ ...sale, season: p.auction!.season }))]), [p.archives, p.auction]);
  const stories = ranked.filter(row => row.score > 0).slice(0, 6);
  const likelyReleases = useMemo(() => Object.values(p.teams)
    .filter(team => team.id !== p.team.id)
    .flatMap(team => team.squad.map(id => p.players[id])
      .filter((player): player is Player => !!player && !player.isIplRetired && player.currentTeamId === team.id)
      .map(player => ({ player, evaluation: evaluateMiniAuctionRetention(player, team, p.players, p.season + 1) })))
    .filter(({ evaluation }) => !evaluation.shouldKeep && !evaluation.mandatory)
    .sort((a, b) => a.evaluation.value - b.evaluation.value || a.player.name.localeCompare(b.player.name))
    .slice(0, 4), [p.teams, p.team.id, p.players, p.season]);
  const chosenTalent = new Set<string>();
  const talentGroups = [
    { label: "Domestic", qualifies: (player: Player) => player.nationality === "Indian" && !player.isCapped },
    { label: "Overseas", qualifies: (player: Player) => player.nationality === "Overseas" },
    { label: "Prospects", qualifies: (player: Player) => player.age <= 23 },
  ].map(group => {
    const selection = ranked.find(({ player, score }) => score > 0 && group.qualifies(player) && !chosenTalent.has(player.id))
      ?? ranked.find(({ player }) => group.qualifies(player) && !chosenTalent.has(player.id));
    if (selection) chosenTalent.add(selection.player.id);
    return { ...group, player: selection?.player };
  });
  const card = "min-h-0 rounded-lg border border-border bg-surface p-3";
  const nameButton = (player: Player) => <button onClick={() => p.open(player.id)} className="text-left font-bold hover:text-accent hover:underline">{player.name}</button>;
  const playerCard = (player: Player) => {
    const form = performance(player);
    const report = getBestPlayerScoutingReport(p.reports, player.id);
    const confidence = getPlayerScoutingConfidence(p.reports, player.id);
    return <div key={player.id} className="rounded border border-border/40 bg-black/[.025] p-2">
      <div className="flex items-start justify-between gap-2">{nameButton(player)}<button onClick={() => p.toggle(player.id)} className={control}>{p.shortlist.includes(player.id) ? "Remove" : "+ Shortlist"}</button></div>
      <p className="mt-1 text-text-secondary">{player.age} · {player.role} · {player.currentTeamId ?? "Unattached"} · {player.nationality}</p>
      <p className="mt-1">{form ? `${form.competition} · ${form.matches} matches · ${form.runs} runs · ${form.wickets} wickets` : `IPL career · ${player.iplStats.matches} matches · ${player.iplStats.runs} runs · ${player.iplStats.wickets} wickets`}</p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-1"><span className="font-bold text-accent">{priceRange(player)}</span>
        <span className="text-text-secondary">{report ? `Scouted ${confidence}% · ability ${report.currentAbilityRange[0]}–${report.currentAbilityRange[1]}` : "No scouting report"}</span>
        <button onClick={() => p.analyse(player.id)} className="font-bold text-accent hover:underline">Analyse →</button></div>
    </div>;
  };

  return <div className="flex h-full min-h-0 flex-col p-3 text-xs">
    <nav className={`flex shrink-0 items-center gap-1 border-b border-border ${tab === "Auction Trends" ? "flex-wrap" : "overflow-x-auto"}`}>
      {tabs.map(item => <button key={item} onClick={() => setTab(item)} aria-pressed={tab === item} className={`shrink-0 border-b-2 px-4 py-2 font-space-mono text-[10px] font-bold uppercase ${tab === item ? "border-accent text-accent" : "border-transparent"}`}>{item}</button>)}
      <div className={`ml-auto flex items-center gap-x-4 gap-y-1 pl-4 font-space-mono text-[10px] ${tab === "Auction Trends" ? "flex-wrap" : "shrink-0"}`}><span>Purse <b>{money(p.team.remainingPurse)}</b></span><span>Squad <b>{squad.length}/{p.team.maxSquadSize}</b></span><span>Shortlist <b>{targets.length}</b></span><span>{p.auction ? `${p.auction.season} ${p.auction.type}` : "Auction details pending"}</span></div>
    </nav>
    <main className={`min-h-0 flex-1 pt-3 ${tab === "Shortlist" || tab === "Alumni" ? "overflow-auto" : "overflow-hidden"}`}>
      {tab === "Overview" && <div className="grid h-full min-h-0 grid-cols-3 grid-rows-[minmax(85px,0.65fr)_minmax(0,1.6fr)_minmax(0,1fr)] gap-3">
        <section className={card}><h3 className="font-anton text-base uppercase">Auction budget</h3><p className="mt-2 font-anton text-2xl text-accent">{money(p.team.remainingPurse)}</p><p>Spent {money(p.team.spentAmount)} · {squad.length}/{p.team.maxSquadSize} squad places</p><p>Overseas {squad.filter(x => x.nationality === "Overseas").length}/{p.team.overseasPlayersMax}</p></section>
        <section className={card}><h3 className="font-anton text-base uppercase">Squad needs</h3>{needs.filter(x => x.count < x.target).map(x => <p key={x.name} className="mt-1">{x.name} <b>{x.count}/{x.target}</b></p>)}{needs.every(x=>x.count>=x.target) && <p>Role depth targets met.</p>}</section>
        <section className={card}><h3 className="font-anton text-base uppercase">Market snapshot</h3><p className="mt-2">{sales.length} recorded auction sales</p><p>{targets.length} shortlisted</p><button onClick={() => setTab("Auction Trends")} className="mt-2 font-bold text-accent">View trends →</button></section>
        <section className={card+" col-span-2 overflow-hidden"}><div className="flex justify-between"><h3 className="font-anton text-base uppercase">Potential releases</h3><span className="text-text-secondary">Next mini auction · forecast</span></div><div className="mt-2 grid h-[calc(100%-28px)] grid-cols-2 grid-rows-2 gap-2">{likelyReleases.map(({player})=>playerCard(player))}</div>{!likelyReleases.length && <p className="mt-2 text-text-secondary">No likely releases identified.</p>}</section>
        <section className={card+" overflow-hidden"}><h3 className="font-anton text-base uppercase">Recruitment feed</h3>{stories.slice(0,4).map(({player}) => { const form=performance(player); return <div key={player.id} className="flex items-center justify-between gap-2 border-b border-border/20 py-1"><div className="min-w-0"><b className="font-space-mono text-[10px] text-accent">{form?.competition} WATCH</b><p>{nameButton(player)} · {form?.runs} runs and {form?.wickets} wickets in {form?.matches} matches.</p></div><button onClick={()=>p.toggle(player.id)} className={control+" shrink-0"}>{p.shortlist.includes(player.id)?"Remove":"+ Shortlist"}</button></div>; })}{!stories.length && <p className="mt-2 text-text-secondary">Competition performances will appear here as matches are played.</p>}</section>
        <section className={card+" col-span-3 overflow-hidden"}><div className="flex justify-between"><h3 className="font-anton text-base uppercase">Talent to watch</h3></div><div className="mt-1 grid grid-cols-3 gap-2">{talentGroups.map(({label,player})=><div key={label}><b className="font-space-mono text-accent">{label}</b>{player?playerCard(player):<p className="text-text-secondary">No player available.</p>}</div>)}</div></section>
      </div>}
      {(tab === "Shortlist" || tab === "Alumni") && (() => {
        const list = tab === "Shortlist" ? targets : alumni;
        return list.length ? <section className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="border-b border-border font-space-mono text-[10px] uppercase text-text-secondary"><tr>
              <th className="px-3 py-2">Player</th><th className="px-3 py-2">Age</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">Team</th>
              <th className="px-3 py-2">{tab === "Alumni" ? "Last club season" : "Scouting"}</th><th className="px-3 py-2">Estimated value</th><th className="px-3 py-2"><span className="sr-only">Actions</span></th>
            </tr></thead>
            <tbody>{list.map(player => {
              const report = getBestPlayerScoutingReport(p.reports, player.id);
              const confidence = getPlayerScoutingConfidence(p.reports, player.id);
              const lastSeason = player.iplHistory.filter(entry => entry.teamId === p.team.id).map(entry => entry.season).sort().at(-1);
              return <tr key={player.id} className="border-b border-border/20 last:border-0 hover:bg-black/[.025]">
                <td className="px-3 py-2.5">{nameButton(player)}</td><td className="px-3 py-2.5">{player.age}</td><td className="px-3 py-2.5">{player.role}</td>
                <td className="px-3 py-2.5">{player.currentTeamId ?? "Unattached"}</td>
                <td className="px-3 py-2.5">{tab === "Alumni" ? lastSeason ?? "—" : report ? `${confidence}% · ${report.currentAbilityRange[0]}–${report.currentAbilityRange[1]}` : "No report"}</td>
                <td className="px-3 py-2.5 font-bold text-accent">{priceRange(player)}</td><td className="px-3 py-2.5 text-right"><div className="flex justify-end gap-2">
                  <button onClick={() => p.analyse(player.id)} className="font-bold text-accent hover:underline">Analyse</button>
                  <button onClick={() => p.toggle(player.id)} className={control}>{p.shortlist.includes(player.id) ? "Remove" : "+ Shortlist"}</button>
                </div></td>
              </tr>;
            })}</tbody>
          </table>
        </section> : <p className="p-4 text-text-secondary">{tab === "Shortlist" ? "Your shortlist is empty." : "No former players found."}</p>;
      })()}
      {tab === "Auction Trends" && <AuctionTrends sales={sales} players={p.players} purse={p.team.remainingPurse} />}
      {tab === "Auction Plan" && <AuctionPlan key={JSON.stringify([p.saveId, p.team.id, planSeason])}
        {...p} year={planSeason} type={planType} />}
    </main>
  </div>;
}
