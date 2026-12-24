import { HISTORICAL_LEAGUE_HISTORY, type LeagueHistorySeason } from "../data/leagueHistory";
import type { PublishedSocialPost as Post } from "./socialPublication";
import type { MatchSimulationRecord } from "./matchSimulation";
import type { Player, Team, TradeRecord, AuctionState } from "../types";
import type { CareerStaffState } from "./staffContracts";
import type { PlayerInjury } from "./injuries";
import type { CareerRetirementRecord, HistoricalPlayerSnapshot } from "./careerLifecycle";
import type { AvailabilityPeriod } from "./matchAvailability";

// Each row belongs to one club: beat reporter, two regular supporters and a community.
const clubs: Record<string, string[]> = {
  CSK: ["Chepauk Dispatch", "WhistlePoduMeena", "ThirdManAtChepauk", "Chennai Pavilion"],
  MI: ["Wankhede Wire", "MarineDriveMira", "BlueSeatBala", "Mumbai North Stand"],
  RCB: ["Bengaluru Boundary", "CubbonParkCover", "DeepSquareDev", "Bengaluru Terrace"],
  KKR: ["Eden Notebook", "EdenEndIra", "HowrahHookShot", "Kolkata Clubhouse"],
  RR: ["Jaipur Journal", "PinkCapPari", "JaipurJunction", "Jaipur Long On"],
  SRH: ["Uppal Update", "OrangeSeatSai", "FineLegFarah", "Hyderabad Gallery"],
  GT: ["Motera Mail", "RiverfrontRiya", "MoteraMaiden", "Ahmedabad Members"],
  PBKS: ["Punjab Press Box", "PunjabPoint", "RedCapRaman", "Punjab Balcony"],
  LSG: ["Ekana Echo", "GomtiGully", "LucknowLegSlip", "Lucknow Lawn"],
  DC: ["Delhi Dugout Desk", "DelhiDeepak", "SquareCutSana", "Delhi Upper Tier"],
};
const namedSupporters: Partial<Record<string, readonly string[]>> = {
  CSK: ["Nivetha Raman", "Karthik Subramanian", "Divya Rajan", "Arun Venkatesan"],
  MI: ["Prachi Patil", "Siddharth Kulkarni", "Zoya Merchant", "Rohan Sawant"],
  RCB: ["Meghana Rao", "Aditya Gowda", "Asha Hegde", "Nikhil Shetty"],
  KKR: ["Ananya Saha", "Sayan Mukherjee", "Ritwik Ghosh", "Nandini Dutta", "Arpita Das", "Ishaan Sen"],
  RR: ["Meera Rathore", "Vikram Choudhary", "Aditi Soni", "Harsh Bhandari"],
  SRH: ["Sneha Reddy", "Kiran Varma", "Amina Siddiqui", "Vivek Goud"],
  GT: ["Neha Desai", "Dhruv Patel", "Aarohi Shah", "Yash Mehta"],
  PBKS: ["Simran Grewal", "Harleen Gill", "Manpreet Sandhu", "Navdeep Sidhu"],
  LSG: ["Ayesha Rizvi", "Anirudh Tiwari", "Rhea Srivastava", "Kabir Verma"],
  DC: ["Aditi Bhatia", "Rohan Arora", "Naina Sethi", "Farhan Khan"],
};

// Teams share a fanbase across platforms, but fan accounts and communities have their own identities.
const platformSupporters: Record<string, {
  reddit: readonly [string, string];
  instagram: readonly [string, string];
  xGroup: string;
  instagramGroup: string;
}> = {
  CSK: { reddit: ["ChepaukCover", "YellowSquare"], instagram: ["Janani Iyer", "Surya Natarajan"], xGroup: "Chennai Matchday", instagramGroup: "Yellow Stand Diaries" },
  MI: { reddit: ["WankhedeWide", "FifthStumpMumbai"], instagram: ["Isha Jadhav", "Arjun Naik"], xGroup: "Mumbai Boundary Club", instagramGroup: "Wankhede Photo Roll" },
  RCB: { reddit: ["CubbonCut", "BengaluruLegSlip"], instagram: ["Rashmi Bhat", "Pranav Suresh"], xGroup: "Bengaluru Red Stand", instagramGroup: "Chinnaswamy Weekends" },
  KKR: { reddit: ["EdenSquareLeg", "KolkataCoverDrive"], instagram: ["Madhurima Roy", "Abir Chatterjee"], xGroup: "Kolkata Knight Watch", instagramGroup: "Eden Matchday Diaries" },
  RR: { reddit: ["JaipurFineLeg", "PinkCityPoint"], instagram: ["Kavya Shekhawat", "Dev Vyas"], xGroup: "Rajasthan Pink Stand", instagramGroup: "Jaipur in Pink" },
  SRH: { reddit: ["UppalMidwicket", "HyderabadCover"], instagram: ["Lakshmi Prasad", "Faiz Rahman"], xGroup: "Hyderabad Orange End", instagramGroup: "Uppal Matchday Roll" },
  GT: { reddit: ["MoteraLongOff", "GujaratGully"], instagram: ["Jinal Trivedi", "Manav Joshi"], xGroup: "Gujarat Match Watch", instagramGroup: "Motera Evenings" },
  PBKS: { reddit: ["PunjabThirdMan", "MohaliMidOn"], instagram: ["Jasleen Brar", "Armaan Bedi"], xGroup: "Punjab Red Stand", instagramGroup: "Punjab Matchday Album" },
  LSG: { reddit: ["EkanaDeepCover", "GomtiMidOff"], instagram: ["Sana Abbas", "Aman Saxena"], xGroup: "Lucknow Match Watch", instagramGroup: "Ekana After Dark" },
  DC: { reddit: ["DelhiInTheRing", "KotlaBackwardPoint"], instagram: ["Anika Malhotra", "Rehan Mirza"], xGroup: "Delhi Boundary Club", instagramGroup: "Kotla Matchday Diaries" },
};

