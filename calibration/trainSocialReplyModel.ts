import { readFileSync, writeFileSync } from 'node:fs';
import { replyTextFeatures } from '../lib/logic/socialReplyFeatures';

const corpus = readFileSync('calibration/social-reply-intents.txt', 'utf8').trim().split(/\r?\n/);
const examples = corpus.flatMap(line => {
  const [label, ...comments] = line.split('|');
  return comments.map(comment => ({ label, features: replyTextFeatures(comment) }));
});
const vocabulary = new Map<string, number>();
for (const { features } of examples) {
  for (const feature of Array.from(features.keys())) vocabulary.set(feature, (vocabulary.get(feature) ?? 0) + 1);
}
const labels = Array.from(new Set(examples.map(example => example.label)));
const model: Record<string, [number, number][]> = {};
for (const [feature, count] of Array.from(vocabulary)) {
  const weights: [number, number][] = [];
  labels.forEach((label, index) => {
    const own = examples.filter(example => example.label === label);
    const hits = own.reduce((sum, example) => sum + (example.features.has(feature) ? 1 : 0), 0);
    if (!hits) return;
    const lift = (hits / own.length) / (count / examples.length);
    if (lift > 1.5) weights.push([index, Math.round(10 * Math.log(lift) * Math.sqrt(hits / (hits + 1)))]);
  });
  if (weights.length) model[feature] = weights;
}
writeFileSync('lib/logic/socialReplyModel.json', JSON.stringify({ labels, model }) + '\n');
console.log('Trained on ' + examples.length + ' comments across ' + labels.length + ' intents');
