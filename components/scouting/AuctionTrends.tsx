"use client";

import { useMemo, useState } from "react";
import type { Player } from "@/lib/types";
import styles from "./AuctionTrends.module.css";

const roles = [
  { id: "WK-Batsman", label: "Wicketkeeper-batter" },
  { id: "Batsman", label: "Batter" },
  { id: "All-Rounder", label: "All-rounder" },
  { id: "Pace Bowler", label: "Pace bowler" },
  { id: "Spin Bowler", label: "Spin bowler" },
] as const;

type Role = typeof roles[number]["id"];
type Sale = { season: number; playerId: string; price: number };
type Band = { count: number; lower: number; median: number; upper: number };

const money = (lakhs: number) => `₹${(lakhs / 100).toFixed(2)} Cr`;

function percentile(sorted: number[], fraction: number) {
  const position = (sorted.length - 1) * fraction;
  const index = Math.floor(position);
  return Math.round(sorted[index] + ((sorted[index + 1] ?? sorted[index]) - sorted[index]) * (position - index));
}

function priceBand(prices: number[]): Band | null {
  if (!prices.length) return null;
  const sorted = [...prices].sort((a, b) => a - b);
  return { count: sorted.length, lower: percentile(sorted, .25), median: percentile(sorted, .5), upper: percentile(sorted, .75) };
}

export function collectAuctionSales(sales: Sale[]): Sale[] {
  const records = new Map<string, Sale>();
  for (const sale of sales) {
    if (!Number.isFinite(sale.price) || sale.price <= 0) continue;
    records.set(`${sale.season}/${sale.playerId}`, sale);
  }
  return Array.from(records.values());
}