const reporters = ["Straight Drive Wire","The Boundary Post","League Notebook","Between Editions","Pavilion Dispatch","Under Lights Desk"];
const stats = ["Dot Ball Index","The Over Counter","Boundary Census","Wicket Register","The Chase Chart","Batting Almanac","Spell Tracker","Partnership Log"];
const analysts = ["Across the Seam","Fine Leg View","The Matchup Room","Reading the Length","The Spare Over","Third Innings","The Cut Strip","Between Spells","Back Foot Notes","Square of the Wicket"];
export const recurringSocialAccounts = [...Object.values(clubs).flat(), ...reporters, ...stats, ...analysts, ...Object.values(namedSupporters).flat(), ...Object.values(platformSupporters).flatMap(pool => [...pool.reddit, ...pool.instagram, pool.xGroup, pool.instagramGroup])];
function hash(key: string) {
  let value = 2166136261;
  for (const char of key) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return value >>> 0;
}
function pick<T>(key: string, options: readonly T[]) { return options[hash(key) % options.length]; }
function author(team: string, index: number) { return clubs[team]?.[index] ?? team + [" Desk"," End"," Pavilion"," Clubhouse"][index]; }
function supporterName(team: string, key: string, fallbackSeat: 1 | 2) {
  const names = namedSupporters[team];
  return names ? pick(key, names) : author(team, fallbackSeat);
}

function platformSupporter(team: string, platform: "reddit" | "instagram", seat: 1 | 2) {
  const name = platformSupporters[team]?.[platform][seat - 1] ?? (platform === "reddit" ? team + ["Cover", "LegSlip"][seat - 1] : team + [" Matchday Photos", " Stand Diary"][seat - 1]);
  return platform === "reddit" ? "u/" + name : name;
}

function supporterGroup(team: string, platform: Post["platform"]) {
  const pool = platformSupporters[team];
  if (platform === "x") return pool?.xGroup ?? team + " Fan Watch";
  if (platform === "instagram") return pool?.instagramGroup ?? team + " Matchday Gallery";
  return "r/" + author(team, 3).replaceAll(" ", "");
}

export function socialReplyAuthors(team: string, platform: Post["platform"]) {
  if (platform === "x") return [...(namedSupporters[team] ?? []), author(team, 1), author(team, 2)];
  return [platformSupporter(team, platform, 1), platformSupporter(team, platform, 2)];
}

const additionalRedditSupporters: Record<string, string[]> = {
  CSK: ["MylaporeMidOn", "ChennaiThirdMan"],
  MI: ["DadarDeepPoint", "MumbaiPavilionEnd"],
  RCB: ["IndiranagarInTheRing", "ChinnaswamySquareLeg"],
  KKR: ["HowrahPavilion", "EdenThirdMan"],
  RR: ["JaipurMidOn", "SawaiSquareLeg"],
  SRH: ["SecunderabadSlip", "UppalPavilion"],
  GT: ["AhmedabadSquareLeg", "SabarmatiSlip"],
  PBKS: ["LudhianaLongOn", "MullanpurCover"],
  LSG: ["AwadhSquareLeg", "LucknowThirdMan"],
  DC: ["DelhiPavilionEnd", "KotlaFineLeg"],
};

const additionalInstagramSupporters: Record<string, string[]> = {
  CSK: ["Priya Krishnan", "Vignesh Ravi", "Keerthi Selvan"],
  MI: ["Aditi Rane", "Neil Borkar", "Sana Mistry"],
  RCB: ["Anusha Kamath", "Rakesh Nayak", "Irfan Khan"],
  KKR: ["Diya Banerjee", "Soumik Bose", "Tania Basu"],
  RR: ["Ishita Solanki", "Manav Kachhwaha", "Riya Mathur"],
  SRH: ["Shreya Rao", "Adil Baig", "Srinivas Naidu"],
  GT: ["Hetal Joshi", "Ravi Bhatt", "Kajal Parmar"],
  PBKS: ["Gurleen Sidhu", "Harman Dhillon", "Prabhjot Saini"],
  LSG: ["Meher Khan", "Avni Verma", "Raghav Shukla"],
  DC: ["Tanvi Batra", "Soham Ahuja", "Sara Anand"],
};

export function socialMatchReplyAuthors(team: string, platform: Post["platform"]) {
  const regulars = socialReplyAuthors(team, platform);
  if (platform === "instagram") return [...regulars, ...(additionalInstagramSupporters[team] ?? [])];
  return platform === "reddit"
    ? [...regulars, ...(additionalRedditSupporters[team] ?? []).map(name => "u/" + name)]
    : regulars;
}

