import { additionalRedditExchanges, platformReplyWriting, redditExchanges, replyWriting, type ReplyLine } from "./socialReplyWriting";
import { composedReplyWriting } from "./socialComposedReplyWriting";
import type { PublishedSocialPost as Post } from "./socialPublication";
import { isSupporterPost, socialMatchAudience, socialMatchReplyAuthors, socialReplyAuthors, socialAuthorName } from "./socialVoices";

const replyCopy = {
  batting: [
    "I'd watch the first few balls back. How a batter gets going tells you quite a bit about the rest of the innings.",
    "The boundary clips are fun, but keep the singles in the highlights too. They tell you how often the bowlers got a chance to settle.",
    "It's worth putting the score next to what the other batters managed on the same pitch.",
    "Would you change the field first or go straight to a different bowler?",
    "The next thing I want to see is how teams bowl to that batter after watching this back.",
    "I'd pull out the overs against spin separately. The overall rate can hide a big difference between matchups.",
    "I'd look at the scoring between boundaries. A batter who keeps finding one makes it harder to hide a weaker over.",
    "How much of the scoring came before the field spread? That's the split I'd be keen to see.",
  ],
  bowling: [
    "I'd like to see the full spell. The deliveries that set up a wicket barely ever make the highlights.",
    "I'd be interested in what the batters were trying to target. That usually tells you more than the figures alone.",
    "Which end would you give that bowler next time? I'd want to see what the captain had in mind for the matchup.",
    "Winning an over without a wicket matters too. It can force the batter to take a chance at the other end.",
    "I'd compare this with the other spells before deciding how much was the surface and how much was the bowling.",
    "Did the captain bring them on at the planned time or because the previous over changed things?",
    "The attacking option can look expensive on paper. I'd check which batter was at the other end before judging it.",
  ],
  selection: [
    "I'd like to see the batting order as well as the XI. A good pick in the wrong spot can still leave the same problem.",
    "Who's covering the death if the first-choice bowler has an off day?",
    "I want to see who gets the difficult overs before judging the balance of the side.",
    "I'd keep some flexibility for the toss. A side picked for defending a total can look different when it has to chase.",
    "I'd give a settled combination a proper run before changing the order again.",
  ],
  result: [
    "The score tells you where it finished. I'd go back through the middle overs to see how it got there.",
    "Always interested in which call looked right at the time and wrong once the match was over.",
    "The first thing I'm looking up is who still had overs left when it mattered.",
    "Give me the full replay before the group chat agrees on who to blame.",
    "I want to see what both sides carry into the next game. There's usually something in the losing performance worth keeping.",
    "I'd look at what happened straight after each wicket. That's often where one side gets a run of quiet balls going.",
    "Which passage would you show someone who only saw the score at the end?",
    "I'm curious which batting matchup both captains were trying to avoid.",
  ],
  market: [
    "I'd start with the list of players they already have for that role. That's where you see whether this would solve a problem.",
    "How much room would they have left to address the other gaps?",
    "Price matters, but so does how easily the club can replace those overs or runs.",
    "My first question is where the player would actually fit in the XI.",
    "I'd wait to see how the rest of the squad shapes up. One move can look very different once you know who's around it.",
  ],
  staff: [
    "The first few selections should tell us what the coaching staff want the side to look like.",
    "I'm interested in who handles the bowling group and how much freedom the captain gets.",
    "I'd give the staff time to settle before reading too much into a single team sheet.",
    "The next squad decisions will tell us more about the plan than the press conference.",
    "I want to hear how they plan to bring the younger players through.",
  ],
  honours: [
    "These are the posts I come back to when the next season starts.",
    "Would love a look back at the performances that made this possible.",
    "This will get talked about in our group chat for a long time.",
    "Someone put together the full season highlights, please.",
    "The people who watched week in, week out will have their own favourite moment.",
  ],
  availability: [
    "Who covers that role for the games they miss?",
    "I'd rather see the club give the replacement a proper run of games.",
    "This could change the balance of the XI. I wonder if they'll cover it with one player or change two spots.",
    "Hope they get the time they need. The club has to make a plan either way.",
    "Useful to know now so the side has time to try other combinations.",
  ],
  general: [
    "Interested to see what the club does with this over the next few games.",
    "This is exactly the conversation we were having in the stands.",
    "I'd like to hear how the club sees it.",
    "The next team sheet should give us a better idea of where this is going.",
    "I can see why there's a debate about this.",
    "This is going straight into the matchday group chat.",
    "I want to come back to this after the next fixture.",
  ],
};

