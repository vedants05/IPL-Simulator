import { strict as assert } from 'node:assert';
import { performance } from 'node:perf_hooks';
import type { MatchSimulationRecord } from '../lib/logic/matchSimulation';
import { conversationFact } from '../lib/logic/socialConversationEvidence';
import { planManagerResponses } from '../lib/logic/socialManagerReplies';
import type { PublishedSocialPost } from '../lib/logic/socialPublication';
import { buildReplyEntityIndex, interpretSocialReply, socialReplyBranch, type ReplyEntity, type ReplyPoint } from '../lib/logic/socialReplyInterpretation';
import { selectSocialFeed } from '../lib/logic/socialVoices';

const today = '2032-03-27';
const root: PublishedSocialPost = { id: 'match:2032:m4:batting', tag: 'BattingStats', platform: 'reddit', username: 'The Crease Report',
  comment: 'Finn Allen: 103* off 48 at a strike rate of 214.6.', publishedAt: '2032-03-24', teamIds: ['PBKS', 'KKR'], match: { winner: 'KKR' } };
const parent: PublishedSocialPost = { id: 'fan', parentId: root.id, rootId: root.id, tag: 'Supporters', platform: 'reddit', username: 'u/ChandigarhMidwicket',
  authorTeamId: 'PBKS', comment: 'Finn Allen was good, but we made it easy for him when the field went back.', publishedAt: '2032-03-24' };
const people = ['Finn Allen', 'Ishan Kishan', 'Arshdeep Singh', 'Shubman Gill', 'Prabhsimran Singh', 'Rohit Sharma', 'Kartik Sharma',
  'Rinku Singh', 'Kagiso Rabada', 'Jasprit Bumrah', 'Vaibhav Suryavanshi', 'Harshit Rana', 'Travis Head', 'Sanju Samson', 'Tilak Varma',
  'Rashid Khan', 'Aiden Markram', 'Abhishek Sharma', 'Glenn Phillips', 'Yashasvi Jaiswal'];
const entities: ReplyEntity[] = people.map((name, i) => ({ id: `p${i}`, name, kind: 'player' }));
entities.push({ id: 'KKR', name: 'Kolkata Knight Riders', aliases: ['KKR', 'Kolkata'], kind: 'team' },
  { id: 'PBKS', name: 'Punjab Kings', aliases: ['PBKS', 'Punjab'], kind: 'team' },
  { id: 'coach', name: 'Ricky Ponting', kind: 'staff' });
const index = buildReplyEntityIndex(entities);

function interpret(text: string, post = root, target = post, branch = socialReplyBranch(post, target, [parent, target])) {
  return interpretSocialReply({ text, root: post, parent: target, branch, index, managerTeamId: 'KKR', parentTeamId: target.authorTeamId });
}

const captainPost = { ...root, tag: 'CaptainsCorner', username: 'Rinku Singh', comment: 'Appreciate everyone who came out tonight.' };
for (const comment of ['king!!', 'absolute legend 🙌', 'my skipper']) {
  const point = interpret(comment, captainPost).points[0];
  assert.equal(point.intent, 'praise');
  assert.equal(point.praiseKind, 'acclaim');
  assert.equal(point.subject?.name, 'Rinku Singh');
}

type Expected = Partial<Omit<ReplyPoint, 'subject' | 'team' | 'otherTeam' | 'candidates' | 'otherSubject'>> & { subject?: string | null; team?: string; otherTeam?: string; otherSubject?: string };
for (const [post, subject] of [[captainPost, 'Rinku Singh'], [root, 'Finn Allen']] as const) {
  const point = interpret('kinggg!!', post).points[0];
  assert.equal(point.learnedIntent, 'praise');
  assert.equal(point.subject?.name, subject);
}
assert.equal(interpret('not pure class', captainPost).points[0].learnedIntent, undefined);
assert.equal(interpret('How many runs did he score?', root).points[0].factQuestion, 'runs');
function check(point: ReplyPoint, expected: Expected) {
  const actual = { ...point, subject: point.subject?.name ?? null, team: point.team?.id, otherTeam: point.otherTeam?.id, otherSubject: point.otherSubject?.name };
  for (const [key, value] of Object.entries(expected)) assert.equal(actual[key as keyof typeof actual], value, `${point.text} — ${key}`);
}