export function socialMatchAudience(post: Post): string | undefined {
  if (!post.match && !post.id.startsWith("match:")) return undefined;
  if (post.authorTeamId) return post.authorTeamId;
  const username = socialAuthorName(post);
  const clubsInId = /^match:\d+:match_\d+_\d+_([^_:]+)_([^_:]+):/.exec(post.id);
  const teams = post.teamIds?.length ? post.teamIds : clubsInId?.slice(1);
  return teams?.find(team =>
    username === team + "Official"
    || username === clubs[team]?.[0]
    || socialMatchReplyAuthors(team, post.platform).includes(username)
    || supporterGroup(team, post.platform) === username,
  );
}

export function socialAuthorClub(post: Post, teamIds: readonly string[]) {
  if (post.authorTeamId) return post.authorTeamId;
  const username = socialAuthorName(post);
  return teamIds.find(team => username === team + "Official" || username === team + " Manager"
    || username === clubs[team]?.[0] || socialMatchReplyAuthors(team, post.platform).includes(username)
    || supporterGroup(team, post.platform) === username);
}

const legacySupporterNames = new Map(Object.entries(clubs).flatMap(([team, accounts]) => [
  [accounts[1], { team, seat: 1 as const }],
  [accounts[2], { team, seat: 2 as const }],
  ...(namedSupporters[team] ?? []).map((name, index) => [name, { team, seat: index % 2 === 0 ? 1 as const : 2 as const }] as const),
] as const));
const legacyGroups = new Map(Object.entries(clubs).map(([team, accounts]) => [accounts[3], team]));

export function socialAuthorName(post: Pick<Post, "platform" | "username" | "tag">) {
  const { platform, username } = post;
  if (platform === "x" || !isSupporterPost(post)) return username;
  const legacy = legacySupporterNames.get(username);
  if (legacy) return platformSupporter(legacy.team, platform, legacy.seat);
  const team = legacyGroups.get(username);
  return team ? supporterGroup(team, platform) : username;
}

function post(id: string, date: string, platform: Post["platform"], username: string, tag: string, comment: string, graphic?: Post["graphic"]): Post {
  return { id, publishedAt: date, platform, username, tag, comment, graphic };
}
export function isSupporterPost(post: Pick<Post, "tag">) {
  return ["Supporters", "BeforeTheToss", "Selection", "SuperOver", "ClubHistory", "SquadBuilding", "Retentions", "BattingDiscussion"].includes(post.tag);
}

function concernsTeam(post: Post, teamId: string) {
  if (post.teamIds?.length) return post.teamIds.includes(teamId);
  // Earlier saves encoded league fixture teams in the post's fixture ID.
  const fixture = /^(?:match|season):\d+:match_\d+_\d+_([^_:]+)_([^_:]+)(?=:)/.exec(post.id);
  return fixture ? fixture[1] === teamId || fixture[2] === teamId
    : post.username === teamId + "Official" || /^event:retained:\d+:/.test(post.id) && post.id.endsWith(":" + teamId);
}

export function selectSocialFeed(posts: Post[], platform: Post["platform"], day: string, teamId: string) {
  const recent = posts
    .filter(post => !post.parentId && post.platform === platform && post.publishedAt.slice(0, 10) <= day.slice(0, 10))
    .sort((left, right) => right.publishedAt.localeCompare(left.publishedAt) || left.id.localeCompare(right.id));
  const club = recent.filter(post => concernsTeam(post, teamId));
  const latest = club[0]?.publishedAt.slice(0, 10);
  const supporters = latest ? club.filter(post => isSupporterPost(post)
    && Date.parse(latest) - Date.parse(post.publishedAt.slice(0, 10)) <= 7 * 86_400_000).slice(0, 13) : [];
  const clubPosts = new Set([...supporters, ...club.filter(post => !isSupporterPost(post)).slice(0, 4)]);
  for (const post of club) {
    if (clubPosts.size >= 17) break;
    clubPosts.add(post);
  }
  // Use a few league updates for context. Other clubs' fan conversations stay out of this feed.
  const league = recent.filter(post => !concernsTeam(post, teamId) && !isSupporterPost(post)).slice(0, 3);
  return [...club.filter(post => clubPosts.has(post)), ...league];
}