function seed(key: string) {
  let value = 2166136261;
  for (const char of key) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return value >>> 0;
}

export function socialEngagement(post: Post, day: string) {
  const draw = seed(post.id);
  const major = /champion|century|retirement|farewell|honours|superover|milestone/i.test(post.tag);
  const personal = isSupporterPost(post) && !post.username.startsWith("r/");
  const reach = major ? 240 : personal ? 12 : 76;
  const age = Math.min(3, Math.max(0, (Date.parse(day.slice(0, 10)) - Date.parse(post.publishedAt.slice(0, 10))) / 86_400_000)) || 0;
  const growth = 1 + age / 6;
  const replies = personal ? (draw % 5 === 0 ? 0 : 1 + draw % 8) : 4 + draw % reach;
  return {
    replies: Math.floor(replies * growth),
    selected: Math.min(replies, personal ? 2 + draw % 2 : 3 + draw % 4),
    likes: Math.floor((personal ? draw % 18 : reach + seed(post.id + ":likes") % (reach * 7)) * growth),
    shares: Math.floor((personal ? draw % 4 : 2 + seed(post.id + ":shares") % reach) * growth),
  };
}

export function legacySelectedSocialReplies(post: Post, existing: Post[], teamId: string, count: number): Post[] {
  const topic = post.tag.toLowerCase();
  const copy = /bowling|spell/.test(topic) ? replyCopy.bowling
    : /batting|century|partnership|numbers/.test(topic) ? replyCopy.batting
    : /selection|preview|fixtures|beforethetoss/.test(topic) ? replyCopy.selection
    : /trade|auction|squadbuilding|retention/.test(topic) ? replyCopy.market
    : /coach|staff|dugout/.test(topic) ? replyCopy.staff
    : /champion|retirement|farewell|honours|milestone|clubhistory/.test(topic) ? replyCopy.honours
    : /injur|availability|withdraw|medical|recovery/.test(topic) ? replyCopy.availability
    : /match|superover|captain|playersview/.test(topic) ? replyCopy.result
    : replyCopy.general;
  const occupied = new Set([socialAuthorName(post), ...existing.map(socialAuthorName)]);
  const clubs = Array.from(new Set([...(post.teamIds ?? []), teamId]));
  const authors = Array.from(new Set(clubs.flatMap(club => socialReplyAuthors(club, post.platform))));
  const rankedAuthors = authors.filter(name => !occupied.has(name))
    .sort((a, b) => seed(post.id + a) - seed(post.id + b));
  const copyOffset = seed(post.id + ":copy") % copy.length;
  const size = Math.min(copy.length, Math.max(0, count - existing.length));
  const selectedAuthors = rankedAuthors.slice(0, size);
  const statsAccount = copy === replyCopy.batting ? "Batting Almanac" : copy === replyCopy.bowling ? "Spell Tracker" : undefined;
  if (statsAccount && selectedAuthors.length > 1 && !occupied.has(statsAccount) && seed(post.id + ":analyst") % 4 === 0) {
    selectedAuthors[selectedAuthors.length - 1] = statsAccount;
  }
  return selectedAuthors.map((username, index) => ({
    id: post.id + ":selected-reply:" + username,
    parentId: post.id,
    platform: post.platform,
    tag: "Supporters",
    publishedAt: post.publishedAt,
    username,
    comment: username === statsAccount
      ? copy === replyCopy.batting
        ? "One split worth checking on the card is scoring rate before and after the powerplay. The overall strike rate combines two very different fields."
        : "I'd put the dot-ball rate next to the economy. Two spells can cost the same even if one spends far more time keeping the batter under pressure."
      : copy[(copyOffset + index) % copy.length],
  }));
}