export default function AuctionTrends({ sales, players, purse }: { sales: Sale[]; players: Record<string, Player>; purse: number }) {
  const [editionOffset, setEditionOffset] = useState(0);
  const [role, setRole] = useState<Role>("Pace Bowler");
  const editions = useMemo(() => Array.from(new Set(sales.map(sale => sale.season))).sort((a, b) => b - a), [sales]);
  const editionIndex = Math.min(editionOffset, Math.max(0, editions.length - 1));
  const edition = editions[editionIndex];
  const previousEdition = editions[editionIndex + 1];
  const market = useMemo(() => roles.map(definition => {
    const prices = sales.filter(sale => players[sale.playerId]?.role === definition.id);
    return {
      ...definition,
      band: priceBand(prices.filter(sale => sale.season === edition).map(sale => sale.price)),
      previous: priceBand(prices.filter(sale => sale.season === previousEdition).map(sale => sale.price)),
    };
  }), [sales, players, edition, previousEdition]);

  const selected = market.find(item => item.id === role)!;
  const maximum = Math.max(1, ...market.map(item => item.band?.upper ?? 0));
  const roleCases = selected.band ? selected.band.count >= 3 ? [
    { label: "Lower quartile", value: selected.band.lower },
    { label: "Median", value: selected.band.median },
    { label: "Upper quartile", value: selected.band.upper },
  ] : [{ label: "Recorded median", value: selected.band.median }] : [];
  const movements = market.flatMap(item => {
    if (!item.band || item.band.count < 3 || !item.previous || item.previous.count < 3) return [];
    const change = item.band.median - item.previous.median;
    return [{ id: item.id, label: item.label, change }];
  }).sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 3);
  const marketSplit = [
    { nationality: "Indian", label: "Domestic signings" },
    { nationality: "Overseas", label: "Overseas signings" },
  ].flatMap(({ nationality, label }) => {
    const band = priceBand(sales.filter(sale => sale.season === edition && players[sale.playerId]?.nationality === nationality)
      .map(sale => sale.price));
    return band ? [{ label, band }] : [];
  });

  return <section aria-label="Auction Trends dashboard" className={styles.dashboard}>
    <section className={`${styles.panel} ${styles.market} rounded-lg border border-border bg-surface`}>
      <header className={styles.heading}>
        <h3>Prices by role</h3>
        {edition !== undefined && <div className={styles.editions}>
          <button type="button" aria-label="Older auction" disabled={editionIndex >= editions.length - 1}
            onClick={() => setEditionOffset(editionIndex + 1)}>←</button>
          <strong aria-live="polite">{edition} auction</strong>
          <button type="button" aria-label="Newer auction" disabled={editionIndex === 0}
            onClick={() => setEditionOffset(editionIndex - 1)}>→</button>
        </div>}
      </header>
      {edition === undefined ? <p className={styles.note}>Role benchmarks will appear after the first auction records a sale.</p> :
        <div className={styles.rows}>
          {market.map(item => (
            <button type="button" key={item.id} className={styles.role} aria-pressed={role === item.id} onClick={() => setRole(item.id)}>
              <span className={styles.roleTitle}><strong>{item.label}</strong>
                <span className={styles.note}>{item.band ? `${item.band.count} sales` : "No sales"}</span>
              </span>
              {item.band && <>
                <span className={styles.price}><strong>{money(item.band.median)}</strong><span className={styles.note}>median</span></span>
                <span className={styles.band}>
                  {item.band.count >= 3 ? <>
                    <span className={styles.track} aria-hidden="true">
                      <i style={{ left: `${item.band.lower / maximum * 100}%`, width: `${(item.band.upper - item.band.lower) / maximum * 100}%` }} />
                      <b style={{ left: `${item.band.median / maximum * 100}%` }} />
                    </span>
                    <span>{money(item.band.lower)}–{money(item.band.upper)}</span>
                  </> : <span className={styles.note}>Small sample</span>}
                </span>
              </>}
            </button>
          ))}
        </div>}
      <p className={styles.note}>Ranges cover the middle 50% of recorded prices. Select a role to check it against your purse.</p>
    </section>

    <section className={`${styles.panel} ${styles.budget} rounded-lg border border-border bg-surface`}>
      <header className={styles.heading}><h3>Purse check</h3><strong>{money(purse)} available</strong></header>
      <div className={styles.budgetHero}><span>{selected.label}</span><strong>{selected.band ? money(selected.band.median) : "—"}</strong>
        <p>{selected.band ? `${edition} median · ${selected.band.count} recorded sales` : "No recorded sales for this role"}</p>
      </div>
      {roleCases.length > 0 && <ul className={styles.cases}>
        {roleCases.map(({ label, value }) => {
          const remaining = purse - value;
          return <li key={label}><span>{label}</span><strong>{money(value)}</strong>
            <span className={remaining < 0 ? styles.over : styles.note}>{money(Math.abs(remaining))} {remaining < 0 ? "short" : "left"}</span></li>;
        })}
      </ul>}
      <p className={styles.note}>Historical prices for one signing, measured against your current purse.</p>
    </section>

    <section className={`${styles.panel} ${styles.movement} rounded-lg border border-border bg-surface`}>
      <header className={styles.heading}><h3>{movements.length ? "Market movement" : "Domestic and overseas prices"}</h3>
        {movements.length > 0 ? <strong>{edition} vs {previousEdition} · median price</strong>
          : edition !== undefined && <strong>{edition} · median price</strong>}
      </header>
      {movements.length ? <div className={styles.changes}>
        {movements.map(({ id, label, change }) => <div key={id}><span>{label}</span>
          <strong>{change > 0 ? "↑ " : change < 0 ? "↓ " : ""}{change === 0 ? "Unchanged" : money(Math.abs(change))}</strong></div>)}
      </div> : marketSplit.length ? <div className={styles.changes}>
        {marketSplit.map(({ label, band }) => <div key={label}>
          <span>{label} · {band.count}</span><strong>{money(band.median)}</strong>
        </div>)}
      </div> : <p className={styles.note}>Price comparisons appear once sales are recorded.</p>}
    </section>
  </section>;
}