const cases: { text: string; expected: Expected[]; tag?: string; target?: PublishedSocialPost }[] = [
  { text: 'Still takes some hitting though', target: parent, expected: [{ intent: 'disagreement', subject: 'Finn Allen' }] },
  { text: 'Why did we take the slip out?', target: parent, expected: [{ intent: 'question', aspect: 'fielding', team: 'KKR' }] },
  { text: 'He wasn’t even our biggest problem', target: parent, expected: [{ intent: 'correction', subject: 'Finn Allen', team: 'KKR' }] },
  { text: '103 off 48 and people are blaming the field 😂', target: parent, expected: [{ intent: 'disagreement', subject: 'Finn Allen' }] },
  { text: 'I didn’t say drop him', target: parent, expected: [{ intent: 'correction', subject: 'Finn Allen', action: undefined }] },
  { text: 'Don’t drop Kishan, just bat him at three', expected: [{ intent: 'suggestion', action: 'keep', subject: 'Ishan Kishan' }, { action: 'batAt', subject: 'Ishan Kishan', position: 3 }] },
  { text: 'He dropped him', target: parent, expected: [{ aspect: 'fielding', action: undefined }] },
  { text: 'Drop him down the order', target: parent, expected: [{ aspect: 'battingOrder', action: 'batAt', subject: 'Finn Allen' }] },
  { text: 'He was expensive', tag: 'BowlingStats', expected: [{ aspect: 'bowling' }] },
  { text: 'He was expensive', tag: 'Retentions', expected: [{ aspect: 'retention' }] },
  { text: 'Great innings, awful captaincy', expected: [{ intent: 'praise', aspect: 'batting' }, { intent: 'criticism', aspect: 'captaincy' }] },
  { text: '“We should drop him” is a ridiculous take', target: parent, expected: [{ intent: 'criticism', quoted: true, action: undefined }] },
  { text: 'What a bloody innings', expected: [{ intent: 'praise' }] },
  { text: 'Brilliant, another run-out', expected: [{ intent: 'criticism' }, { intent: 'criticism', aspect: 'fielding' }] },
  { text: 'Who else was going to bowl it?', target: parent, expected: [{ factQuestion: undefined }] },
  { text: 'What if we had Arshdeep?', target: parent, expected: [{ hypothetical: true, subject: 'Arshdeep Singh', team: 'KKR' }] },
  { text: 'I’d take Arshdeep over Rabada', target: parent, expected: [{ subject: 'Arshdeep Singh', otherSubject: 'Kagiso Rabada' }] },
  { text: 'Could we try Kishan at No. 3?', expected: [{ intent: 'suggestion', subject: 'Ishan Kishan', action: 'batAt', position: 3 }] },
  { text: 'What did he score?', target: parent, expected: [{ factQuestion: 'runs', subject: 'Finn Allen' }] },
  { text: 'Who bowled the 19th for Punjab?', expected: [{ factQuestion: 'bowlingOver', team: 'PBKS' }] },
  { text: 'Does anyone know how many overs the chase was after rain?', tag: 'RainWatch', expected: [{ factQuestion: 'overs', aspect: 'rain' }] },
  { text: 'Is it actually a done deal?', tag: 'TradeWatch', expected: [{ factQuestion: 'tradeStatus', aspect: 'trade' }] },
  { text: 'How much did they pay?', tag: 'Auction', expected: [{ factQuestion: 'fee', aspect: 'auction' }] },
  { text: 'When will he be back?', tag: 'MedicalUpdate', expected: [{ factQuestion: 'return', aspect: 'availability' }] },
  { text: 'He should still bowl the last over', target: parent, expected: [{ action: 'bowl', aspect: 'bowlingAssignment' }] },
  { text: 'He shouldn’t bowl the last over', target: parent, expected: [{ action: 'avoidBowling', aspect: 'bowlingAssignment' }] },
  { text: 'Alen deserved the match award', target: parent, expected: [{ subject: 'Finn Allen', intent: 'praise', aspect: 'record' }] },
  { text: 'Sharma should open', expected: [{ confidence: 'ambiguous', subject: null, action: 'batAt' }] },
  { text: 'K. Sharma should open', expected: [{ subject: 'Kartik Sharma', action: 'batAt' }] },
  { text: 'No doubt that’s a great spell', expected: [{ intent: 'praise', aspect: 'bowling' }] },
  { text: 'Why did we sack Ricky Ponting?', tag: 'CoachingRoom', expected: [{ intent: 'question', aspect: 'coaching', subject: 'Ricky Ponting', team: 'KKR' }] },
  { text: 'I’d retain Rinku at that salary', tag: 'Retentions', expected: [{ subject: 'Rinku Singh', intent: 'suggestion', action: 'keepContract' }] },
  { text: 'Some people said drop Kishan. I’d keep him in the side', expected: [{ reported: true, action: undefined }, { action: 'keep', subject: 'Ishan Kishan' }] },
  { text: 'Hitman should open', expected: [{ intent: 'suggestion', action: 'batAt', subject: 'Rohit Sharma' }] },
  { text: 'Keep Kishan in the XI and bat him at number four', expected: [{ action: 'keep', subject: 'Ishan Kishan' }, { action: 'batAt', position: 4, subject: 'Ishan Kishan' }] },
  { text: 'We should trade for Arshdeep', target: parent, expected: [{ team: 'KKR', subject: 'Arshdeep Singh', action: 'sign', aspect: 'trade' }] },
  { text: 'We should trade for Arshdeep from Punjab', target: parent, expected: [{ team: 'KKR', otherTeam: 'PBKS', subject: 'Arshdeep Singh', action: 'sign' }] },
  { text: 'If the deal happened would Punjab pay more?', tag: 'TradeWatch', expected: [{ hypothetical: true, team: 'PBKS', intent: 'question' }] },
  { text: 'Why is he batting so low?', target: parent, expected: [{ intent: 'question', subject: 'Finn Allen' }] },
  { text: 'How many wickets did Rabada get last season?', tag: 'BowlingStats', expected: [{ subject: 'Kagiso Rabada', factQuestion: 'wickets' }] },
  { text: '🔥🔥', expected: [{ intent: 'praise', aspect: 'batting', subject: 'Finn Allen' }] },
  { text: 'We’re cooked', expected: [{ intent: 'criticism', team: 'KKR' }] },
  { text: 'Best in the world for a reason', expected: [{ intent: 'praise', subject: 'Finn Allen', aspect: 'batting' }] },
  { text: 'im so good', target: parent, expected: [{ intent: 'praise', recipient: 'manager', subject: null }] },
  { text: 'shut up you dumbass', target: parent, expected: [{ intent: 'abuse', recipient: 'parentAuthor', subject: null }] },
  { text: 'youre wrong gng', target: parent, expected: [{ intent: 'disagreement', recipient: 'parentAuthor', subject: null }] },
  { text: 'my favorite', expected: [{ intent: 'praise', subject: 'Finn Allen' }] },
  { text: 'i hope that hurts Rabada', tag: 'Matchday', expected: [{ intent: 'taunt', recipient: 'namedPerson', subject: 'Kagiso Rabada' }] },
  { text: 'i appreciate you', target: parent, expected: [{ intent: 'gratitude', recipient: 'parentAuthor', subject: null }] },
  { text: 'he deserved to get dropped', expected: [{ intent: 'agreement', aspect: 'selection', action: 'drop', decisionTiming: 'past', subject: 'Finn Allen' }] },
  { text: 'he cost 10Cr too much', tag: 'Auction', expected: [{ intent: 'criticism', aspect: 'auction', pricePremiumCr: 10, subject: 'Finn Allen' }] },
  { text: 'he cost 10Cr too much', expected: [{ intent: 'criticism', aspect: 'auction', pricePremiumCr: 10, subject: 'Finn Allen' }] },
  { text: 'i am never retaining him', expected: [{ intent: 'suggestion', aspect: 'retention', action: 'release', decisionTiming: 'proposed', subject: 'Finn Allen' }] },
  { text: 'the fans arent supporting us enough', target: parent, expected: [{ intent: 'criticism', aspect: 'supporters', recipient: 'supporters', team: 'KKR', subject: null }] },
  { text: 'i love the fans so much', expected: [{ intent: 'praise', aspect: 'supporters', recipient: 'supporters', subject: null }] },
  { text: 'One of the best to ever do it', tag: 'BowlingStats', expected: [{ intent: 'praise', aspect: 'bowling', subject: 'Finn Allen' }] },
  { text: 'Definitely not the best in the world', expected: [{ intent: 'criticism', subject: 'Finn Allen' }] },
  { text: 'Rabada is my fave', expected: [{ intent: 'praise', subject: 'Kagiso Rabada' }] },
  { text: 'I think Rabada is so good', expected: [{ intent: 'praise', subject: 'Kagiso Rabada', recipient: undefined }] },
  { text: 'I’m built different', target: parent, expected: [{ intent: 'praise', recipient: 'manager', subject: null }] },
  { text: 'Mate you are completely wrong', target: parent, expected: [{ intent: 'disagreement', recipient: 'parentAuthor' }] },
  { text: 'you’ve got that wrong mate', target: parent, expected: [{ intent: 'disagreement', recipient: 'parentAuthor' }] },
  { text: 'You’re a complete dumbass', target: parent, expected: [{ intent: 'abuse', recipient: 'parentAuthor' }] },
  { text: '“shut up you dumbass” is a ridiculous thing to say', target: parent, expected: [{ intent: 'criticism', quoted: true }] },
  { text: 'What a fucking innings', expected: [{ intent: 'praise', subject: 'Finn Allen' }] },
  { text: 'Hope that loss stings, Gill', tag: 'Matchday', expected: [{ intent: 'taunt', recipient: 'namedPerson', subject: 'Shubman Gill' }] },
  { text: 'Gill, enjoy that defeat', tag: 'Matchday', expected: [{ intent: 'taunt', recipient: 'namedPerson', subject: 'Shubman Gill' }] },
  { text: 'Hope that hurts, Gill', tag: 'MedicalUpdate', expected: [{ intent: 'abuse', recipient: 'namedPerson', subject: 'Shubman Gill' }] },
  { text: 'I hope you get injured', target: parent, expected: [{ intent: 'abuse', recipient: 'parentAuthor' }] },
  { text: 'Thanks for clearing that up', target: parent, expected: [{ intent: 'gratitude', recipient: 'parentAuthor' }] },
  { text: 'Appreciate that explanation, Rabada', target: parent, expected: [{ intent: 'gratitude', recipient: 'namedPerson', subject: 'Kagiso Rabada' }] },
  { text: 'He didn’t deserve to be dropped', expected: [{ intent: 'disagreement', aspect: 'selection', action: 'keep', decisionTiming: 'past' }] },
  { text: 'He deserves to be dropped', expected: [{ intent: 'suggestion', aspect: 'selection', action: 'drop', decisionTiming: 'proposed' }] },
  { text: 'I won’t retain Kishan', expected: [{ intent: 'suggestion', aspect: 'retention', action: 'release', subject: 'Ishan Kishan' }] },
  { text: 'I don’t think we should renew his deal', tag: 'Retentions', expected: [{ intent: 'suggestion', aspect: 'retention', action: 'release', team: 'KKR' }] },
  { text: 'Don’t release Kishan', expected: [{ intent: 'suggestion', aspect: 'retention', action: 'keepContract', subject: 'Ishan Kishan' }] },
  { text: 'We overpaid by 50 lakhs for Kishan', tag: 'Auction', expected: [{ intent: 'criticism', aspect: 'auction', pricePremiumCr: 0.5, subject: 'Ishan Kishan' }] },
  { text: '₹10 Cr is too much for Rabada', tag: 'Auction', expected: [{ intent: 'criticism', aspect: 'auction', pricePremiumCr: undefined, subject: 'Kagiso Rabada' }] },
  { text: '₹10 Cr isn’t too much for Rabada', tag: 'Auction', expected: [{ intent: 'agreement', aspect: 'auction', pricePremiumCr: undefined, subject: 'Kagiso Rabada' }] },
  { text: 'Allen was 2.5 Cr too expensive', tag: 'Retentions', expected: [{ intent: 'criticism', aspect: 'retention', pricePremiumCr: 2.5, subject: 'Finn Allen' }] },
  { text: 'We need the supporters to be louder', target: parent, expected: [{ intent: 'criticism', aspect: 'supporters', team: 'KKR' }] },
  { text: 'Shout out to the Punjab supporters', expected: [{ intent: 'gratitude', aspect: 'supporters', team: 'PBKS', recipient: 'supporters' }] },
];
for (const {text, expected, tag, target} of cases) {
  const result = interpret(text, tag ? { ...root, tag } : root, target);
  assert.equal(result.points.length, expected.length, text);
  result.points.forEach((point, i) => check(point, expected[i]));
}