export function socialReplyLikes(reply: Post) {
  return reply.username.endsWith(" Manager") ? 0 : seed(reply.id + ":likes") % 22;
}

export function readableSocialReplyCount(post: Post, day: string) {
  const { replies, selected } = socialEngagement(post, day);
  const tier = replies >= 120 ? 3 : replies >= 60 ? 2 : replies >= 25 ? 1 : 0;
  if (post.platform === "reddit") return Math.min(replies, 10 + 4 * tier);
  return tier ? Math.min(replies, 5 + 2 * tier) : selected;
}

type ReplyTopic = keyof typeof replyWriting;

export function socialReplyTopic(post: Post): ReplyTopic | "result" | undefined {
  const key = post.id.split(":").pop();
  const text = post.comment;
  switch (post.tag) {
    case "BattingDiscussion": return "losingInnings";
    case "Century": return "hundred";
    case "BattingStats": {
      if (post.match?.winner && post.match.featuredTeam && post.match.winner !== post.match.featuredTeam) return "losingInnings";
      const score = /:\s*(\d+)\*?\s+off\s+(\d+)/.exec(text);
      if (score && Number(score[1]) >= 100) return Number(score[2]) <= 50 ? "fastHundred" : "hundred";
      return "batting";
    }
    case "BowlingStats": return /five or more/i.test(text) ? "five" : "bowling";
    case "Bowling":
    case "FormerPlayers": return "bowling";
    case "Partnerships":
    case "ByTheNumbers": return "partnership";
    case "MatchAward":
    case "PlayersView": return "award";
    case "Champions": return "title";
    case "ClubHistory":
      return "record";
    case "SeasonHonours": return /\b(?:new record|record broken|all-time record)\b/i.test(text) ? "record" : "seasonAward";
    case "MatchDiscussion":
    case "Matchday": return /DLS/i.test(text + " " + (post.graphic?.title ?? "")) ? "rainResult"
      : post.match?.close ? "close" : post.match?.winner ? "result" : undefined;
    case "CaptainsCorner": return /taking the points|walk.*dressing room/i.test(text) ? "captainWin" : "captainLoss";
    case "Dugout": return post.match?.close ? "close" : post.match?.winner ? "result" : undefined;
    case "SuperOver": return /\b(?:three batters|who .*bat|which .*bat)\b/i.test(text) ? "superOver" : "close";
    case "TradeWatch": return "tradeRumour";
    case "TradeDesk":
    case "SquadBuilding": return "trade";
    case "Retentions": return "retention";
    case "Auction": return "auction";
    case "CoachingRoom":
      if (/dismiss|part ways|sack|left his role|leaves|has come to an end|signing off/i.test(text)) return "dismissal";
      return post.supporterMood && post.supporterMood.approval + post.supporterMood.trend < 55 ? "staffCritical" : "staffPositive";
    case "Farewell": return "farewell";
    case "Availability":
    case "MedicalUpdate": return "absence";
    case "Recovery": return "recovery";
    case "Selection": return /impact call/i.test(text) ? "impact" : "selection";
    case "Fixtures":
    case "MatchPreview":
    case "BeforeTheToss": return "preview";
    case "RainWatch": return /\b(?:revised chase|revised target|the target|missing number)\b/i.test(text) ? "revisedChase" : "weather";
    case "Supporters":
      if (key === "fan-batter") return "batting";
      if (key === "fan-award-caption") return "award";
      if (key === "fan-debate" || key === "fan-review" || key === "fan-rebuild") return "selection";
      if (key === "fan-away-caption") return "fanLoss";
      if (key === "fan-caption") return "fanWin";
      if ((key === "terrace" || key === "fan-home") && post.match?.winner) {
        return /hurts|fair play|mute button|rewriting the team sheet|sack the whole team/i.test(text) ? "fanLoss" : "fanWin";
      }
      if (post.id.includes(":fan:") && !post.match) return "trade";
      if (post.id.startsWith("supporter-pulse:")) {
        if (key === "staff") return post.supporterMood && post.supporterMood.approval < 55 ? "staffCritical" : "staffPositive";
        if (key === "squad" || key === "leadership") return "selection";
        if (key === "injuries") return "absence";
      }
      if (post.match?.winner) return "result";
      return undefined;
    default:
      return /milestone|record|first/i.test(post.tag) ? "record" : undefined;
  }
}

