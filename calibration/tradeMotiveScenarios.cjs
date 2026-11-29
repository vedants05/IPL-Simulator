// Two hypothetical windows. Never mix these outcomes into observed career frequencies.
const { snapshot, store } = require("./runBlockbusterTrial.cjs");
const { captaincySuccessor } = require("../lib/logic/captaincyReview");
const assert = require("node:assert/strict");
const initial=store.getState();
function scenario(captaincy, staged = false) {
  const season=2029, buyer="GT", seller="PBKS", players={}, teams={};
  const roles={bat:"shreyas-iyer",pace:"arshdeep-singh",spin:"r-sai-kishore",wk:"prabhsimran-singh",ar:"washington-sundar"};
  const distributions={GT:{bat:2,pace:8,spin:3,wk:2,ar:4},PBKS:{bat:8,pace:2,spin:3,wk:2,ar:4}};
  for(const [club,groups] of Object.entries(distributions)){
    const squad=[];
    for(const [role,count] of Object.entries(groups))for(let i=0;i<count;i++){
      const template=snapshot.players.find(p=>p.id===roles[role]);
      const id=club+"-"+role+i, bat=["bat","wk","ar"].includes(role), bowl=["pace","ar","spin"].includes(role);
      players[id]={...template,id,name:id,currentTeamId:club,age:26,reputation:5,basePrice:100,
        currentBatting:bat?76:40,currentBowling:bowl?76:15,potentialBatting:bat?76:40,potentialBowling:bowl?76:15,
        isOpener:bat && i%2===0,isFinisher:bat && i%2===1,onlyOpensOrBenched:false,
        captaincy:45,isIplCaptaincyUnavailable:false,iplCaptaincyUninterestedThroughSeason:0,iplHistory:[],iplTitleSeasons:[],iplRunnerUpSeasons:[]};
      squad.push(id);
    }
    teams[club]={...snapshot.teams.find(t=>t.id===club),squad,retainedPlayers:[],captainContinuityId:club+"-ar0",viceCaptainContinuityId:null};
  }
  const target=players["PBKS-bat0"], offered=players["GT-pace0"];
  target.currentBatting=target.potentialBatting=captaincy?82:86;
  offered.currentBowling=offered.potentialBowling=captaincy?85:86;
  if(!captaincy){
    // The seller has established top-order cover, the buyer has frontline pace in reserve.
    for (let i=1;i<7;i++) {
      players["GT-pace"+i].currentBowling=players["GT-pace"+i].potentialBowling=83;
      players["PBKS-bat"+i].currentBatting=players["PBKS-bat"+i].potentialBatting=83;
    }
  }
  target.captaincy=85;
  target.careerState={lastSeasonMatchesCaptained:0};
  const seasonStats={matches:14,runs:captaincy?520:140,balls:captaincy?320:140,wickets:0,oversBowled:0,runsConceded:0};
  target.iplHistory=(captaincy?[2027,2028,2029]:[2028,2029]).map(y=>({season:String(y),teamId:seller,price:100,seasonStats}));
  if(captaincy) teams[buyer].captainReview={captainId:teams[buyer].captainContinuityId,season,replace:true,poorSeasons:2,pressure:85};
  store.setState({...initial,players,teams,currentSeason:season,userTeamId:"RCB",saveId:"controlled-"+captaincy,
    tradeRecords:[],activeInjuries:{},careerSeasonArchives:[],availabilityPeriods:[],processedAITradeDateKeys:[]});
  // Choose an invented ID whose stable listing roll permits this fixture to exercise the branch.
  for(let i=0;i<100;i++){
    if(globalThis.blockbusterTrial.listings(store.getState()).some(r=>r.playerId===target.id)) break;
    const prev=target.id;
    target.id="candidate-"+i; teams[seller].squad[teams[seller].squad.indexOf(prev)]=target.id;delete players[prev];players[target.id]=target;
  }
  const listing=globalThis.blockbusterTrial.listings(store.getState()).find(r=>r.playerId===target.id);
  assert(listing);
  if (!captaincy) {
    const previous=target.iplHistory[0];
    previous.seasonStats={...seasonStats,runs:460,balls:310};
    assert(!globalThis.blockbusterTrial.listings(store.getState()).some(r=>r.playerId===target.id && r.reason.includes("below expectations")));
    previous.seasonStats=seasonStats;
  }
  assert(!captaincy || !captaincySuccessor(teams[buyer],players,season));
  if (staged) {
    target.currentBatting = 88;
    offered.currentBowling = 88;
    const date = "2029-10-20", finalDate = "2029-06-03";
    const state = store.getState();
    const { getTradeSalaryBand } = require("../lib/logic/tradeEngine");
    const input = { proposerTeamId: buyer, recipientTeamId: seller, offeredPlayerIds: [offered.id],
      requestedPlayerIds: [target.id], salaries: { [target.id]: getTradeSalaryBand(target, season).demand },
      date, finalDate, stageNegotiation: true };
    globalThis.blockbusterTrial.approved.add(input);
    assert(state.executeTrade(input));
    assert.equal(store.getState().tradeRecords.length, 0);
    assert.equal(store.getState().tradeNegotiations.at(-1).status, "pending");
    const { closesOn } = store.getState().tradeNegotiations.at(-1);
    state.processAITrades({ date, finalDate, standingsTeamIds: [seller, buyer] });
    assert.equal(store.getState().tradeNegotiations.at(-1).status, "pending");
    state.processAITrades({ date: closesOn, finalDate, standingsTeamIds: [seller, buyer] });
    const result = store.getState();
    assert.notEqual(result.tradeNegotiations.at(-1).status, "pending");
    assert.equal(result.tradeRecords.length, result.tradeNegotiations.at(-1).status === "completed" ? 1 : 0);
    console.log("Staged trade resolved without an early or duplicate completion.");
    return;
  }
  const records=store.getState().processAITrades({date:"2029-10-31",finalDate:"2029-06-03",standingsTeamIds:[seller,buyer]});
  const result={scenario:captaincy?"captain vacancy":"underperformance",listing:listing.reason,
    target:target.id,rating:target.currentBatting,offered:offered.currentBowling,records:records.map(t=>({buyer:t.fromTeamId,offered:t.outgoingPlayerIds,received:t.incomingPlayerIds,reason:t.explanation})),
    appointed:store.getState().teams[buyer].captainContinuityId===target.id};
  assert.equal(records.length,1);
  assert.deepEqual(records[0].incomingPlayerIds,[target.id]);
  assert.deepEqual(records[0].outgoingPlayerIds,[offered.id]);
  assert.equal(result.appointed,captaincy);
  assert.match(records[0].explanation,captaincy?/captaincy successor/:/below expectations/);
  console.log(JSON.stringify(result));
  return result;
}
scenario(true);
scenario(false);
scenario(false, true);