const follow = { ...parent, id: 'follow', parentId: parent.id, comment: 'I meant Ishan Kishan.', username: 'KKR Manager' };
const neighbour = { ...parent, id: 'sibling', comment: 'Rohit Sharma should open' };
const branch = socialReplyBranch(root, follow, [parent, follow, neighbour]);
assert.deepEqual(branch.map(post => post.id), ['follow', 'fan']);
check(interpret('He should bat at three', root, follow, branch).points[0], { subject: 'Ishan Kishan', action: 'batAt', position: 3 });
assert.equal(interpret('You’re a fucking idiot', root, parent).tone, 'abusive');
assert.equal(interpret('What a fucking innings', root, parent).tone, 'emphatic');
assert.equal(interpret('“shut up you dumbass” is a ridiculous thing to say', root, parent).tone, 'frustrated');

const evidence = { teamName: (id: string) => id };
const question = interpret('How many balls did he face?', root, parent).points[0];
assert.match(conversationFact(question, root, evidence) ?? '', /Finn Allen made 103\* from 48/);
assert.equal(conversationFact(interpret('How many balls did Rohit Sharma face?').points[0], root, evidence), undefined);
assert.equal(conversationFact(interpret('How many runs did Allen score last season?').points[0], root, evidence), undefined);
const rain = { ...root, tag: 'RainWatch' };
const rainQuestion = interpret('What was the revised target?', rain).points[0];
const simulation = { conditions: { weather: { dlsApplied: true, revisedTarget: 164, secondInningsOvers: 17 } }, innings: [] } as unknown as MatchSimulationRecord;
assert.equal(conversationFact(rainQuestion, rain, { ...evidence, match: simulation }), 'The revised target was 164 from 17 overs.');

