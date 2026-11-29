import type { PublishedSocialPost } from './socialPublication';
import { classifyReplyText } from './socialReplyClassifier';

export type ReplyAspect = 'result' | 'batting' | 'bowling' | 'fielding' | 'battingOrder' | 'bowlingAssignment' | 'selection' | 'captaincy' | 'rain' | 'superOver' | 'trade' | 'auction' | 'retention' | 'coaching' | 'availability' | 'retirement' | 'record' | 'supporters' | 'general';
export type ReplyIntent = 'praise' | 'criticism' | 'suggestion' | 'question' | 'agreement' | 'disagreement' | 'correction' | 'sympathy' | 'gratitude' | 'taunt' | 'abuse' | 'joke' | 'reaction' | 'unclear';
export type ReplyAction = 'keep' | 'drop' | 'pick' | 'batAt' | 'bowl' | 'avoidBowling' | 'sign' | 'keepContract' | 'release';
export type FactQuestion = 'runs' | 'balls' | 'strikeRate' | 'wickets' | 'economy' | 'conceded' | 'winner' | 'target' | 'overs' | 'award' | 'fee' | 'tradeStatus' | 'return' | 'battingPosition' | 'bowlingOver' | 'appearance';

export interface ReplyEntity {
  id: string;
  name: string;
  kind: 'player' | 'team' | 'staff';
  aliases?: readonly string[];
}

export interface ReplyPoint {
  intent: ReplyIntent;
  learnedIntent?: ReplyIntent;
  aspect: ReplyAspect;
  subject?: ReplyEntity;
  team?: ReplyEntity;
  otherTeam?: ReplyEntity;
  otherSubject?: ReplyEntity;
  recipient?: 'manager' | 'parentAuthor' | 'namedPerson' | 'supporters';
  praiseKind?: 'favourite' | 'superlative' | 'acclaim';
  candidates?: ReplyEntity[];
  confidence: 'clear' | 'inferred' | 'ambiguous' | 'unknown';
  action?: ReplyAction;
  position?: number;
  factQuestion?: FactQuestion;
  pricePremiumCr?: number;
  decisionTiming?: 'past' | 'proposed';
  quoted: boolean;
  reported: boolean;
  hypothetical: boolean;
  negated: boolean;
  text: string;
}

export interface ReplyInterpretation {
  rootId: string;
  parentId: string;
  branchIds: string[];
  points: ReplyPoint[];
  tone: 'abusive' | 'emphatic' | 'sarcastic' | 'playful' | 'frustrated' | 'plain';
  parentTeamId?: string;
}

