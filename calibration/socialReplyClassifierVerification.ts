import { performance } from 'node:perf_hooks';
import { classifyReplyText } from '../lib/logic/socialReplyClassifier';

const groups = {
  praise: ['that spell was sensational', 'kinggg', 'unreal stuff from our opener', 'such a ridiculous catch', 'that is pure quality'],
  criticism: ['completely hopeless display', 'a shocking waste of money', 'truly dreadful batting', 'disgraceful to watch', 'properly embarrassing from us'],
  agreement: ['you are spot on mate', 'exactly what i was thinking', 'couldnt agree with you more', 'fair point about the keeper'],
  disagreement: ['i dont buy your argument', 'nah thats a reach', 'you have that backwards', 'not convinced by that at all'],
  correction: ['you quoted the wrong score', 'that was last season actually', 'you have the names mixed up'],
  suggestion: ['try the youngster next game', 'give the seamer the new ball', 'move our keeper up the batting order'],
  sympathy: ['gutted for the captain', 'hope he recovers soon', 'wishing her a speedy recovery'],
  gratitude: ['thanks for the honest update', 'cheers skipper', 'we really appreciate your support'],
  question: ['anyone know when he returns', 'who took three wickets', 'how much did they pay'],
  joke: ['my toaster would have taken three 😂', 'lmao the ball has left the planet'],
  taunt: ['enjoy your flight home lads', 'hold the loss mate'],
  reaction: ['good lord mate', 'no way that happened'],
};
const cases = Object.entries(groups).flatMap(([expected, comments]) => comments.map(comment => ({ expected, comment })));
let correct = 0;
let uncertain = 0;
for (const { expected, comment } of cases) {
  const actual = classifyReplyText(comment)?.intent;
  if (actual === expected) correct++;
  else if (!actual) uncertain++;
  else console.log(JSON.stringify({ comment, expected, actual }));
}
console.log({ total: cases.length, correct, uncertain, wrong: cases.length - correct - uncertain });
const freshCases = [
  ['praise', 'absolutely magnificent catching in the deep'],
  ['criticism', 'we looked toothless all night'],
  ['agreement', 'pretty much my thoughts too'],
  ['disagreement', 'youre being harsh on the openers'],
  ['correction', 'the figures are from a different game actually'],
  ['suggestion', 'bring an extra spinner into the side'],
  ['sympathy', 'wishing the skipper a smooth recovery'],
  ['gratitude', 'cheers for sharing the update with us'],
  ['question', 'how much did the winning team bid for him'],
  ['joke', 'get the drinks trolley into the auction lol'],
  ['taunt', 'enjoy watching the final from home rivals'],
  ['reaction', 'good grief what a night'],
];
console.log('Additional wording check', freshCases.filter(([expected, comment]) => classifyReplyText(comment)?.intent === expected).length, '/', freshCases.length);
const timings = Array.from({ length: 5000 }, (_, index) => {
  const started = performance.now();
  classifyReplyText(cases[index % cases.length].comment);
  return performance.now() - started;
}).sort((a, b) => a - b);
console.log({ p95Milliseconds: timings[Math.floor(timings.length * 0.95)] });