for (const platform of ['x', 'reddit', 'instagram'] as const) {
  const post = { ...root, platform };
  const comment: PublishedSocialPost = { ...parent, authorKind: 'manager', username: 'KKR Manager', publishedAt: today, platform, parentId: parent.id, rootId: root.id, comment: 'How many balls did he face?' };
  const input = { manager: { ...comment, id: `manager:${platform}` }, parent, root: post, branch: [parent], interpretation: interpret(comment.comment, post, parent), evidence, managerTeamId: 'KKR', visibleReplies: [parent] };
  const responses = planManagerResponses(input);
  assert.equal(responses.length, 1);
  assert.deepEqual(responses, planManagerResponses(input));
  assert.equal(responses[0].parentId, input.manager.id);
  assert.equal(responses[0].publishedAt, today);
  assert.equal(responses[0].platform, platform);
  assert.match(responses[0].comment, /103\* from 48/);
  assert.ok(responses[0].authorTeamId === 'PBKS' || responses[0].authorKind === 'stats');
}

const replySamples: { text: string; tag?: string; relevant: RegExp; team?: string; parentResponds?: boolean }[] = [
  { text: 'Best in the world for a reason', relevant: /hard to argue|put them right up there|different level|highlight reel|making the case|tune in/i },
  { text: 'im so good', relevant: /the manager|confidence|victory lap/i },
  { text: 'shut up you dumbass', relevant: /bit much|personal stuff|about the cricket|down a notch|disagree .* going after|unnecessary/i, parentResponds: false },
  { text: 'youre wrong gng', relevant: /which (?:part|bit)|what did you see differently/i, parentResponds: true },
  { text: 'my favorite', relevant: /Finn Allen|soft spot|favourites too/i },
  { text: 'i hope that hurts Rabada', tag: 'Matchday', relevant: /rematch|next time|next game|when we meet again|next match/i },
  { text: 'i appreciate you', relevant: /appreciate|happy to talk cricket/i, parentResponds: true },
  { text: 'he deserved to get dropped', relevant: /leaving them out|replacement|selection call/i },
  { text: 'he cost 10Cr too much', tag: 'Auction', relevant: /₹10 Cr (?:lower|less)/i },
  { text: 'i am never retaining him', tag: 'Retentions', relevant: /releas\w+ Finn Allen|replacement/i },
  { text: 'the fans arent supporting us enough', relevant: /allowed to be frustrated|wanting the stands louder|still backing the side/i, team: 'KKR' },
  { text: 'i love the fans so much', relevant: /behind the side|sticking around|same again next game/i },
];
for (const platform of ['x', 'reddit', 'instagram'] as const) {
  for (const sample of replySamples) {
    const post = { ...root, platform, tag: sample.tag ?? root.tag };
    const fan = { ...parent, platform, comment: sample.tag ? 'The latest club update has everyone talking about Finn Allen.' : 'What an innings from Finn Allen.' };
    const interpretation = interpret(sample.text, post, fan);
    const manager: PublishedSocialPost = { ...fan, id: 'manager', authorKind: 'manager', authorTeamId: 'KKR', username: 'KKR Manager', publishedAt: today, comment: sample.text, parentId: fan.id };
    const sampleReplies = Array.from({ length: 32 }, (_, i) => planManagerResponses({ manager: { ...manager, id: `sample-${i}` }, parent: fan, root: post,
      branch: [fan], interpretation, evidence, managerTeamId: 'KKR', visibleReplies: [fan] })).flat();
    assert.ok(sampleReplies.length, `No reply ever generated for ${sample.text} on ${platform}`);
    for (const reply of sampleReplies) {
      assert.match(reply.comment, sample.relevant, `${sample.text} on ${platform}`);
      if (sample.team) assert.equal(reply.authorTeamId, sample.team);
      if (sample.parentResponds !== undefined) assert.equal(reply.username === fan.username, sample.parentResponds);
    }
  }
}
console.log('Verified discussion replies for the twelve supplied examples across all three platform voices.');