export function matchVoices(id: string, date: string, home: string, away: string, winner: string | undefined, stage: string | undefined, sim: MatchSimulationRecord | undefined, players: Record<string, Player>, events: SocialEvents, season: number, userTeamId?: string) {
  const side = userTeamId === home || userTeamId === away ? userTeamId : pick(id, [home, away]);
  const other = side === home ? away : home;
  const won = winner === side;
  const output: Post[] = [];
  const add = (key: string, platform: Post["platform"], name: string, tag: string, copy: string[], graphic?: Post["graphic"], authorTeamId?: string) =>
    output.push({ ...post(id + ":" + key, date, platform, name, tag, pick(id + key, copy), graphic), authorTeamId });
  if (winner) {
    add("terrace","x",author(side,pick(id+"seat",[1,2])),"Supporters", won
      ? [`Someone save that scorecard. Beating ${other} is going to make the trip home a lot sweeter.`,`I said I'd take any win over ${other}. Now I want to watch the whole thing again.`,`Good luck getting a sensible match review out of me tonight. Come on ${side}!`]
      : [`Fair play to ${other}. Going to give it a night before I start picking my next ${side} XI.`,`Everyone's rewriting the team sheet already. I'd start with what ${other} actually did well.`,`Being a ${side} fan should come with a group chat mute button after games like that.`]);
    const winningSide = winner === home ? home : away;
    const losingSide = winningSide === home ? away : home;
    const secondSeat = pick(id+"seat",[1,2]) === 1 ? 2 : 1;
    add("fan-home","x",supporterName(other,id+"home",1),"Supporters", won ? [
      `That one hurts. I need about twelve hours before anyone asks me about ${other}'s XI.`,
      `I thought ${other} had that in them. Fair play to ${side}. Back for the next one anyway.`,
      `If the ${other} chat could wait until tomorrow to sack the whole team, that'd be great.`,
    ] : [
      `${other} fans, we can stop refreshing the table now. Enjoy the win.`,
      `The best bit about beating ${side} is knowing exactly which friend to send the scorecard to.`,
      `That one's going in the group chat with no caption. Come on ${other}.`,
    ]);
    add("fan-debate","x",supporterName(side,id+"debate",secondSeat),"Supporters",[
      `Honest question for ${side} fans: what would you actually keep from that XI next game?`,
      `I want to hear the unpopular ${side} take while the game is still fresh. Mine is that one result tells you very little about the balance of the side.`,
      `I know the result's going to dominate the chat. Which ${side} player would you give a longer run in the side either way?`,
      `One selection call from ${side} you'd defend, even now. Go.`,
    ]);
    add("fan-review","reddit",supporterGroup(winningSide, "reddit"),"Supporters",[
      `I'd watch ${winningSide} v ${losingSide} again with the team sheets in front of me. Which player did a job that won't get much attention in the highlights?

Give me a moment to look for next time I put the replay on.`,
      `Post-match thoughts from the ${winningSide} side of the stands.

I'd keep most of that XI together for the next game. The part I'm least sure about is how much bowling cover we need. Did anything tonight change your mind?`,
    ]);
    add("fan-rebuild","reddit",platformSupporter(losingSide, "reddit", pick(id+"reddit-rebuild", [1,2])),"Supporters",[
      `One change only for ${losingSide}. You can move someone in the order or change one name in the XI. What would you do after this result and what would you leave alone?`,
      `I'm too annoyed to do a proper review yet. For other ${losingSide} fans, what's one decision you disagreed with before it happened? Judging every call by the result gets us nowhere.`,
    ]);
    add("fan-caption","instagram",supporterGroup(winningSide, "instagram"),"Supporters",[
      `Sending this one to the family group chat. We might still be talking about it when the next game starts.`,
      `One for the matchday folder. See you all for the next one, ${winningSide} fans.`,
      `That's my evening sorted. Time to watch the highlights all over again.`,
    ],{title:`${winningSide} v ${losingSide}`,detail:"From the stands"});
    add("fan-away-caption","instagram",platformSupporter(losingSide, "instagram", pick(id+"instagram-away", [1,2])),"Supporters",[
      `Still wearing the shirt tomorrow. That's the job.`,
      `Long way home after that. Same time next game?`,
      `The group chat can take tonight off. We'll all be back for the next one.`,
    ],{title:`${losingSide} matchday diary`,detail:`Against ${winningSide}`});
    if (stage === "final") add("title","instagram",winner+"Official","Champions",[`This one belongs to everyone who followed ${winner} all season. IPL champions!`],{title:"CHAMPIONS",detail:winner});
  }
  if (!sim) return output;
  const innings = sim.innings;
  const stand = innings.flatMap(i => i.partnerships ?? []).filter(p => p.batterNames.length === 2 && p.balls > 0).sort((a,b) => b.runs-a.runs)[0];
  if (stand) {
    const pair = stand.batterNames.join(" and ");
    add("stand","reddit",pick(id,analysts),"Partnerships",[
      `The stand I want to go back to is ${pair}: ${stand.runs} off ${stand.balls}.\n\nWatching live I kept looking at the individual scores. Put the two together and you get a better question. If you were setting the field, which batter would you have tried to keep on strike?`,
      `What was your plan for breaking up ${pair}? They added ${stand.runs} in ${stand.balls} balls.\n\nIt's easy to call for a bowling change afterwards. Which over would you have given up later to make that change then?`]);
    add("standcard","instagram",pick(id,stats),"ByTheNumbers",[`Two names on this card. One partnership worth ${stand.runs}.`,`The scorebook keeps their tallies apart. Here's what they did together.`],{title:pair,detail:`${stand.runs} runs · ${stand.balls} balls`});
  }
  const award = sim.playerOfTheMatchName;
  if (award) add("player","instagram",award,"PlayersView",[
    `Keeping this one. Thanks to everyone who stayed with us through ${home} v ${away}.`,
    `Always strange to see one name on the award after a game with twenty-two of us in it. Grateful for this one.`,
    `A little souvenir from the game against familiar faces. Appreciate all the messages tonight.`],{title:"Match diary",detail:`${home} v ${away} · Player of the match`});
  const skipper = sim.lineups?.[side]?.captainId;
  if (skipper && players[skipper]) add("captain","x",players[skipper].name,"CaptainsCorner", won
    ? [`Taking the points back with us. Thanks for getting behind ${side} today.`,`My favourite bit of a win is walking back into that dressing room. Well played, lads.`]
    : [`We'll go through the game together. Thanks to the ${side} supporters who stayed till the end.`,`Hard to walk off without the points. We'll own our part in it and go again.`], undefined, side);
  const wickets = innings.flatMap(i => i.bowling).sort((a,b) => b.wickets-a.wickets)[0];
  const former = events.retirements
    .filter(v => v.announcedOn && v.announcedOn < date && v.rating >= 80)
    .map(v => v.name);
  const historicalPundits = ["Anil Kumble", "Harbhajan Singh", "Lasith Malinga", "Dale Steyn"];
  const pundits = Array.from(new Set([...former, ...historicalPundits]));
  if (wickets?.wickets >= 3) add("alumni","x",pick(id,pundits),"FormerPlayers",[
    `The figure I'd put up in the dressing room is ${wickets.wickets} for ${wickets.runsConceded}. You can set a different field when ${wickets.name} keeps taking wickets.`,
    `Batters get to start again after a loose shot that drops safe. A bowler has to earn every name in the book. Lovely return for ${wickets.name} today: ${wickets.wickets}/${wickets.runsConceded}.`]);
  const impact = sim.impactDecisions?.find(d => d.used && d.incomingPlayerName && d.outgoingPlayerName);
  if (impact) add("selection","reddit","r/" + author(impact.teamId,3).replaceAll(" ",""),"Selection",[`${impact.incomingPlayerName} for ${impact.outgoingPlayerName} was the Impact call. Would you make the same switch in a rematch? I'd be interested in who you'd keep on the field and why.`]);
  const weather = sim.conditions?.weather;
  if (weather?.dlsApplied && weather.revisedTarget) add("rain","x",pick(id,reporters),"RainWatch",[
    `For everyone comparing the totals: the revised chase was ${weather.revisedTarget} in ${weather.secondInningsOvers} overs. That's the target the second innings was played against.`,
    `The missing number on the basic scoreline is ${weather.revisedTarget}. Rain left the chasing side ${weather.secondInningsOvers} overs to get there.`]);
  if (sim.superOver) add("tiebreak","reddit",supporterGroup(side, "reddit"),"SuperOver",[
    `A whole game to separate ${home} and ${away}, and we still needed a Super Over. Who was on your list of three batters before the names came out?`]);
  const coach = Object.values(events.staff.contracts).find(c => c.teamId === side && c.roles.includes("head_coach") && c.joinedOn && (c.joinedOn <= date || (c.joinedOn.startsWith("season:") && c.startSeason != null && c.startSeason <= season)) && (!c.releasedOn || c.releasedOn > date));
  if (coach && (hash(id+"coach") % 3 === 0 || stage === "final")) add("dugout","x",coach.fullName,"Dugout",won ? [
    `Pleased for the ${side} group. The quiet work between fixtures rarely makes the highlights. Enjoy tonight, then we start again.`,
    `The nicest part of coaching is seeing players take responsibility out there. They deserve to enjoy this win over ${other}.`] : [
    `We'll sit down with the players before we talk about changing anything. A scorecard tells you what happened. It takes a conversation to understand the decisions.`,
    `A tough day for the group against ${other}. Plenty for us on the coaching side to look at as well.`], undefined, side);
  const bat = innings.flatMap(i => i.batting).sort((a,b) => b.runs-a.runs)[0];
  if (bat?.name && bat.runs >= 40) add("fan-batter","x",author(other,2),"Supporters",[
    `${bat.name} hit ${bat.runs} off ${bat.balls} and I still want to talk about the bits between the boundaries. That's the replay I'm putting on.`,
    `If you missed ${bat.name} today, start with the ${bat.runs} off ${bat.balls} and give yourself time to watch the full innings.`,
    `Plenty to argue about after ${home} v ${away}. One thing I'm happy to agree on: ${bat.name} was worth tuning in for.`,
  ]);
  if (award) add("fan-award-caption","instagram",platformSupporter(side, "instagram", 1),"Supporters",[
    `That award photo is going straight into my matchday album. Well played, ${award}.`,
    `Everyone has their own highlight from tonight. I'm keeping the ${award} clip.`,
  ],{title:award,detail:"Supporter spotlight"});
  if (bat?.runs >= 100) add("hundred","x",author(side,0),"Century",[
    `Three figures for ${bat.name}. Read the line slowly: ${bat.runs} runs, ${bat.balls} deliveries, ${bat.sixes} over the rope.`,
    `${bat.name} gets a hundred to keep. Of those ${bat.runs} runs, ${bat.fours * 4 + bat.sixes * 6} came in boundaries.`]);
  if (wickets?.maidens > 0) add("maiden","x",pick(id,stats),"Bowling",[
    `Lost in the wickets column: ${wickets.name} also sent down ${wickets.maidens === 1 ? "a maiden" : wickets.maidens + " maidens"}.`]);
  if (stage === "final" && winner) {
    const archive = [...HISTORICAL_LEAGUE_HISTORY,...events.archive].filter(row => row.season < season && row.championTeamId === winner).sort((a,b) => b.season-a.season);
    if (archive.length) add("archive","reddit","r/" + author(winner,3).replaceAll(" ",""),"ClubHistory",[
      `Where were you when ${winner} won in ${archive[0].season}? We've got another title night to put alongside it now. I'd love to hear from people who watched both finals.`]);
  }
  return output;
}

