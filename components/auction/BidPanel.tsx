"use client";
import { useEffect, useRef, useState } from "react";
import { useGameStore } from "@/lib/store/gameStore";
import { formatPrice, getNextBidAmount, canTeamBidOnPlayer, canTeamAffordBid } from "@/lib/logic/auctionRules";

function crore(lakhs: number) {
  return (lakhs / 100).toFixed(2);
}

export default function BidPanel() {
  const auction = useGameStore((s) => s.auction);
  const teams = useGameStore((s) => s.teams);
  const userTeamId = useGameStore((s) => s.userTeamId);
  const players = useGameStore((s) => s.players);
  const placeBid = useGameStore((s) => s.placeBid);
  const passBid = useGameStore((s) => s.passBid);

  const speed = useGameStore((s) => s.speed);
  const isPaused = useGameStore((s) => s.isPaused);
  const [autoBid, setAutoBid] = useState<{ playerId: string; limit: number | null } | null>(null);
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [limitInput, setLimitInput] = useState("");
  const [editingRule, setEditingRule] = useState(false);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rtmTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const playerId = auction?.currentPlayer?.id;
  const hasRtm = !!auction?.rtm;
  const hasSoldFlash = !!auction?.soldFlash;
  const hasUnsoldFlash = !!auction?.unsoldFlash;
  const autoBidActive = !!playerId && autoBid?.playerId === playerId && !hasRtm && !hasSoldFlash && !hasUnsoldFlash;
  const savedCap = autoBidActive && autoBid && typeof autoBid.limit === "number"
    && Number.isFinite(autoBid.limit) && autoBid.limit > 0 ? autoBid.limit : null;
  const liveNextBid = auction?.currentHighBidderTeamId
    ? getNextBidAmount(auction.currentBid)
    : auction?.currentBid;

  useEffect(() => {
    setAutoBid(null);
    setEditingPlayerId(null);
  }, [playerId, hasRtm, hasSoldFlash, hasUnsoldFlash]);

  useEffect(() => {
    if (!autoBidActive || !autoBid || isPaused || liveNextBid === undefined) return;
    const state = useGameStore.getState();
    const lot = state.auction;
    if (!lot || lot.currentPlayer?.id !== autoBid.playerId || lot.currentHighBidderTeamId === userTeamId) return;
    if (autoBid.limit !== null && liveNextBid > autoBid.limit) {
      setAutoBid(null);
      return;
    }
    state.placeBid(userTeamId, liveNextBid);
    if (useGameStore.getState().auction?.currentHighBidderTeamId !== userTeamId) {
      setAutoBid(null);
    }
  }, [autoBidActive, autoBid, isPaused, liveNextBid, auction?.currentHighBidderTeamId, userTeamId]);

  useEffect(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (!playerId || hasRtm || hasSoldFlash || hasUnsoldFlash) return;

    // The save retains the lot and bids, but browser timers do not survive
    // a reload. Resume this lot without resetting its price or history.
    useGameStore.getState().startAuction();
    timerRef.current = setInterval(() => {
      const s = useGameStore.getState();
      if (!s.auction?.currentPlayer || s.auction.rtm || s.auction.soldFlash || s.auction.unsoldFlash) {
        clearInterval(timerRef.current!);
        return;
      }
      s.tickTimer();
    }, 1000 / speed);

    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [playerId, hasRtm, hasSoldFlash, hasUnsoldFlash, speed]);

  useEffect(() => {
    if (rtmTimerRef.current) clearInterval(rtmTimerRef.current);
    if (!hasRtm) return;
    rtmTimerRef.current = setInterval(() => {
      useGameStore.getState().tickRTMTimer();
    }, 1000);
    return () => { if (rtmTimerRef.current) clearInterval(rtmTimerRef.current); };
  }, [hasRtm]);

  if (!auction || !auction.currentPlayer) return null;

  const player = auction.currentPlayer;
  const hasBids = !!auction.currentHighBidderTeamId;
  const nextBid = hasBids ? getNextBidAmount(auction.currentBid) : auction.currentBid;
  const userTeam = teams[userTeamId];
  const highBidder = auction.currentHighBidderTeamId ? teams[auction.currentHighBidderTeamId] : null;
  const isUserHighBidder = auction.currentHighBidderTeamId === userTeamId;

  const { canBid, reason: cantBidReason } = userTeam
    ? canTeamBidOnPlayer(userTeam, player, players, false)
    : { canBid: false, reason: "No team" };
  const canAfford = userTeam
    ? canTeamAffordBid(
        userTeam,
        nextBid,
        players,
        auction.isAcceleratedPhase ? "accelerated-5-plus-5" : "original"
      )
    : false;
  const bidDisabled = !canBid || !canAfford || isUserHighBidder;
  const passDisabled = isUserHighBidder || !!auction.soldFlash || !!auction.unsoldFlash || !!auction.rtm;

  const timerSecs = auction.timerSeconds;
  const filledTicks = Math.ceil(timerSecs / 2.5);

  const bidLabel = isUserHighBidder
    ? "YOU'RE WINNING"
    : bidDisabled
    ? "CANNOT BID"
    : `BID ₹${crore(nextBid)} Cr ↑`;

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Bid stage: Deep stadium neutral with subtle team tinge overlay + halftone energy pattern */}
      <div className="flex flex-1 min-h-0" style={{ backgroundColor: "var(--team-bid-bg, #111622)" }} data-tour="auction-current-bid">
        {/* Main Active Central Bid Component Container with Halftone Dot Texture + Soft Team Tinge */}
        <div
          className="flex-1 flex flex-col items-center justify-center px-6 py-5 relative transition-colors duration-200"
          style={{
            backgroundColor: "var(--team-bid-bg, #111622)",
            backgroundImage: "var(--team-bid-tinge, linear-gradient(rgba(29,85,196,0.1), rgba(29,85,196,0.1))), radial-gradient(rgba(255, 255, 255, 0.08) 1.4px, transparent 1.6px)",
            backgroundSize: "100% 100%, 14px 14px",
          }}
        >
          <div
            className="font-space-mono font-bold text-[10px] tracking-[.14em] mb-2 uppercase"
            style={{ color: "var(--team-bid-muted, #8a92a3)" }}
          >
            Current Bid
          </div>
          <div
            className="font-anton leading-none mb-4 text-center"
            style={{ color: "var(--team-bid-text, #ffffff)" }}
          >
            <span className="text-[56px]">₹{crore(auction.currentBid)}</span>
            <span className="text-[24px] ml-1" style={{ color: "var(--team-bid-muted, #8a92a3)" }}>Cr</span>
          </div>
          {highBidder ? (
            <div className="flex items-center">
              <span
                className="font-space-mono font-bold text-[10px] tracking-widest bg-black/60 text-white border border-white/20 px-3 py-[4px] rounded-[4px] uppercase"
              >
                {isUserHighBidder ? "YOU lead" : `${highBidder.shortName} lead`}
              </span>
            </div>
          ) : (
            <div className="font-space-mono text-[10px] tracking-wider" style={{ color: "var(--team-bid-muted, #8a92a3)" }}>
              Opening — no bids yet
            </div>
          )}
        </div>

        {/* Solid Un-Textured Deep Neutral Block for TIME LEFT Box */}
        <div
          className="w-[148px] shrink-0 flex flex-col items-center justify-center px-4 py-5 gap-3 border-l border-white/10 transition-colors duration-200"
          style={{ backgroundColor: "var(--team-bid-bg, #111622)" }}
        >
          <div
            className="font-space-mono font-bold text-[10px] tracking-[.14em] uppercase"
            style={{ color: "var(--team-bid-muted, #8a92a3)" }}
          >
            Time Left
          </div>
          <div
            className="font-anton text-[52px] leading-none"
            style={{ color: "var(--team-bid-text, #ffffff)" }}
          >
            {timerSecs}
          </div>
          <div className="flex gap-1.5">
            {[4, 3, 2, 1].map((tick) => (
              <div
                key={tick}
                className="w-6 h-1.5 rounded-sm"
                style={{ backgroundColor: filledTicks >= tick ? "var(--team-bid-text, #ffffff)" : "rgba(255,255,255,0.2)" }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Status warnings */}
      {(!canBid && cantBidReason) && (
        <div className="px-5 py-2 bg-danger/10 font-space-mono text-[10px] tracking-wider text-danger shrink-0"
          style={{ borderTop: "1px solid rgba(214,73,47,.3)" }}>
          ⚠ {cantBidReason}
        </div>
      )}
      {canBid && !canAfford && (
        <div className="px-5 py-2 bg-danger/10 font-space-mono text-[10px] tracking-wider text-danger shrink-0"
          style={{ borderTop: "1px solid rgba(214,73,47,.3)" }}>
          ⚠ Insufficient funds ({formatPrice(userTeam?.remainingPurse ?? 0)} remaining)
        </div>
      )}

      {/* Action Bar: Main CTA Block + Separate White PASS Action Button Block */}
      <div className="relative flex shrink-0" style={{ borderTop: "2px solid var(--ink)" }} data-tour="auction-bid-button">
        {editingPlayerId === player.id && (!passDisabled || autoBidActive) && (
          <>
          <div className="fixed inset-0 z-40 cursor-default" onClick={() => setEditingPlayerId(null)} />
          <form aria-label="Confirm Auto Bid"
            className="absolute bottom-full left-0 z-50 mb-2 flex w-64 flex-col gap-3 rounded border-2 border-[var(--ink)] bg-surface p-4 text-left font-space-mono text-[var(--ink)] shadow-xl animate-in fade-in slide-in-from-bottom-2 duration-150"
            onSubmit={(event) => {
              event.preventDefault();
              const limit = editingRule ? Math.round(Number(limitInput) * 100) : null;
              const minimum = autoBidActive ? 1 : nextBid;
              if (!userTeam || (limit !== null && (!Number.isFinite(limit) || limit < minimum || limit > userTeam.remainingPurse))) return;
              setAutoBid({ playerId: player.id, limit });
              setEditingRule(false);
              setEditingPlayerId(null);
            }}>
            <button type="button" aria-label="Close Auto Bid confirmation" onClick={() => setEditingPlayerId(null)} className="absolute right-2 top-2 flex size-6 items-center justify-center rounded text-base hover:bg-black/5">×</button>
            <div className="flex w-full flex-col gap-2 pr-5">
              <span className="text-[10px] font-bold uppercase tracking-wider">{autoBidActive ? "Manage Auto Bid" : "Auto Bid?"}</span>
              <p className="text-[10px] font-bold leading-normal">{autoBidActive ? `Auto Bid is active for ${player.name}.` : `Keep bidding for ${player.name}?`}</p>
              <p className="text-[9px] font-medium leading-normal opacity-85">Places the next legal bid when you’re outbid.</p>
              {editingRule && <label className="flex flex-col gap-1 font-space-mono text-[10px] font-bold uppercase">
              Max bid (₹ Cr)
              <input required type="number" step="0.01" min={autoBidActive ? "0.01" : crore(nextBid)}
                max={crore(userTeam?.remainingPurse ?? 0)} value={limitInput}
                onChange={(event) => setLimitInput(event.target.value)}
                className="w-24 border border-border bg-background px-2 py-1.5 text-sm" />
              </label>}
            </div>
            <div className="flex gap-2">
              {!editingRule && savedCap !== null && (
                <p className="self-center text-[9px] font-bold">{formatPrice(savedCap)} cap</p>
              )}
              {!editingRule && <button type="button" onClick={() => setEditingRule(true)}
                className="h-[26px] flex-1 rounded border-[1.5px] border-[var(--ink)] text-[9px] font-bold uppercase tracking-wider hover:bg-black/5">
                {savedCap === null ? "Add rule" : "Edit rule"}
              </button>}
              {autoBidActive && <button type="button" onClick={() => {
                setAutoBid(null);
                setEditingPlayerId(null);
              }} className="h-[26px] flex-1 rounded border-[1.5px] border-[var(--ink)] bg-danger text-[9px] font-bold uppercase tracking-wider text-white hover:brightness-95">Turn off</button>}
              {(!autoBidActive || editingRule) && <button type="submit" className="h-[26px] flex-1 rounded border-[1.5px] border-[var(--ink)] bg-[var(--team-cta-bg)] text-[9px] font-bold uppercase tracking-wider text-[var(--team-cta-text)] hover:brightness-95 active:scale-95">{editingRule ? "Save rule" : "Confirm"}</button>}
            </div>
            {editingRule && savedCap !== null && (
              <button type="button" className="self-start text-[9px] font-bold uppercase underline" onClick={() => {
                setAutoBid({ playerId: player.id, limit: null });
                setEditingPlayerId(null);
              }}>Remove cap</button>
            )}
          </form>
          </>
        )}
        <button
          type="button"
          aria-pressed={autoBidActive}
          title={autoBidActive ? "Manage Auto Bid" : undefined}
          disabled={!autoBidActive && (bidDisabled || passDisabled)}
          onClick={() => {
            setLimitInput(crore(autoBidActive ? autoBid?.limit ?? nextBid : nextBid));
            setEditingRule(false);
            setEditingPlayerId(editingPlayerId === player.id ? null : player.id);
          }}
          className="w-[108px] shrink-0 border-r border-border bg-surface2 px-2 font-space-mono text-[11px] font-bold uppercase hover:bg-surface disabled:opacity-40"
        >
          {autoBidActive ? <>Auto Bid<br />Activated</> : "Auto Bid"}
        </button>
        <button
          onClick={() => placeBid(userTeamId, nextBid)}
          disabled={bidDisabled}
          className="flex-1 font-anton text-[21px] py-[17px] tracking-wide
            hover:brightness-95 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 shrink-0 uppercase"
          style={{ backgroundColor: "var(--team-cta-bg)", color: "var(--team-cta-text)" }}
        >
          {bidLabel}
        </button>
        <button
          onClick={() => {
            setAutoBid(null);
            setEditingPlayerId(null);
            passBid();
          }}
          disabled={passDisabled}
          title={passDisabled ? "You're the highest bidder" : "Pass on this lot"}
          className="w-[148px] shrink-0 bg-surface2 font-space-mono font-bold text-[12px] tracking-widest text-[var(--ink)]
            hover:bg-surface disabled:opacity-30 disabled:cursor-not-allowed transition-colors uppercase border-l-2 border-border"
        >
          {isUserHighBidder ? "Winning" : "Pass"}
        </button>
      </div>
    </div>
  );
}