const busy = { ...parent, id: 'manager', authorKind: 'manager' as const, username: 'KKR Manager', publishedAt: today, comment: 'Don’t drop Kishan, just bat him at three' };
const busyInterpretation = interpret(busy.comment, root, parent);
let noResponse = 0;
let delayed = 0;
let multiple = 0;
const varied = new Set<string>();
for (let n = 0; n < 1000; n++) {
  const manager = { ...busy, id: `load-test-${n}` };
  const responses = planManagerResponses({ manager, parent, root, branch: [parent], interpretation: busyInterpretation, evidence, managerTeamId: 'KKR', visibleReplies: [parent] });
  if (!responses.length) noResponse++;
  if (responses.length === 2) multiple++;
  responses.forEach((response, index) => {
    assert.equal(response.rootId, root.id);
    assert.equal(response.parentId, manager.id);
    if (index === 0) assert.equal(response.authorTeamId, 'PBKS');
    assert.match(response.comment, /Kishan/);
    assert.ok(response.publishedAt === today || ['2032-03-28', '2032-03-29'].includes(response.publishedAt));
    if (response.publishedAt > today) delayed++;
    varied.add(response.comment);
  });
}
assert.ok(noResponse > 0 && delayed > 0 && multiple > 0 && varied.size > 2);
console.log(`1,000 simulated Reddit conversations included ${noResponse} unanswered comments, ${multiple} two-reply branches and ${delayed} delayed replies.`);