function statReactions(post: Post): string[] {
  if (post.tag === "BattingStats") {
    const score = /^([^:\n]+):\s*(\d+)(\*)?\s+off\s+(\d+)\b/.exec(post.comment);
    if (score) {
      const [, batter, runs, unbeaten, balls] = score;
      return [
        `${runs} off ${balls} and I was just hoping ${batter} would get a start. Glad I kept my predictions to myself.`,
        unbeaten ? `${batter} got to ${runs} and they still couldn't get them out. Ouch.` : `I looked away for a bit and came back to ${batter} on ${runs}. That's my evening plans gone.`,
      ];
    }
  }
  if (post.tag === "BowlingStats") {
    const figures = /\b([3-9])\/(\d+)\b/.exec(post.comment);
    if (figures) return [
      `${figures[1]} for ${figures[2]}. Good luck fitting that spell into thirty seconds of highlights.`,
      `I'd have taken one wicket. ${figures[1]} is taking liberties.`,
    ];
  }
  return [];
}

export function repairDetachedSocialReplies(post: Post, replies: Post[], keep: (id: string) => boolean): Post[] {
  const topic = socialReplyTopic(post);
  const outdated = topic === "superOver" ? replyWriting.close
    : topic === "revisedChase" ? replyWriting.weather
    : topic === "seasonAward" ? replyWriting.record : undefined;
  if (!topic || topic === "result" || !outdated) return replies;
  const parents = new Set(replies.map(reply => reply.parentId));
  const writing = new Set(replies.map(reply => reply.comment));
  const updated = replies.map(reply => {
    if (reply.parentId !== post.id || parents.has(reply.id) || keep(reply.id) || !outdated.includes(reply.comment)) return reply;
    const choices = replyWriting[topic].filter(line => !writing.has(line));
    if (!choices.length) return reply;
    const comment = choices[seed(reply.id + ":relevance") % choices.length];
    writing.add(comment);
    return { ...reply, comment };
  });
  return updated.some((reply, index) => reply !== replies[index]) ? updated : replies;
}