export interface SocialEvents {
  saveStartDate: string; finalsBySeason: ReadonlyMap<number,string>; archive: LeagueHistorySeason[]; staff: CareerStaffState; trades: TradeRecord[]; negotiations?: {offer: TradeRecord}[]; injuries: PlayerInjury[]; retirements: CareerRetirementRecord[];
  retiredPlayers?: Record<string, HistoricalPlayerSnapshot>;
  availability: readonly AvailabilityPeriod[]; auction: AuctionState | null; auctionDate: string; retentionDate: string;
}
function playerTeamIds(player: Player | undefined, season: number) {
  if (!player) return [];
  const recordedTeams = player.iplHistory?.filter(entry => Number(entry.season) === season).map(entry => entry.teamId);
  return recordedTeams?.length ? recordedTeams : player.currentTeamId ? [player.currentTeamId] : [];
}

export function eventVoices(e: SocialEvents, players: Record<string, Player>, teams: Record<string, Team>, day: string, season: number) {
  const output: Post[] = [];
  const add = (key: string, date: string | undefined, platform: Post["platform"], name: string, tag: string, text: string, teamIds: readonly string[], graphic?: Post["graphic"], evidence?: Post["evidence"], photo?: Post["photo"]) => {
    if (date && date >= e.saveStartDate && date <= day) output.push({ ...post("event:"+key,date,platform,name,tag,text,graphic), teamIds, evidence, photo });
  };
  const retiredNames = new Map(e.retirements.map(player => [player.playerId, player.name]));
  const names = (ids: string[]) => ids.map(id => players[id]?.name ?? retiredNames.get(id)).filter(Boolean).join(", ");
  for (const t of e.trades) {
    if (t.source === "opening") continue;
    const outgoing = names(t.outgoingPlayerIds), incoming = names(t.incomingPlayerIds);
    if (!(outgoing || incoming)) continue;
    const exchange = [outgoing && `${outgoing} to ${t.toTeamId}`,incoming && `${incoming} to ${t.fromTeamId}`].filter(Boolean).join(" · ");
    add(t.id+":deal",t.date,"x",author(t.fromTeamId,0),"TradeDesk",pick(t.id, [
      `Deal confirmed between ${t.fromTeamId} and ${t.toTeamId}. ${exchange}.`,
      `A change of dressing rooms before the next auction. The confirmed exchange: ${exchange}.`,
      `Two squads to redraw today. ${exchange}. Both clubs have completed the trade.`,
    ]), [t.fromTeamId, t.toTeamId], undefined, { tradeStatus: "confirmed" });
    add(t.id+":terrace",t.date,"reddit","r/" + author(t.fromTeamId,3).replaceAll(" ",""),"SquadBuilding",`${exchange}.\n\nPut the fees aside for a moment. Which spot in the XI would you change first after this deal?`, [t.fromTeamId, t.toTeamId], undefined, { tradeStatus: "confirmed" });
    for (const [team, arrivals] of [[t.fromTeamId, incoming], [t.toTeamId, outgoing]]) {
      if (!arrivals) continue;
      add(t.id+":fan:"+team, t.date, "x", supporterName(team, t.id+team, 1), "Supporters", pick(t.id+team, [
        `So ${arrivals} comes in. What does everyone think the ${team} XI looks like now?`,
        `First thing I'm doing after that trade is drawing up a new ${team} XI. Where would you fit ${arrivals}?`,
      ]), [team]);
    }
  }
  for (const {offer:t} of e.negotiations ?? []) {
    const target = names(t.incomingPlayerIds);
    if (target) add(t.id+":talks",t.date,"x",pick(t.id,reporters),"TradeWatch",pick(t.id+"rumour", [
      `${t.fromTeamId} have been linked with ${target} at ${t.toTeamId}. An approach is one thing. Finding a return both sides like is another.`,
      `One name to keep an eye on in the trade window: ${target}. ${t.fromTeamId} are being mentioned as a possible destination.`,
      `The ${target} link is doing the rounds again. The question for ${t.toTeamId} is what ${t.fromTeamId} could offer that would help next season.`,
    ]), [t.fromTeamId, t.toTeamId], undefined, { tradeStatus: "reported", playerId: t.incomingPlayerIds.length === 1 ? t.incomingPlayerIds[0] : undefined });
  }
  for (const v of e.retirements) add(v.playerId+":farewell",v.announcedOn,"instagram",v.name,"Farewell",pick(v.playerId,[
    "Putting the kit away feels different this time. To the teammates who made room for me on that first day and everyone who followed along since, thank you.",
    "There are plenty of scorecards to remember it by. The things I'll miss most happened between games. Thank you for sharing this stretch of my life."]), playerTeamIds(players[v.playerId], v.season).concat(
      (e.retiredPlayers?.[v.playerId]?.iplHistory ?? []).filter(entry => Number(entry.season) === v.season).map(entry => entry.teamId),
    ), {title:"Signing off",detail:v.name});
  for (const i of Array.from(new Map(e.injuries.map(injury => [injury.id, injury])).values())) {
    add(i.id+":medical",i.startedOn,"x",i.teamId+"Official","MedicalUpdate",`Squad update on ${i.playerName}: ${i.conditionName}. We'll share a return update when we have one.`, [i.teamId]);
    if (i.endedOn && i.resolution !== "worsened") add(i.id+":return",i.endedOn,"instagram",i.playerName,"Recovery",`It's been a wait. Thanks to the medical team and everyone who checked in along the way.`, [i.teamId], {title:"Recovery update",detail:i.playerName});
  }
  for (const v of e.staff.employmentHistory) {
    const team = v.teamId, name = e.staff.contracts[v.staffId]?.fullName ?? e.staff.generatedProfiles[v.staffId]?.fullName;
    if (!team || !name) continue;
    const role = v.roles.join(" / ").replaceAll("_"," ").toLowerCase();
    const text = {appointed:`Delighted to join ${team} as ${role}. First job is getting to know the group. Plenty to learn from the people already here.`, released:`My time as ${role} at ${team} has come to an end. Thank you to the players and staff I shared it with.`,contract_expired:`Signing off after my contract with ${team}. All the best to the dressing room for what comes next.`,contract_renewed:`Staying on at ${team} as ${role}. Looking forward to picking up where we left off.`,role_changed:`A different brief for me at ${team}. I'll be working as ${role} from here.`}[v.kind];
    add(v.id+":staff",v.effectiveOn,"x",name,"CoachingRoom",text, [team]);
  }
  if (e.auction?.season === season) {
    for (const sale of e.auction.saleHistory ?? []) {
      const name = players[sale.playerId]?.name;
      if (name) add(`sale:${season}:${sale.playerId}`,e.auctionDate,"instagram",sale.teamId+"Official","Auction",pick(sale.playerId, [
        `Sold to ${sale.teamId} for ₹${sale.price} Cr. Welcome, ${name}!`,
        `The hammer's down and the name is on the squad sheet. See you at camp, ${name}.`,
        `Time to get another shirt printed. ${name} joins ${sale.teamId}.`,
        `One more name for the stands to learn. ${name}, welcome to ${sale.teamId}.`,
      ]), [sale.teamId], {title:name,detail:`₹${sale.price} Cr · ${sale.teamId}`}, { playerId: sale.playerId, feeCr: sale.price });
    }
    if (["live","completed"].includes(e.auction.phase)) for (const t of Object.values(teams)) {
      const retained = names(t.retainedPlayers);
      if (retained) add(`retained:${season}:${t.id}`,e.retentionDate,"reddit","r/" + author(t.id,3).replaceAll(" ",""),"Retentions",pick(t.id+season, [
        `Our retained group for ${season}: ${retained}.\n\nWhich role would you spend the remaining purse on first?`,
        `Start your ${season} squad here: ${retained}.\n\nBuild an XI around that group. Where do you run out of names first?`,
        `Retention day for ${t.id}: ${retained}.\n\nWhich of those names tells you most about the way the club wants to play?`,
      ]), [t.id]);
    }
  }
  for (const v of e.availability) {
    const name = players[v.playerId]?.name;
    if (name && v.status === "confirmed" && v.season === season) add(v.id+":availability",v.reason === "International duty" ? v.startsOn ?? e.retentionDate : e.retentionDate,"x",pick(v.id,reporters),"Availability",`${name} will miss ${!v.startsOn && !v.endsOn ? "the full" : "part of the"} ${season} IPL season. ${["Personal reasons", "Reason undisclosed"].includes(v.reason) ? v.reason : v.detail || v.reason}.`.replace(/\.+$/,"."), playerTeamIds(players[v.playerId], v.season), undefined, { playerId: v.playerId, absenceThrough: v.endsOn, absenceSeason: !v.startsOn && !v.endsOn ? season : undefined });
  }
  for (const row of e.archive) {
    const date = e.finalsBySeason.get(row.season);
    if (!date) continue;
    const awards = [
      ["Orange Cap", row.orangeCap],
      ["Purple Cap", row.purpleCap],
      ["Emerging Player", row.emergingPlayer],
      ["Most Valuable Player", row.mvp],
    ] as const;
    for (const [title, award] of awards) {
      if (!award?.name) continue;
      const candidates = Object.values(players).filter(p => p.name === award.name &&
        (p.iplHistory?.some(entry => Number(entry.season) === row.season && entry.teamId === award.teamId) ||
         (row.season === season && p.currentTeamId === award.teamId)));
      const photo: Post["photo"] = candidates.length === 1 ? {
        playerId: candidates[0].id, teamId: award.teamId,
        kind: title === "Orange Cap" ? "orange" : title === "Purple Cap" ? "purple" : "award",
      } : undefined;
      add(`honour:${row.season}:${title}`, date, "instagram", award.teamId + "Official", "SeasonHonours",
        pick(title+row.season, [
          `One more reason to remember this season. ${award.name} takes the ${title} for ${row.season}.`,
          `A moment for ${award.name} before we close the book on ${row.season}. The ${title} goes home with them.`,
         ]), [award.teamId], { title, detail: award.name }, undefined, photo);
    }
  }
  return output;
}
type PreviewAngle = "opener" | "rematch" | "next" | "final";
export function previewVoices(id: string, date: string, side: string, opponent: string, angle: PreviewAngle, lastWinner?: string) {
  const pair = side + " v " + opponent;
  const angles: Record<PreviewAngle, string[]> = {
    opener: [
      `First team sheet of the season for ${side}. I'll be looking at the opening pair before anything else. Who do you want taking strike?`,
      `We've spent the winter naming XIs. Tomorrow's discussion is more interesting: who misses out when ${side} actually have to pick eleven?`,
      `Fixture list bookmarked. Hands up if you've already planned your evening around ${pair}.`,
      `New season ritual: pick a player to follow before a ball is bowled. Who's yours for ${side}, and why?`],
    rematch: [
      `${lastWinner} won the last meeting. If both teams could change just one thing for ${pair}, where would you start?`,
      `Back to ${pair}. I keep seeing the last result quoted as a prediction. What matchup could make this one play out differently?`,
      `The scorebook says ${lastWinner} took their last meeting. Anyone backing a different ending this time?`,
      `Second look at the same opposition is a gift for selectors. I'd like to see whether ${side} stick with the same balance against ${opponent}.`],
    next: [
      `Anyone else keep changing their mind about the extra batter? Against ${opponent} I'd like the bowling cover, right up until that third wicket falls.`,
      `One thing to watch in ${pair}: who gets the ball as soon as the field goes back. That usually tells you a fair bit about the captain's plans.`,
      `The thing I want to see from ${side} against ${opponent} is how they use their Impact option. Would you save it for the chase?`,
      `Match thread for ${pair} is open. Give me one matchup you want to see rather than a score prediction.`,
      `Who's your first change against ${opponent}? I'm more interested in that call than the toss prediction.`],
    final: [
      `Final day. I can name half a dozen clever changes and I don't think I'd actually make one. Would you stick with the XI that got ${side} here?`,
      `How are you watching ${pair}? Big group, radio, or refusing to move from the chair where you watched the qualifier?`,
      `A season of selection arguments and now it comes down to ${pair}. Which player do you most want to see have their moment?`],
  };
  const platform = pick(id, ["x","reddit","instagram"] as const);
  const username = platform === "x" && hash(id+"group") % 3 !== 0
    ? supporterName(side, id+"voice", 1)
    : supporterGroup(side, platform);
  return post(id, date, platform, username, "BeforeTheToss", pick(id+"angle",angles[angle]), platform === "instagram" ? {title:pair,detail:"From the stands"} : undefined);
}