const forms: { text: (name: string) => string; expected: Expected }[] = [
  { text: name => `Don't drop ${name}`, expected: { intent: 'suggestion', action: 'keep' } },
  { text: name => `I wouldn't drop ${name} yet`, expected: { intent: 'suggestion', action: 'keep' } },
  { text: name => `Drop ${name}`, expected: { intent: 'suggestion', action: 'drop' } },
  { text: name => `Bench ${name}`, expected: { intent: 'suggestion', action: 'drop' } },
  { text: name => `Bat ${name} at number four`, expected: { intent: 'suggestion', action: 'batAt', position: 4 } },
  { text: name => `Move ${name} to No. 5`, expected: { intent: 'suggestion', action: 'batAt', position: 5 } },
  { text: name => `I'd bowl ${name} in the 19th`, expected: { intent: 'suggestion', action: 'bowl' } },
  { text: name => `How many wickets did ${name} get?`, expected: { intent: 'question', factQuestion: 'wickets' } },
  { text: name => `How many runs did ${name} score?`, expected: { intent: 'question', factQuestion: 'runs' } },
  { text: name => `What a knock from ${name}`, expected: { intent: 'praise', aspect: 'batting' } },
  { text: name => `Awful spell from ${name}`, expected: { intent: 'criticism', aspect: 'bowling' } },
  { text: name => `I never said drop ${name}`, expected: { intent: 'correction', action: undefined } },
  { text: name => `I'd keep ${name} in the XI`, expected: { intent: 'suggestion', action: 'keep' } },
  { text: name => `Why did ${name} bowl the final over?`, expected: { intent: 'question', aspect: 'bowlingAssignment' } },
  { text: name => `Sorry, I meant ${name}`, expected: { intent: 'correction' } },
  { text: name => `Did ${name} open?`, expected: { intent: 'question', factQuestion: 'battingPosition' } },
  { text: name => `Did ${name} play?`, expected: { intent: 'question', factQuestion: 'appearance' } },
  { text: name => `Bowl ${name} in the last over`, expected: { intent: 'suggestion', action: 'bowl' } },
  { text: name => `What was ${name}'s economy?`, expected: { intent: 'question', factQuestion: 'economy' } },
  { text: name => `Imagine if we had ${name}`, expected: { hypothetical: true, team: 'KKR' } },
];
const start = performance.now();
for (const name of people) for (const form of forms) {
  const result = interpret(form.text(name));
  check(result.points.find(point => point.subject?.name === name) ?? result.points[0], { ...form.expected, subject: name });
}
console.log(`${cases.length} contextual cases and ${people.length * forms.length} wording/entity checks passed in ${Math.round(performance.now() - start)} ms for the wording matrix. Verified platform reply parents and evidence.`);

const largeSave: PublishedSocialPost[] = Array.from({ length: 20_000 }, (_, n) => {
  const season = 2027 + Math.floor(n / 2000);
  const day = String(1 + n % 28).padStart(2, '0');
  return { ...root, id: `match:${season}:stress:${n}`, publishedAt: `${season}-03-${day}`, platform: (['x', 'reddit', 'instagram'] as const)[n % 3],
    teamIds: n % 4 ? ['PBKS', 'KKR'] : ['MI', 'DC'] };
});
const historyStart = performance.now();
for (const platform of ['x', 'reddit', 'instagram'] as const) {
  const posts = selectSocialFeed(largeSave, platform, '2036-03-21', 'KKR');
  assert.ok(posts.length > 0 && posts.length <= 20);
  assert.ok(posts.every(post => post.platform === platform && post.publishedAt <= '2036-03-21'));
}
console.log(`Selected all three feeds from ${largeSave.length.toLocaleString()} historical posts in ${Math.round(performance.now() - historyStart)} ms.`);
