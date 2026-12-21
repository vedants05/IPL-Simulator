// Run in the isolated, mocked audit fixture. No save files or browser storage.
// $env:AUCTION_REPLAY="1"; node scripts/runCalibration.cjs calibration/auctionRecruitmentAudit.cjs
const assert = require("node:assert/strict");
const { hammerFall, advanceToNextLot } = require("../lib/store/gameStore");
const { getNextBidAmount } = require("../lib/logic/auctionRules");
const { resetAuctionQuirks, isPriorityAuctionSale } = require("../lib/logic/auctionEngine");

const clone = x => JSON.parse(JSON.stringify(x));
function ledger(auction) {
  return auction.saleHistory.map(s => [s.playerId,s.teamId,s.price,
    Object.fromEntries([...s.bids].reverse().map(b=>[b.teamId,b.amount]))]);
}

module.exports = async function verifyPlayback(store) {
  const get=store.getState;
  const initial=get();
  const {teams, players, auction, userTeamId}=initial;
  assert.equal(auction.phase,"live");
  // Skip All normally delegates our club. Close its remaining places so all
  // modes receive the same user decisions (no bids, nominations or RTMs).
  const snapshot=clone({auction,players,teams});
  snapshot.teams[userTeamId].maxSquadSize=teams[userTeamId].squad.length;
  const timers=new Map();
  const realTimeout=global.setTimeout, realClear=global.clearTimeout;
  // Intercept AI and animation timers only. The asynchronous browser yield
  // in Skip All still uses the original window.setTimeout.
  global.setTimeout=(fn,ms)=>{const id={};timers.set(id,{fn,ms});return id};
  global.clearTimeout=id=>timers.delete(id);
  let checkedBids=0,reloaded=false,planning;
  try {
    async function replay(mode){
      timers.clear();
      resetAuctionQuirks();
      store.setState({...initial,...clone(snapshot),isPaused:false,speed:mode==="live"?4:1});
      get().startAuction();
      assert.equal(get().auction.currentPlayer.id,snapshot.auction.sets[0].playerIds[0]);
      if (mode==="all") await get().skipAllAuction();
      if (mode==="accelerated") get().skipToAcceleratedAuction(true);
      let lots=0;
      while(get().auction.phase==="live"){
        assert(++lots<2*auction.allPlayerIds.length+10,"auction stalled");
        if(get().skipSetSummary){get().dismissSkipSetSummary();continue}
        if(get().acceleratedPlanningState==="nominating"){
          if (!planning) {
            const {auction, players, teams}=get();
            planning=clone({auction, players, teams});
          }
          get().confirmUserAcceleratedTargets([]);
          get().startAcceleratedAuctionFromPlanning();
          continue;
        }
        const a=get().auction;
        assert(a.currentPlayer);
        if(mode==="sets"){get().skipCurrentSet();continue}
        if(mode==="live"){
          let tick=0;
          while(timers.size){
            assert(++tick<350,"AI did not finish");
            const [id,{fn}]=timers.entries().next().value;
            timers.delete(id);
            const before=get().auction;
            fn();
            const after=get().auction;
            if(before.biddingHistory.length===after.biddingHistory.length) continue;
            assert.equal(after.currentBid,before.currentHighBidderTeamId?getNextBidAmount(before.currentBid):before.currentPlayer.basePrice);
            assert.notEqual(after.currentHighBidderTeamId,before.currentHighBidderTeamId);
            checkedBids++;
            if (!reloaded && after.biddingHistory.length>=6){
              timers.clear();
              resetAuctionQuirks();
              const restore=clone({auction:after,players:get().players,teams:get().teams});
              store.setState({...restore,speed:2});
              get().startAuction();
              assert.deepEqual(get().auction,restore.auction);
              assert(timers.size>0);
              reloaded=true;
            }
          }
          hammerFall();
        } else get().passBid();
        assert(get().auction.soldFlash || get().auction.unsoldFlash,"missing hammer");
        timers.clear();
        get().dismissSoldFlash();
      }
      const end=get().auction;
      assert.equal(end.phase,"completed");
      const retired=get().lastCareerRetirements.map(r=>r.playerId).filter(id=>auction.allPlayerIds.includes(id));
      const unsold=[...end.unsoldPlayerIds,...retired].sort();
      assert.deepEqual([...end.soldPlayerIds,...unsold].sort(),[...auction.allPlayerIds].sort());
      return {ledger:ledger(end),unsold,
        purses:Object.fromEntries(Object.values(get().teams).map(t=>[t.id,t.remainingPurse]))};
    }
    const reference=await replay("live");
    assert(reloaded && checkedBids>10);
    for (const mode of ["pass","sets","accelerated","all"]){
      const actual=await replay(mode);
      const mismatch=reference.ledger.findIndex((entry,i)=>JSON.stringify(entry)!==JSON.stringify(actual.ledger[i]));
      if (mismatch>=0) {
        const first=reference.ledger[mismatch],second=actual.ledger[mismatch];
        assert.deepEqual(second,first,"first difference in "+mode+" at sale "+mismatch+" "+JSON.stringify({first,second}));
      }
      assert.deepEqual(actual,reference,mode);
    }
    // A stale advancement callback must not bypass nomination. If nobody
    // recalls a player, minimum-size purchases still belong in the ledger.
    assert(planning);
    // High-rated players are recalled automatically even without nominations.
    const tail=planning.auction.unsoldPlayerIds.filter(id=>!isPriorityAuctionSale(planning.players[id]));
    assert(tail.some(id=>planning.players[id].nationality==="Indian" && planning.players[id].basePrice<=50));
    planning.auction.unsoldPlayerIds=tail;
    planning.auction.allPlayerIds=[...planning.auction.soldPlayerIds,...tail];
    const club=planning.teams[userTeamId];
    club.maxSquadSize=teams[userTeamId].maxSquadSize;
    club.minSquadSize=club.squad.length+1;
    assert(club.minSquadSize<=club.maxSquadSize);
    store.setState({...initial,...planning,acceleratedPlanningState:"results",isPaused:true,
      aiAcceleratedTargets:{},aiAcceleratedBackups:{},userAcceleratedTargets:[]});
    advanceToNextLot();
    assert.equal(get().auction,planning.auction);
    get().startAcceleratedAuctionFromPlanning();
    const settled=get().auction;
    assert.equal(settled.phase,"completed");
    assert.equal(get().acceleratedPlanningState,null);
    assert.equal(get().isPaused,false);
    const purchase=settled.saleHistory.find(s=>s.teamId===userTeamId);
    assert(purchase && !purchase.bids.length);
    assert.equal(settled.teamPurses[userTeamId].remaining,club.remainingPurse-purchase.price);
    assert.equal(settled.teamPurses[userTeamId].squadCount,club.minSquadSize);
    assert(!settled.unsoldPlayerIds.includes(purchase.playerId));
    assert.equal(get().players[purchase.playerId].currentTeamId,userTeamId);
    assert.equal(club.squad.length,club.minSquadSize-1,"settlement mutated the previous snapshot");
    console.log("Verified live, reload, pass, skip set, skip to accelerated, skip all and empty nominations.",{checkedBids,sales:reference.ledger.length,unsold:reference.unsold.length});
  } finally {
    global.setTimeout=realTimeout;
    global.clearTimeout=realClear;
  }
};
