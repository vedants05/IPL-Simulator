"use client";
import { MatchAvailabilityMarker } from "@/components/shared/MatchAvailabilityMarker";
import { useState, useEffect } from "react";
import { useGameStore } from "@/lib/store/gameStore";
import {
  formatPrice,
  getTotalPurseLakhs,
  getMaxCappedRetentions,
  getMaxUncappedRetentions,
  getMaxTotalRetentions,
  getPlayerRetentionCost,
  calculateTotalRetentionCost,
} from "@/lib/logic/auctionRules";
import MiniRetentionPhase from "./mini-retention";

export default function RetentionPhase() {
  const auctionType = useGameStore((state) => state.auction?.type);
  if (auctionType === "mini") return <MiniRetentionPhase />;
  return <MegaRetentionPhase />;
}

function MegaRetentionPhase() {
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    setIsDark(document.documentElement.classList.contains("dark"));
    const observer = new MutationObserver(() => {
      setIsDark(document.documentElement.classList.contains("dark"));
    });
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  const teams = useGameStore((state) => state.teams);
  const players = useGameStore((state) => state.players);
  const userTeamId = useGameStore((state) => state.userTeamId);
  const currentSeason = useGameStore((state) => state.currentSeason);
  const retainPlayer = useGameStore((s) => s.retainPlayer);
  const releaseRetention = useGameStore((s) => s.releaseRetention);
  const confirmRetentions = useGameStore((s) => s.confirmRetentions);

  const autoRetainPlayers = useGameStore((s) => s.autoRetainPlayers);

  const userTeam = teams[userTeamId];
  if (!userTeam) return null;

  const squadPlayers = userTeam.squad
    .map((id) => players[id])
    .filter(Boolean)
    .sort((a, b) => {
      const rA = Math.max(a.currentBatting || 0, a.currentBowling || 0);
      const rB = Math.max(b.currentBatting || 0, b.currentBowling || 0);
      return rB - rA;
    });

  const retainedIds = userTeam.retainedPlayers;
  const totalCost = calculateTotalRetentionCost(retainedIds, players);
  const purseAfter = getTotalPurseLakhs() - totalCost;
  const rtmCards = Math.max(0, getMaxTotalRetentions() - retainedIds.length);

  const cappedCount = retainedIds.filter((id) => {
    const p = players[id];
    return p?.isCapped || p?.nationality === "Overseas";
  }).length;
  const uncappedCount = retainedIds.length - cappedCount;

  return (
    <div className="app-theme-background h-[calc(100vh-3rem)] flex flex-col bg-bg text-text-primary overflow-hidden">
      {/* Header */}
      <div className="border-b-2 border-border px-8 py-6 shrink-0">
        <div className="font-space-mono font-bold text-[10px] tracking-[.16em] text-text-secondary mb-2 uppercase">
          Mega Auction {currentSeason} · Pre-Season
        </div>
        <h1 className="font-anton text-[44px] leading-none text-text-primary uppercase">
          Select Retentions
        </h1>
        <p className="font-barlow text-[13px] text-text-secondary mt-2">
          Up to {getMaxTotalRetentions()} players (max {getMaxCappedRetentions()} capped/overseas · max {getMaxUncappedRetentions()} uncapped Indian). Each retention deducts from your {formatPrice(getTotalPurseLakhs())} purse.
        </p>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Player list */}
        <div className="flex-1 overflow-y-auto" style={{ borderRight: "2px solid var(--hairline)" }}>
          <div className="border-b-2 border-border px-6 py-3 bg-surface">
            <span className="font-space-mono font-bold text-[10px] tracking-widest text-text-secondary uppercase">
              {userTeam.name} — {squadPlayers.length} players
            </span>
          </div>

          {squadPlayers.map((player) => {
            const retainedIdx = retainedIds.indexOf(player.id);
            const isRetained = retainedIdx !== -1;
            const tradeCommitment = player.megaTradeRetentionSeason === currentSeason && player.lastTradedToTeamId === userTeamId;
            const slot = isRetained ? retainedIdx + 1 : null;
            const cost = getPlayerRetentionCost(player.id, retainedIds, players);

            const isPlayerCapped = player.isCapped || player.nationality === "Overseas";
            const canAdd =
              !isRetained &&
              retainedIds.length < getMaxTotalRetentions() &&
              (isPlayerCapped ? cappedCount < getMaxCappedRetentions() : uncappedCount < getMaxUncappedRetentions());

            return (
              <div
                key={player.id}
                className={`flex items-center justify-between px-6 py-4 ${isRetained ? "bg-marquee" : ""}`}
                style={{ borderBottom: "1px solid rgba(22,19,15,.12)" }}
              >
                <div className="flex items-center gap-4">
                  {isRetained ? (
                    <div
                      className="w-7 h-7 rounded-full flex items-center justify-center font-space-mono font-bold text-[11px] shrink-0"
                      style={{ backgroundColor: "var(--team-primary, var(--ink))", color: "var(--team-accent-text, #ffffff)" }}
                    >
                      {slot}
                    </div>
                  ) : (
                    <div className="w-7 h-7 rounded-full border-2 border-border flex items-center justify-center text-text-secondary text-xs shrink-0">
                      —
                    </div>
                  )}
                  <div>
                    <div className="flex flex-wrap items-center gap-1 font-barlow font-semibold text-[14px] text-text-primary">{player.name}<MatchAvailabilityMarker playerId={player.id} season={currentSeason} auction /></div>
                    <div className="font-space-mono text-[9px] tracking-wider text-text-secondary mt-0.5">
                      {player.role.toUpperCase()} · {player.isCapped ? "CAPPED" : "UNCAPPED"} · AGE {player.age}
                      {player.nationality === "Overseas" && " · OVERSEAS"}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-5">
                  <div className="font-space-mono text-[9px] text-text-secondary bg-[var(--ink)]/5 px-2 py-[2px] rounded font-bold">
                    RTG: {Math.max(player.currentBatting || 0, player.currentBowling || 0)}
                  </div>

                  {cost !== null && (
                    <span className={`font-barlow-condensed font-bold text-[14px] w-24 text-right ${isRetained ? "text-danger" : "text-text-secondary opacity-60"}`}>
                      {isRetained ? "-" : ""}{formatPrice(cost)}
                    </span>
                  )}

                  {isRetained ? (
                    <button
                      onClick={() => releaseRetention(player.id)}
                      disabled={tradeCommitment}
                      title={tradeCommitment ? "This superstar must be retained as part of their pre-auction trade." : undefined}
                      className="font-space-mono font-bold text-[10px] tracking-wider text-danger border border-danger px-3 py-1.5 rounded-[3px] hover:bg-danger hover:text-white transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {tradeCommitment ? "TRADE COMMITMENT" : "RELEASE"}
                    </button>
                  ) : (
                    <button
                      onClick={() => canAdd && retainPlayer(player.id)}
                      disabled={!canAdd}
                      className="font-space-mono font-bold text-[10px] tracking-wider text-text-primary border border-border px-3 py-1.5 rounded-[3px]
                        hover:bg-border hover:text-accent disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                    >
                      RETAIN
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Summary sidebar */}
        <div className="w-[280px] shrink-0 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5">
            <div className="font-space-mono font-bold text-[9px] tracking-widest text-text-secondary mb-4 uppercase">
              Retention Summary
            </div>

            {retainedIds.length === 0 ? (
              <p className="font-barlow text-[13px] text-text-secondary">No players retained yet.</p>
            ) : (
              <div className="flex flex-col gap-3 mb-4">
                {retainedIds.map((id, idx) => {
                  const p = players[id];
                  const c = getPlayerRetentionCost(id, retainedIds, players);
                  const isCapped = p?.isCapped || p?.nationality === "Overseas";
                  return (
                    <div key={id} className="flex justify-between items-center">
                      <div>
                        <span className="font-space-mono text-[9px] tracking-wider text-text-secondary">
                          {isCapped ? "CAPPED" : "UNCAPPED"}{" "}
                        </span>
                        <span className="font-barlow font-semibold text-[12px] text-text-primary">{p?.name}</span>
                      </div>
                      <span className="font-barlow-condensed font-bold text-[13px] text-danger">
                        -{formatPrice(c)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="border-t-2 border-hairline pt-4 mt-4 flex flex-col gap-2">
              <div className="flex justify-between text-[12px]">
                <span className="font-barlow text-text-secondary">Total Purse</span>
                <span className="font-barlow-condensed font-bold text-[14px] text-text-primary">{formatPrice(getTotalPurseLakhs())}</span>
              </div>
              <div className="flex justify-between text-[12px]">
                <span className="font-barlow text-text-secondary">Deductions</span>
                <span className="font-barlow-condensed font-bold text-[14px] text-danger">-{formatPrice(totalCost)}</span>
              </div>
              <div className="flex justify-between border-t-2 border-hairline pt-3 mt-1">
                <span className="font-barlow font-semibold text-[13px] text-text-primary">Auction Purse</span>
                <span className="font-barlow-condensed font-bold text-[18px] text-success">{formatPrice(purseAfter)}</span>
              </div>
            </div>

            {/* Slot counters */}
            <div className="mt-4 flex gap-3">
              <div className="flex-1 border border-hairline p-3 rounded-[3px]">
                <div className="font-space-mono text-[8px] tracking-wider text-text-secondary mb-1">CAPPED/OS</div>
                <div className="font-barlow-condensed font-bold text-[18px]" style={{ color: cappedCount >= getMaxCappedRetentions() ? "#d6492f" : "var(--ink)" }}>
                  {cappedCount}/{getMaxCappedRetentions()}
                </div>
              </div>
              <div className="flex-1 border border-hairline p-3 rounded-[3px]">
                <div className="font-space-mono text-[8px] tracking-wider text-text-secondary mb-1">UNCAPPED</div>
                <div className="font-barlow-condensed font-bold text-[18px]" style={{ color: uncappedCount >= getMaxUncappedRetentions() ? "#d6492f" : "var(--ink)" }}>
                  {uncappedCount}/{getMaxUncappedRetentions()}
                </div>
              </div>
            </div>

            <div className="mt-4 border-t border-hairline/30 pt-4">
              <div className="font-space-mono font-bold text-[9px] tracking-widest text-text-secondary mb-2 uppercase">RTM Cards</div>
              <div className="font-barlow-condensed font-bold text-[28px] text-text-primary">
                {rtmCards}
              </div>
              <p className="font-barlow text-[11px] text-text-secondary mt-1">
                {getMaxTotalRetentions()} total slots minus retentions used.
              </p>
            </div>
          </div>

          {/* Confirm button */}
          <div className="p-4 border-t-2 border-hairline bg-surface flex flex-col gap-2 shrink-0">
            <button
              onClick={autoRetainPlayers}
              style={{
                borderColor: isDark ? "#222638" : "rgba(22, 19, 15, 0.22)",
                backgroundColor: isDark ? "rgba(255, 255, 255, 0.05)" : "rgba(22, 19, 15, 0.05)"
              }}
              className="w-full border text-text-primary font-space-mono font-bold text-[11px] tracking-wider py-2.5 rounded-[3px] hover:bg-[var(--ink)] hover:text-[var(--background)] transition-colors"
            >
              🪄 AUTO-SELECT RETENTIONS
            </button>
            <button
              onClick={confirmRetentions}
              className="w-full font-anton text-[18px] tracking-wide py-4 hover:brightness-110 active:scale-[0.97] transition-all border-2 border-border"
              style={{
                backgroundColor: "var(--team-cta-bg, var(--ink))",
                color: "var(--team-cta-text, #ffffff)",
              }}
            >
              CONFIRM & GO TO AUCTION →
            </button>
            {retainedIds.length === 0 && (
              <p className="font-space-mono text-[9px] text-text-secondary text-center mt-1 tracking-wider">
                Proceeding with 0 retentions · {getMaxTotalRetentions()} RTM cards
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