export function createSocialReplies(post: Post, teamId: string, count: number, busy = false): Post[] {
  const topic = socialReplyTopic(post);
  if (!topic || count === 0) return [];
  const audience = socialMatchAudience(post);
  const clubs = audience ? [audience] : Array.from(new Set(post.teamIds?.length ? post.teamIds : [teamId]));
  const allegiance = post.teamIds?.includes(teamId) ? teamId : post.match?.winner ?? clubs[0];
  const pool = clubs.flatMap(club => (audience || busy ? socialMatchReplyAuthors(club, post.platform) : socialReplyAuthors(club, post.platform)).map(username => ({ username, club })))
    .filter(author => author.username !== socialAuthorName(post));
  const ordered = pool.sort((a, b) => {
    const weight = (club: string) => club === allegiance ? 0 : 0.55;
    return seed(post.id + a.username) / 4294967296 + weight(a.club) - seed(post.id + b.username) / 4294967296 - weight(b.club);
  });
  if (!ordered.length) return [];
  const replies: Post[] = [];
  const used = new Set<string>();
  function add(text: string, username: string, parentId: string, key: string): Post {
    const reply = {
      id: `${post.id}:reply-v1:${key}`, rootId: post.id, parentId, platform: post.platform,
      tag: "Supporters", publishedAt: post.publishedAt, username, comment: text,
    };
    replies.push(reply);
    used.add(text);
    return reply;
  }

  const debateKey = topic === "result" || topic === "close" || topic === "rainResult" ? "result"
    : topic === "losingInnings" ? "losingInnings"
    : ["batting", "hundred", "fastHundred", "partnership"].includes(topic) ? "batting"
    : ["trade", "tradeRumour", "retention", "auction"].includes(topic) ? "market"
    : topic === "selection" || topic === "impact" ? "selection"
    : topic === "farewell" ? "farewell"
    : topic === "absence" ? "absence"
    : ["staffPositive", "staffCritical", "dismissal"].includes(topic) ? "staff" : undefined;
  const exchange = post.platform === "reddit" && debateKey && ordered.length >= 2 && count >= 3
    ? redditExchanges[debateKey][seed(post.id + ":exchange") % redditExchanges[debateKey].length]
    : undefined;
  if (exchange) {
    const branch = (node: ReplyLine, parentId: string, parentAuthor: string, key: string, budget: number) => {
      if (budget <= 0) return;
      const authors = ordered.filter(author => author.username !== parentAuthor);
      const author = authors[seed(post.id + key) % authors.length];
      const reply = add(node.text, author.username, parentId, key);
      const children = node.children ?? [];
      const slots = Math.min(budget - 1, children.length);
      for (let index = 0; index < slots; index++) {
        branch(children[index], reply.id, author.username, key + "." + index, index === 0 ? budget - slots : 1);
      }
    };
    branch(exchange, post.id, post.username, "thread", Math.min(count - 1, busy ? 10 : 6));
    if (busy && debateKey) {
      const second = [...redditExchanges[debateKey], ...additionalRedditExchanges[debateKey]].filter(node => node !== exchange);
      const start = seed(post.id + ":extra-exchanges") % second.length;
      for (let index = 0; index < second.length && replies.length < count - 3; index++) {
        const node = second[(start + index) % second.length];
        branch(node, post.id, post.username, "thread-extra:" + index, Math.min(count - 3 - replies.length, 7));
      }
    }
  }
  const openingAuthors = new Set(replies.filter(reply => reply.parentId === post.id).map(reply => reply.username));
  const rootAuthors = ordered.filter(author => !openingAuthors.has(author.username));
  const rootLimit = Math.min(rootAuthors.length, Math.max(0, count - replies.length), busy ? count : exchange ? 3 : 5);
  const statCopy = statReactions(post);
  const platformCopy: Partial<Record<ReplyTopic, string[]>> = post.platform === "reddit" ? {} : platformReplyWriting[post.platform];
  for (let index = 0; index < rootLimit; index++) {
    const author = rootAuthors[index];
    const resultTopic = author.club === post.match?.winner ? "win" : "loss";
    const main = topic === "result" ? resultTopic : topic;
    const voice = platformCopy[main] ?? [];
    const choice = seed(post.id + author.username + ":copy");
    const useExtendedCopy = seed(post.id + author.username + ":reply-length") % 4 === 0;
    let copy = choice % 3 === 0 ? [...voice, ...replyWriting[main]] : [...replyWriting[main], ...voice];
    if ((main === "batting" || main === "hundred" || main === "fastHundred") && /\d+\*/.test(post.comment)) copy.push(...replyWriting.unbeaten);
    let extendedTopic = main;
    if (main === "staffPositive" || main === "staffCritical") {
      const alternate = main === "staffPositive" ? "staffCritical" : "staffPositive";
      if (seed(post.id + author.username + ":stance") % 5 === 0) {
        copy = [...replyWriting[alternate]];
        extendedTopic = alternate;
      }
    }
    const eligible = (text: string) => !used.has(text) && (!audience || !text.startsWith("As someone whose team won"));
    const options = copy.filter(eligible);
    const extended = useExtendedCopy ? composedReplyWriting[extendedTopic].filter(text => eligible(text)
      && (post.platform !== "x" || text.length <= 280)) : [];
    const platformOptions = voice.filter(text => options.includes(text));
    const anchors = statCopy.filter(text => !used.has(text));
    const writing = index === 0 && anchors.length ? anchors : extended.length ? extended
      : choice % 3 === 0 && platformOptions.length ? platformOptions : options;
    if (writing.length) add(writing[choice % writing.length], author.username, post.id, "root:" + index);
  }
  return replies;
}