export function seasonMilestones(fixtures: readonly {id:string; date?:string; played:boolean; simulation?:MatchSimulationRecord; teamA:string; teamB:string}[], players: Record<string,Player>, day:string, season:number) {
  const posts: Post[] = [];
  const totals = new Map<string,{runs:number;wickets:number}>();
  const seen = new Set<string>();
  const ordered = fixtures.filter(f => f.played && f.date && f.date <= day).slice().sort((a,b) => a.date!.localeCompare(b.date!) || a.id.localeCompare(b.id));
  // A missing scorecard makes later cumulative totals unreliable.
  let complete = true;
  for (const f of ordered) {
    if (!f.simulation?.innings?.length) { complete = false; continue; }
    if (!complete) continue;
    const id = `season:${season}:${f.id}`, date = f.date!;
    for (const lineup of Object.values(f.simulation.lineups ?? {})) {
      for (const pid of lineup.finalXI) {
        const p = players[pid];
        if (!seen.has(pid) && p?.careerState?.origin === "generated" && p.careerState.generatedSeason === season) {
          posts.push({ ...post(id+":debut:"+pid,date,"instagram",p.name,"Debut",pick(pid,[
            `My first IPL game. The shirt's coming home with me, whatever anyone says.`,
            `Been imagining that walk out for years. To everyone who got me here, I hope you caught it.`,
            `Going to keep the team sheet from this one. First IPL appearance for ${lineup.teamId}.`]),{title:"IPL debut",detail:p.name+" · "+lineup.teamId}), photo: {playerId: pid, teamId: lineup.teamId, kind: "debut", homeId: f.teamA}, teamIds: [f.teamA, f.teamB] });
        }
        seen.add(pid);
      }
    }
    for (const inn of f.simulation.innings) {
      for (const kind of ["runs","wickets"] as const) {
        const rows = kind === "runs" ? inn.batting.map(b => ({...b,value:b.runs})) : inn.bowling.map(b => ({...b,value:b.wickets}));
        const interval = kind === "runs" ? 250 : 10;
        for (const row of rows) {
          const total = totals.get(row.id) ?? {runs:0,wickets:0};
          const before = total[kind];
          total[kind] += row.value;
          totals.set(row.id,total);
          if (Math.floor(before/interval) === Math.floor(total[kind]/interval)) continue;
          const key = id+":"+kind+":"+row.id;
          posts.push({ ...post(key,date,"x",pick(key,stats),"Milestone",pick(key,[
            `${row.name} started the game on ${before} ${kind} for the season. Add today's ${row.value} and the tally stands at ${total[kind]}.`,
            `Another marker for ${row.name}: ${total[kind]} ${kind} this IPL, including ${row.value} today.`])), photo: { playerId: row.id, teamId: kind === "runs" ? inn.battingTeamId : inn.bowlingTeamId,
              kind: kind === "runs" ? "batting" : "bowling", homeId: f.teamA }, teamIds: [f.teamA, f.teamB] });
        }
      }
    }
  }
  return posts;
}