export function normalizeReplyText(value: string) {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’‘]/g, "'")
    .replace(/[ʼ']/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function buildReplyEntityIndex(entities: readonly ReplyEntity[]) {
  const aliases = new Map<string, ReplyEntity[]>();
  const maximumWords = 5;
  for (const entity of entities) {
    const parts = normalizeReplyText(entity.name).split(' ');
    const last = parts.at(-1) ?? '';
    if (!parts[0]) continue;
    const names = new Set([entity.name, ...entity.aliases ?? [], ...conventionalNicknames[parts.join(' ')] ?? [], ...(entity.kind !== 'team' && parts.length > 1 ? [last, ...(parts[0].length >= 5 ? [parts[0]] : []), `${parts[0][0]} ${last}`, `${parts[0]} ${last}`] : [])]);
    for (const name of Array.from(names)) {
      const key = normalizeReplyText(name);
      if (key.length < 2 || key.split(' ').length > maximumWords) continue;
      const matches = aliases.get(key) ?? [];
      matches.push(entity);
      aliases.set(key, matches);
    }
  }
  return { aliases, maximumWords, teams: new Map(entities.filter(e => e.kind === 'team').map(e => [e.id, e])) };
}

function findMentions(text: string, index: ReturnType<typeof buildReplyEntityIndex>) {
  const words = text.split(' ');
  const mentions: { name: string; matches: ReplyEntity[] }[] = [];
  for (let i = 0; i < words.length; i++) {
    for (let length = Math.min(index.maximumWords, words.length - i); length > 0; length--) {
      const name = words.slice(i, i + length).join(' ');
      const matches = index.aliases.get(name);
      if (!matches) continue;
      mentions.push({ name, matches: Array.from(new Map(matches.map(entity => [entity.id, entity])).values()) });
      i += length - 1;
      break;
    }
  }
  return mentions;
}

function closeSpelling(left: string, right: string) {
  if (left.length < 4 || right.length < 4 || Math.abs(left.length - right.length) > 1 || left[0] !== right[0]) return false;
  let a = 0;
  let b = 0;
  while (left[a] === right[b] && a < left.length && b < right.length) { a++; b++; }
  if (left.length === right.length) {
    return left.slice(a + 1) === right.slice(b + 1)
      || (left[a] === right[b + 1] && left[a + 1] === right[b] && left.slice(a + 2) === right.slice(b + 2));
  }
  return left.length > right.length ? left.slice(a + 1) === right.slice(b) : left.slice(a) === right.slice(b + 1);
}

export function socialReplyBranch(root: PublishedSocialPost, parent: PublishedSocialPost, replies: readonly PublishedSocialPost[]) {
  const posts = new Map(replies.map(post => [post.id, post]));
  const branch: PublishedSocialPost[] = [];
  const seen = new Set<string>();
  let entry: PublishedSocialPost | undefined = parent;
  while (entry && entry.id !== root.id && !seen.has(entry.id)) {
    branch.push(entry);
    seen.add(entry.id);
    entry = entry.parentId ? posts.get(entry.parentId) : undefined;
  }
  return branch;
}

const aspectRules: readonly [ReplyAspect, RegExp][] = [
  ['superOver', /\b(?:super over|one over eliminator)\b/],
  ['rain', /\b(?:dls|duckworth lewis|rain|revised (?:chase|target)|shortened (?:game|chase)|(?:how many|extra|fewer) overs.*chase)\b/],
  ['fielding', /\b(?:catch|catches|dropped him|dropped (?:on|twice)|drop(?:ped)? (?:a |the )?(?:catch|sitter)|field went back|slip|fielding|misfield|run out|boundary rider)\b/],
  ['battingOrder', /\b(?:(?:at|to|at number|at no) (?:[1-9]|1[01]|one|two|three|four|five|six|seven|eight|nine|ten|eleven)|number (?:three|four|five|six|\d+)|no [1-9]|batting (?:position|order)|down the order|up the order|open(?:s|ing|er)?|middle order)\b/],
  ['bowlingAssignment', /\b(?:bowl(?:ed|ing)? (?:him |the |in the )?(?:last|final|next|death|\d+(?:st|nd|rd|th))|(?:last|final|19th|20th) over|death overs?|bowling change|give him the ball|overs? (?:left|remaining))\b/],
  ['captaincy', /\b(?:captaincy|captain|skipper|leadership|the toss)\b/],
  ['trade', /\b(?:trad\w*|swap(?:ped)?|rumou?r|linked with|exchange|approach from)\b/],
  ['retention', /\b(?:retain\w*|retention|rtm|right to match|release(?:d)?|salary|wages)\b/],
  ['auction', /\b(?:auction|hammer|bids?|bidder|purse|crores?|cr|fee|bargain|overpa(?:y\w*|id)|price tag|\d+(?:cr|lac|lakh)s?)\b/],
  ['coaching', /\b(?:coach(?:ing)?|manager role|staff|appointment|sack(?:ed|ing)?|dugout)\b/],
  ['availability', /\b(?:injur\w*|rehab\w*|withdraw\w*|available|availability|unavailable|recover\w*|fit again|fitness|back from|rested|return date)\b/],
  ['retirement', /\b(?:retir\w*|farewell|hang up|signing off|career over)\b/],
  ['record', /\b(?:record|milestone|orange cap|purple cap|mvp|emerging player|match award|player of the match|potm)\b/],
  ['selection', /\b(?:play(?:ing)? xi|starting xi|the xi|drop(?:ped|ping|s)?|bench(?:ed|ing)?|pick(?:ing)?|select\w*|squad|start (?:him|her|them)|impact player|did he play|left out|leaving .* out)\b/],
  ['bowling', /\b(?:bowl\w*|spell|economy|conced\w*|figures|wickets?|what a ball|expensive spell|dot balls)\b/],
  ['batting', /\b(?:bat\w*|knock|innings|scor\w*|runs|strike rate|century|hundred|\d+\s+off\s+\d+|boundaries|sixes|balls faced|how many balls)\b/],
  ['result', /\b(?:win|won|winning|lost|lose|loss|defeat|victory|chase|result|points|played them off)\b/],
];

const tagAspect: Partial<Record<string, ReplyAspect>> = {
  MatchDiscussion: 'result', Matchday: 'result', BattingStats: 'batting', BattingDiscussion: 'batting', Century: 'batting', Partnerships: 'batting', BowlingStats: 'bowling', Bowling: 'bowling', FormerPlayers: 'bowling', Selection: 'selection', CaptainsCorner: 'captaincy', SuperOver: 'superOver', RainWatch: 'rain', TradeDesk: 'trade', TradeWatch: 'trade', SquadBuilding: 'trade', Auction: 'auction', Retentions: 'retention', CoachingRoom: 'coaching', Availability: 'availability', MedicalUpdate: 'availability', Recovery: 'availability', Farewell: 'retirement', SeasonHonours: 'record', MatchAward: 'record', ClubHistory: 'record', Champions: 'result',
};

const conventionalNicknames: Record<string, readonly string[]> = {
  'virat kohli': ['king kohli', 'cheeku'],
  'rohit sharma': ['hitman'],
  'jasprit bumrah': ['boom boom', 'bumrah'],
  'ms dhoni': ['msd', 'thala', 'mahi'],
  'ravindra jadeja': ['jaddu'],
  'suryakumar yadav': ['sky'],
  'sunil narine': ['sunil'],
  'ab de villiers': ['abd'],
};

function questionFact(text: string, aspect: ReplyAspect): FactQuestion | undefined {
  if (/\b(?:overs? (?:did|was)|how many overs|how long (?:was|is) the chase)\b/.test(text) && aspect === 'rain') return 'overs';
  if (/\b(?:target|(?:how many|what) (?:did .* need|.* to win))\b/.test(text)) return 'target';
  if (/\b(?:who won|who beat|which team won|did .* (?:win|lose))\b/.test(text)) return 'winner';
  if (/\b(?:who .* (?:award|potm)|player of the match|man of the match)\b/.test(text)) return 'award';
  if (/\b(?:strike rate|sr)\b/.test(text)) return 'strikeRate';
  if (/\b(?:how many balls|balls faced|off how many)\b/.test(text)) return 'balls';
  if (/\b(?:how many runs|how much did .* score|what did .* score|what was .* score)\b/.test(text)) return aspect === 'bowling' || /conced|give away|went for/.test(text) ? 'conceded' : 'runs';
  if (/\b(?:how many wickets|wicket count|what were .* figures|what did .* finish with)\b/.test(text) && aspect === 'bowling') return 'wickets';
  if (/\b(?:economy|per over)\b/.test(text)) return 'economy';
  if (/\b(?:who bowled|did .* bowl (?:the )?(?:last|final|\d+(?:st|nd|rd|th)))\b/.test(text)) return 'bowlingOver';
  if (/\b(?:where did .* bat|did .* open|what (?:number|position) did|who opened)\b/.test(text)) return 'battingPosition';
  if (/\b(?:did .* (?:play|start)|was .* in (?:the )?xi|who played)\b/.test(text)) return 'appearance';
  if (/\b(?:when.*(?:back|return|available)|how long.*(?:out|injured|unavailable))\b/.test(text)) return 'return';
  if (/\b(?:how much|what (?:fee|price|salary)|how expensive|cost|what did .* pay)\b/.test(text) && ['auction', 'retention', 'trade'].includes(aspect)) return 'fee';
  if (/\b(?:confirmed|official|did .* (?:go through|sign|happen)|done deal|just a rumou?r|is it real)\b/.test(text) && aspect === 'trade') return 'tradeStatus';
  return undefined;
}

const actionRules: readonly [ReplyAction, RegExp][] = [
  ['keepContract', /\b(?:(?:dont|do not|never|wouldnt|wont|not)\s+(?:release|let .* go))\b/],
  ['release', /\b(?:never|not|wont|wouldnt|will not|would not|refuse to|no chance (?:im|we are|of)|against)\s+(?:be\s+)?(?:retain\w*|re sign\w*|renew\w*|keep\w*)\b/],
  ['avoidBowling', /\b(?:shouldnt|should not|dont|do not|wouldnt|would not|stop|never) (?:let .* )?bowl\b/],
  ['keep', /\b(?:(?:dont |do not |wouldnt |would not |shouldnt |should not |never |cant |cannot |not (?:saying|asking) (?:to )?)drop|keep .* (?:in|playing)|keep him|keep her|keep them)\b/],
  ['drop', /\b(?:drop(?:ped|ping)?|bench(?:ed|ing)?|leave .* out)\b/],
  ['batAt', /\b(?:bat\b|move\b|open\b|play .* at|try .* at|send .* in|down the order|at (?:no )?(?:three|four|five|[3-6]))/],
  ['bowl', /\b(?:bowl|give .* (?:the ball|an over))\b/],
  ['pick', /\b(?:pick|play|select|start|bring .* in|give .* a (?:game|chance))\b/],
  ['sign', /\b(?:sign|trade for|bid for|buy|go for)\b/],
  ['keepContract', /\b(?:retain|keep)\b/],
  ['release', /\b(?:release|let .* go)\b/],
];

const disagree = /^(?:nah\b|no\b(?! (?:doubt|one|brainer|wonder|question))|disagree\b|hard disagree|not really\b|other way round|thats (?:wrong|harsh|a bit harsh)|dont agree|i dont buy|i disagree)/;
const agree = /^(?:yeah\b|yep\b|yes\b|exactly\b|agreed\b|i agree\b|fair\b|true\b|spot on\b|same\b|this\b$|100 percent|couldnt agree more|youre right|that part)/;
const correction = /^(?:actually\b|correction\b|i (?:meant|never said|didnt say)|thats not what|the other (?:one|guy|bowler|batter)|wrong (?:guy|player|match)|you mean|for clarity)|\b(?:wasnt even|not .* i meant)\b/;
const compliment = /\b(?:brilliant|great|excellent|unreal|incredible|class|superb|terrific|amazing|love|outstanding|world class|quality|immense|clinical|special|what (?:a|an) (?:(?:bloody|fucking|proper|incredible) )?(?:knock|innings|spell|win|player|catch|ball|performance)|cooked|goat|take a bow|deserv\w*|so good|good call|held his nerve|proper knock|composed|carried|beautiful|fantastic|smashed it|saved us|still takes some hitting)\b/;
const complaint = /\b(?:awful|terrible|rubbish|shocking|useless|overrated|poor|bad|woeful|pathetic|stupid|bottled|ridiculous|embarrass\w*|horrid|cost us|gave away|threw it away|outclassed|blame|hopeless|liability|too slow|too expensive|never learn|another run out|another collapse|not good|isnt good|shouldnt have|still cant|cant keep|did nothing|getting away with it|ball after ball|lost the plot|handed it to them|going through the motions)\b/;
const longPosition = /\b(?:at|at number|at no|to number|to no|bat(?:ting)? (?:at )?|move .* to) (1[01]|[1-9]|one|two|three|four|five|six|seven|eight|nine|ten|eleven)\b/;
const numbers = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven'];

const supporterWords = /\b(?:fans?|supporters?|crowd|fanbase|people in the stands|away end|home end|travelling fans|stands|support from the stands)\b/;
const crowdCritique = /\b(?:arent|are not|dont|do not|isnt|is not|never|wont|didnt|did not|havent|have not|werent|were not|should|need(?:s)?|could)\b.*\b(?:back(?:ing)?|support(?:ing)?|cheer(?:ing)?|show(?:ing)? up|sing(?:ing)?|louder|more noise|turn(?:ing)? up)\b|\b(?:too quiet|dead|silent|no support|not enough support|only show up)\b/;
const appreciation = /\b(?:thank(?:s| you)(?=\s|$)|appreciat(?:e|ed|ion)|grateful|much love|respect to|shout out to)\b/;
const preference = /\b(?:(?:my|our|a|the) (?:all time )?favou?rite(?:s)?|(?:my|our) fav(?:e)?|one of (?:my|our) favou?rites)\b(?! (?:to win|for the title))/;
const superlative = /\b(?:(?:the )?best (?:in the (?:world|league|game|business)|on the planet|to ever|there is|around|for a reason)|(?:a|the) class apart|different gravy|levels above|one of the best|on another level|nobody (?:does it|plays it|bowls it) better)\b/;
const complimentDenied = /\b(?:isnt|wasnt|arent|not|never|hardly) (?:really |even |so |still )?(?:as good|good|great|brilliant|the best|my favou?rite|world class)\b|\b(?:dont|didnt|never|do not) (?:really )?(?:appreciate|love)\b/;
const personalInsult = /\b(?:you(?:re| are)? (?:(?:such|a|an|fucking|absolute|complete|total) ){0,4}(?:idiot|moron|clown|twat|dumb\s?ass|dickhead|prick|dumb|stupid)|fuck off|shut up|stfu|what an? (?:absolute |complete |total |fucking )?(?:idiot|moron|dumb\s?ass|dickhead|prick)|go fuck yourself)\b|^(?:dumb\s?ass|dickhead|moron)$/;
const physicalHarm = /\b(?:hope|wish|deserve\w*)\b.{0,58}\b(?:get(?:s|ting)? (?:hurt|injured)|(?:break|breaks|broke) (?:your|his|her|their) (?:leg|arm|neck)|injur(?:y|ed) gets worse|never recover(?:s)?|(?:you|he|she|they) (?:die|dies))\b/;
const competitiveTaunt = /\b(?:hope|bet|reckon) (?:that|this|(?:the|that) (?:loss|defeat|result|scoreline)) (?:really |still )?(?:hurts?|stings?|burns?)\b|\b(?:hold (?:that|this|the) l|take that|enjoy (?:the|that|your) (?:loss|defeat)|howd (?:you|that) like that)\b/;
const selfEvaluation = /^(?:im|i am|ive been|i have been|look at me|i (?:just |really )?(?:cooked|nailed|called))\b/;
const selfQuality = /\b(?:so good|the best|too good|different gravy|built different|too cold|unreal|class|elite|good at this|cooked|nailed|called it|goated)\b/;
const directDisagreement = /^(?:(?:nah|no|mate|bro|bruv|gng) )?(?:(?:youre|ur|you (?:are|got that|have that|have it)|youve got (?:that|it)) (?:so |just |completely )?(?:wrong|off|mistaken)|you missed the point|i (?:disagree|dont agree) with you)\b/;
const rejectedRetention = /\b(?:never|wont|wouldnt|dont|will not|would not|do not|no chance (?:im|we are|of)|refuse to|against|not)\s+(?:be\s+)?(?:retain\w*|re sign\w*|renew\w*|keep\w* (?:him|her|them))\b|\b(?:dont|do not) think\b.{0,30}\bshould (?:retain|renew|re sign)\b/;
const backedOmission = /\b(?:deserv\w*|right (?:call|decision)|rightly|justified|correct)\b.*\b(?:drop(?:ped|ping)?|bench(?:ed|ing)?|left out|leave \w+ out)\b|\b(?:dropping|benching|leaving out)\b.*\b(?:right (?:call|decision)|justified|fair enough)\b/;
const reversedOmission = /\b(?:didnt deserve|did not deserve|never deserved|wrong to|wrong call to|not (?:deserved|justified)|harsh to|shouldnt have|should not have|dont think\b.{0,24}\bdeserved)\b.*\b(?:drop(?:ped|ping)?|bench(?:ed|ing)?|left out|leave \w+ out)\b/;
const overpayment = /\b(?:overpa(?:y\w*|id)|too (?:much|expensive|pricey)|not worth (?:the|that)|costs? (?:a fortune|way more)|more than (?:he|she|they|we|the player) (?:is|are|was|were|should))\b/;
const moneyAmount = /(?:₹\s*)?(\d+(?:[.,]\d+)?)\s*(crores?|cr|lakhs?|lacs?|l)\b/;

function addressesSomeone(value: string) {
  return personalInsult.test(value) || competitiveTaunt.test(value) || physicalHarm.test(value)
    || appreciation.test(value) || directDisagreement.test(value);
}

function readPricePremium(text: string) {
  const normalized = text.toLowerCase();
  const match = moneyAmount.exec(normalized);
  if (!match) return undefined;
  const before = normalized.slice(0, match.index);
  const after = normalized.slice(match.index + match[0].length).trimStart();
  if (!/(?:overpaid|overpay(?:ing)?)\s+by\s*$/.test(before) && !/^(?:too (?:much|expensive|high)|over (?:his|her|their|the|what)|more than)\b/.test(after)) return undefined;
  const value = Number(match[1].replace(',', '.'));
  return value / (/^l/.test(match[2]) ? 100 : 1);
}

function splitReply(value: string) {
  const quotes: string[] = [];
  const protectedText = value.replace(/\bno\.(?=\s*\d)/gi, 'No').replace(/\b([A-Z])\.(?=\s+[A-Z][a-z])/g, '$1')
    .replace(/^>[^\n]*|[“"][^”"\n]+[”"]|(?<!\w)'[^'\n]+'(?!\w)/gm, quote => ` QUOTEDTEXT${quotes.push(quote) - 1} `);
  const parts = protectedText.replace(/^\s*(?:sorry|for clarity),\s*/i, '').split(/\n+|(?<=[.!?])\s+|[,;]\s*(?=(?:but\b|and\b|just\b|instead\b)|[a-z])|\s+(?=(?:but|whereas|although|however|except)\s+|and\s+(?:please|now|try|drop|bat|bowl|put|play|keep|we should|he should|she should)\b)/i)
    .filter(Boolean).slice(0, 8);
  return parts.map(part => {
    const unquoted = part.replace(/QUOTEDTEXT\d+/g, ' ').trim();
    return { text: part.replace(/QUOTEDTEXT(\d+)/g, (_, i) => quotes[Number(i)]), unquoted, quoted: unquoted !== part.trim() };
  });
}

export function interpretSocialReply(input: {
  text: string;
  root: PublishedSocialPost;
  parent: PublishedSocialPost;
  branch: readonly PublishedSocialPost[];
  index: ReturnType<typeof buildReplyEntityIndex>;
  managerTeamId: string;
  parentTeamId?: string;
  matchPlayerIds?: ReadonlySet<string>;
}): ReplyInterpretation {
  const { root, parent, index } = input;
  const ancestorTexts = [...input.branch.slice(0, 12), root].map(post => normalizeReplyText(`${post.comment} ${post.graphic?.title ?? ''} ${post.graphic?.detail ?? ''}`));
  const ancestorPeople = ancestorTexts.map(text => findMentions(text, index).flatMap(mention => mention.matches.filter(e => e.kind !== 'team')));
  const contextPeople = Array.from(new Map(ancestorPeople.flat().map(person => [person.id, person])).values());
  const inheritedAspect = tagAspect[parent.tag] && parent.id !== root.id ? tagAspect[parent.tag] : undefined;
  const parentAspect = parent.id !== root.id ? aspectRules.find(([, rule]) => rule.test(ancestorTexts[0]))?.[0] : undefined;
  const rootAspect = tagAspect[root.tag] ?? (root.match ? 'result' : 'general');
  const points: ReplyPoint[] = [];
  const clauses = splitReply(input.text);
  for (let i = clauses.length - 1; i > 0; i--) {
    const previous = clauses[i - 1];
    const next = clauses[i];
    const before = normalizeReplyText(previous.unquoted);
    const after = normalizeReplyText(next.unquoted);
    if (previous.quoted || next.quoted) continue;
    if ((index.aliases.has(after) && addressesSomeone(before)) || (index.aliases.has(before) && addressesSomeone(after))) {
      clauses.splice(i - 1, 2, { text: previous.text + ', ' + next.text, unquoted: previous.unquoted + ' ' + next.unquoted, quoted: false });
    }
  }
  const normalized = normalizeReplyText(clauses.map(clause => clause.unquoted).join(' '));
  const sarcastic = /\b(?:brilliant|great|nice|genius|love it|well done)\b.*\b(?:another|again|[03] for|collapse|run out|lost|defeat|dropped|gave away|no plan)\b/.test(normalized);
  const tone = sarcastic ? 'sarcastic' : /[😂🤣💀]|\b(?:lol|lmao|banter|gng|lads)\b/.test(input.text.toLowerCase()) ? 'playful'
    : /\b(?:fuck\w*|bloody|shit\w*|damn|crap)\b/.test(normalized) ? 'emphatic' : complaint.test(normalized) ? 'frustrated' : 'plain';

  for (const clause of clauses) {
    const clean = normalizeReplyText(clause.unquoted).replace(/^(?:but|and|however|sorry)\s+/, '');
    if (!clean && (clause.quoted || !/😂|🤣|💀|👏|🙌|🔥|❤️|💔|😢/.test(clause.text))) continue;
    const acclaim = /^(?:(?:absolute|my|our|what a) )?(?:king|queen|legend|icon|goat|skipper|cap)(?: fr| forever)?$/.test(clean)
      && !['skipper', 'cap'].includes(clean) || /^(?:my|our) (?:skipper|captain)$/.test(clean);
    const mentions = findMentions(clean, index);
    const people = mentions.map(m => m.matches.filter(e => e.kind !== 'team')).filter(m => m.length > 0);
    const exact = people[0] ?? [];
    const explicit = exact.length ? exact : contextPeople.filter(person => normalizeReplyText(person.name).split(' ')
      .some(alias => clean.split(' ').some(word => closeSpelling(word, alias))));
    const explicitTeam = mentions.flatMap(m => m.matches).find(e => e.kind === 'team');
    const firstPerson = /\b(?:we|our|ours)\b/.test(clean) || /\bwe[’'](?:re|ve|ll|d)\b/i.test(clause.unquoted);
    const spokenTeam = firstPerson || /\bus\b/.test(clean) ? index.teams.get(input.managerTeamId) : undefined;
    const team = firstPerson ? spokenTeam ?? explicitTeam : explicitTeam ?? spokenTeam;
    const otherTeam = mentions.flatMap(m => m.matches).find(e => e.kind === 'team' && e.id !== team?.id);
    const latestSubject = points.at(-1)?.subject;
    const implicitReference = /\b(?:he|him|his|she|her|they|their|them|that guy|that bowler|that batter|the other one)\b/.test(clean) || agree.test(clean) || disagree.test(clean) || people.length === 0;
    let candidates = explicit;
    if (explicit.length > 1) {
      for (const contextPeople of ancestorPeople) {
        const plausible = explicit.filter(entity => contextPeople.some(person => person.id === entity.id));
        if (plausible.length === 1) { candidates = plausible; break; }
        if (plausible.length > 1) break;
      }
      if (candidates.length > 1 && input.matchPlayerIds) {
        const inMatch = candidates.filter(entity => input.matchPlayerIds?.has(entity.id));
        if (inMatch.length === 1) candidates = inMatch;
      }
    } else if (!explicit.length && implicitReference && (!explicitTeam || /\b(?:he|him|she|her|his)\b/.test(clean))) {
      const nearest = latestSubject ? [latestSubject] : ancestorPeople.find(list => list.length > 0) ?? [];
      candidates = Array.from(new Map(nearest.map(entity => [entity.id, entity])).values());
      if (/\bthe other (?:one|guy|bowler|batter)\b/.test(clean) && candidates.length === 1 && contextPeople.length === 2) {
        candidates = contextPeople.filter(entity => entity.id !== candidates[0].id);
      }
    }
    const localAspect = aspectRules.find(([, rule]) => rule.test(clean))?.[0];
    const contextualAspect = points.at(-1)?.aspect ?? parentAspect ?? inheritedAspect ?? rootAspect;
    const crowd = supporterWords.test(clean);
    const money = moneyAmount.test(clause.unquoted);
    const marketContext = ['auction', 'trade', 'retention'].includes(contextualAspect);
    const feeCriticism = overpayment.test(clean) && (money || marketContext || localAspect === 'auction' || localAspect === 'retention' || localAspect === 'trade');
    const feeDefence = feeCriticism && /\b(?:not|wasnt|isnt|hardly|didnt|did not) (?:that |really )?(?:too much|too expensive|overpa(?:y|id))\b/.test(clean);
    const direct = /\b(?:you|your|youre|youve|youd|yourself|u|ur)\b/.test(clean);
    const selfPraise = selfEvaluation.test(clean) && selfQuality.test(clean) && !/\bi (?:know|think|reckon|hope|said)\b/.test(clean);
    const thanking = appreciation.test(clean) && !complimentDenied.test(clean);
    const taunt = competitiveTaunt.test(clean) && !/\b(?:dont|do not|never|not) (?:hope|wish|say)\b/.test(clean);
    const injuryContext = contextualAspect === 'availability' || root.tag === 'MedicalUpdate' || root.tag === 'Recovery';
    const interpersonalAbuse = (personalInsult.test(clean) || physicalHarm.test(clean) || (taunt && injuryContext))
      && !/\b(?:dont|do not|never|didnt|did not) (?:tell|say|call|hope|wish)\b/.test(clean)
      && !/^(?:you (?:said|told|called)|someone (?:said|called)|(?:the|that) (?:post|comment) says)\b/.test(clean);
    const recipient: ReplyPoint['recipient'] = crowd ? 'supporters'
      : selfPraise ? 'manager'
      : (thanking || taunt || interpersonalAbuse || directDisagreement.test(clean)) && exact.length && (!direct || !/\babout\b/.test(clean)) ? 'namedPerson'
      : (thanking || interpersonalAbuse || directDisagreement.test(clean) || (taunt && !exact.length)) ? 'parentAuthor'
      : undefined;
    if (recipient && recipient !== 'namedPerson' && !exact.length) candidates = [];
    const rejectingRetention = rejectedRetention.test(clean) && (localAspect === 'retention' || marketContext || /\b(?:retain\w*|renew\w*|re sign\w*)\b/.test(clean));
    const endorsingDrop = localAspect === 'selection' && backedOmission.test(clean);
    const opposingDrop = localAspect === 'selection' && reversedOmission.test(clean);
    const pastDecision = localAspect === 'selection' && (/\b(?:deserved|rightly|should(?:nt)? have|didnt deserve|did not deserve|wrong call to)\b/.test(clean)
      || (/\b(?:was|were|got|had been) (?:dropped|benched|left out)\b/.test(clean) && !/\b(?:if|should|would)\b/.test(clean)));
    // Named financial and availability topics take precedence for context-dependent terms such as “expensive” and “opening”.
    const aspect: ReplyAspect = crowd ? 'supporters' : rejectingRetention ? 'retention'
      : (money || feeCriticism) && marketContext && (!localAspect || localAspect === 'auction') ? contextualAspect
      : localAspect ?? contextualAspect;
    const hypothetical = /\b(?:imagine|what if|if we|if he|if they|in a perfect world|had we|would have|if the deal)\b/.test(clean);
    const negated = /\b(?:no|not|dont|didnt|doesnt|never|wouldnt|isnt|wasnt|shouldnt|cant|cannot)\b/.test(clean);
    const reported = /\b(?:some(?:one| people) (?:said|say|think|said that)|people (?:are )?(?:saying|calling)|you (?:said|called|think)|fans (?:are )?(?:saying|calling)|(?:the|that) (?:post|comment) says)\b/.test(clean);
    const isCorrection = correction.test(clean) || /^(?:i(?:m| am) )?not saying\b|\b(?:not what i (?:said|meant)|i meant|you called .* last)\b/.test(clean);
    const isQuestion = /\?\s*$/.test(clause.unquoted) || /^(?:why|how|who|what(?! (?:a|an)\b)|where|when|did|does|is it|is he|was he|can anyone|anyone know|whats)\b/.test(clean);
    const fact = isQuestion ? questionFact(clean, aspect) : undefined;
    const suggest = !reported && (rejectingRetention || /\b(?:should\b|shouldnt|could we|could he|could they|id (?:take|try|play|keep|drop|bat|bowl|start|retain|sign|release)|wouldnt|dont (?:drop|bowl|release|let .* go)|do not|just bat|put .* at|need to|has to|please|try .* at|how about|give .* a chance)\b/.test(clean) || /^(?:drop|bench|bat|bowl|play|start|pick|put|move|keep|retain|release|sign)\b/.test(clean));
    const action = !reported && !interpersonalAbuse && !taunt ? opposingDrop ? 'keep' : endorsingDrop ? 'drop' : rejectingRetention ? 'release' : (suggest || isCorrection) ? actionRules.find(([key, rule]) => rule.test(clean)
      && (key !== 'drop' || !['fielding', 'battingOrder'].includes(aspect)) && (key !== 'batAt' || aspect === 'battingOrder')
      && (key !== 'pick' || !['batting', 'result', 'bowling'].includes(aspect))
      && (key !== 'keepContract' && key !== 'release' || ['auction', 'trade', 'retention'].includes(aspect)))?.[0] : undefined : undefined;
    const rejectedAction = /\b(?:didnt say|never said|not saying)\b/.test(clean);
    const position = longPosition.exec(clean)?.[1];
    const ruleIntent: ReplyIntent = interpersonalAbuse ? 'abuse' : taunt ? 'taunt' : isCorrection ? 'correction'
      : pastDecision && opposingDrop ? 'disagreement'
      : pastDecision && endorsingDrop ? 'agreement'
      : (opposingDrop || endorsingDrop) && !isQuestion ? 'suggestion'
      : suggest && (action || /\bshould\b/.test(clean)) && !/^(?:why|who|how)\b/.test(clean) ? 'suggestion'
      : isQuestion && !/^(?:who else was going to|what did you expect|how many more times|any chance we ever)\b/.test(clean) ? 'question'
      : directDisagreement.test(clean) || disagree.test(clean) || /\b(?:people (?:are )?(?:saying|blaming)|give .* credit|still takes some hitting|who else was going to)\b/.test(clean) ? 'disagreement'
      : agree.test(clean) ? 'agreement'
      : /\b(?:hope .* (?:recovers|back|well)|gutted for|feel for|all the best|get well|speedy recovery|tough for)\b/.test(clean) || (!clean && /💔|😢/.test(clause.text)) ? 'sympathy'
      : feeDefence ? 'agreement'
      : (crowd && crowdCritique.test(clean)) || feeCriticism
        || sarcastic || complaint.test(clean) || complimentDenied.test(clean) || /\b(?:were|we are|this team is) cooked\b/.test(clean) ? 'criticism'
      : thanking ? 'gratitude'
      : acclaim || selfPraise || preference.test(clean) || superlative.test(clean) || compliment.test(clean) || (!clean && /👏|🙌|🔥|❤️/.test(clause.text)) ? 'praise'
      : /[😂🤣💀]|\b(?:lol|lmao)\b/.test(clause.text.toLowerCase()) ? 'joke'
      : /[!?]|👏|🙌|🔥|❤️/.test(clause.text) || /\b(?:wow|oof|ooft|ffs|bloody hell)\b/.test(clean) ? 'reaction' : 'unclear';
    const fallback = (ruleIntent === 'unclear' || ruleIntent === 'reaction') && !clause.quoted
      && !reported && !hypothetical && !negated && !action ? classifyReplyText(clause.unquoted) : undefined;
    const learnedIntent = fallback && fallback.evidence >= 1 && fallback.margin >= 12
      && ['praise', 'criticism', 'gratitude', 'sympathy', 'agreement', 'disagreement', 'joke'].includes(fallback.intent)
      ? fallback.intent : undefined;
    const intent = learnedIntent ?? ruleIntent;
    const shortLearnedPraise = learnedIntent === 'praise' && clean.split(' ').length <= 3 && !people.length;
    if ((acclaim || shortLearnedPraise) && ['CaptainsCorner', 'PlayersView', 'Dugout', 'Farewell'].includes(parent.tag)) {
      const author = index.aliases.get(normalizeReplyText(parent.username))?.filter(entity => entity.kind !== 'team');
      if (author?.length) candidates = Array.from(new Map(author.map(entity => [entity.id, entity])).values());
    }
    const subject = candidates.length === 1 ? candidates[0] : undefined;
    const otherSubject = people.slice(1).flat().find(entity => entity.id !== subject?.id);
    points.push({
      intent, learnedIntent, aspect, subject, team, otherTeam, otherSubject, recipient,
      praiseKind: intent === 'praise' ? acclaim || shortLearnedPraise ? 'acclaim' : preference.test(clean) ? 'favourite' : superlative.test(clean) ? 'superlative' : undefined : undefined,
      candidates: candidates.length > 1 ? candidates : undefined,
      confidence: candidates.length > 1 ? 'ambiguous' : subject || team || recipient ? (exact.length === 1 || team || recipient ? 'clear' : 'inferred') : 'unknown',
      action: rejectedAction ? undefined : action, position: position ? Number(position) || numbers.indexOf(position) : undefined,
      factQuestion: fact, pricePremiumCr: feeCriticism && intent === 'criticism' && !reported ? readPricePremium(clause.unquoted) : undefined,
      decisionTiming: pastDecision ? 'past' : action ? 'proposed' : undefined,
      quoted: clause.quoted, reported, hypothetical, negated, text: clause.text,
    });
  }

  return { rootId: root.id, parentId: parent.id, branchIds: input.branch.map(post => post.id), parentTeamId: input.parentTeamId, points,
    tone: points.some(point => point.intent === 'abuse') ? 'abusive' : tone };
}