export function extendSocialReplies(post: Post, existing: Post[], teamId: string, target: number): Post[] {
  if (existing.length >= target) return existing;
  const candidates = createSocialReplies(post, teamId, target, true);
  const candidatesById = new Map(candidates.map(reply => [reply.id, reply]));
  const available = new Map(existing.map(reply => [reply.id, reply]));
  const writing = new Set(existing.map(reply => reply.comment));
  const additions: Post[] = [];
  for (const reply of candidates) {
    if (existing.length + additions.length >= target) break;
    const parentId = reply.parentId;
    if (parentId && parentId !== post.id && available.get(parentId)?.comment !== candidatesById.get(parentId)?.comment) continue;
    if (writing.has(reply.comment)) continue;
    if (parentId === post.id && existing.some(old => old.parentId === parentId && old.username === reply.username)) continue;
    if (available.has(reply.id)) {
      if (parentId !== post.id || reply.id.includes(":thread")) continue;
      const extra = { ...reply, id: reply.id + ":extra" };
      if (available.has(extra.id)) continue;
      additions.push(extra);
      available.set(extra.id, extra);
    } else {
      additions.push(reply);
      available.set(reply.id, reply);
    }
    writing.add(reply.comment);
  }
  return additions.length ? [...existing, ...additions] : existing;
}

export function reconcileSocialMatchAudience(post: Post, replies: Post[]): Post[] {
  const audience = socialMatchAudience(post);
  if (!audience || !replies.length) return replies;
  const postAuthor = socialAuthorName(post);
  const authors = socialMatchReplyAuthors(audience, post.platform).filter(name => name !== postAuthor);
  if (!authors.length) return replies;
  const repliesById = new Map(replies.map(reply => [reply.id, reply]));
  const updated = new Map<string, Post>();
  const used = new Map<string, Set<string>>();
  for (const reply of replies) {
    const name = socialAuthorName(reply);
    if (!authors.includes(name)) continue;
    const parent = reply.parentId ?? post.id;
    const siblings = used.get(parent) ?? new Set<string>();
    siblings.add(name);
    used.set(parent, siblings);
  }
  const usedCopy = new Set(replies.map(reply => reply.comment));
  const winning = post.match?.winner === audience;
  const outcome = winning ? "win" : "loss";
  const opposite = winning ? "loss" : "win";
  const oppositeCopy = new Set([
    ...replyWriting[opposite],
    ...(post.platform === "reddit" ? [] : platformReplyWriting[post.platform][opposite]),
  ]);

  const update = (reply: Post): Post => {
    const existing = updated.get(reply.id);
    if (existing) return existing;
    const parent = reply.parentId;
    const savedParent = parent ? repliesById.get(parent) : undefined;
    const parentAuthor = savedParent ? update(savedParent).username : postAuthor;
    const siblings = used.get(parent ?? post.id) ?? new Set<string>();
    const eligible = authors.filter(name => name !== parentAuthor);
    const unused = eligible.filter(name => !siblings.has(name));
    const choices = unused.length ? unused : eligible;
    const originalName = socialAuthorName(reply);
    const username = reply.username.endsWith(" Manager") || eligible.includes(originalName) || !choices.length
      ? reply.username : choices[seed(reply.id + ":club") % choices.length];
    let comment = reply.comment;
    if ((post.match?.winner && oppositeCopy.has(comment)) || comment.startsWith("As someone whose team won")) {
      const replacement = replyWriting[outcome].filter(line => !usedCopy.has(line));
      if (replacement.length) comment = replacement[seed(reply.id + ":outcome") % replacement.length];
      usedCopy.add(comment);
    }
    siblings.add(username);
    used.set(parent ?? post.id, siblings);
    const next = username === reply.username && comment === reply.comment ? reply : { ...reply, username, comment };
    updated.set(reply.id, next);
    return next;
  };
  const next = replies.map(update);
  return next.some((reply, index) => reply !== replies[index]) ? next : replies;
}
