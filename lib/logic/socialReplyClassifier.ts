import { replyTextFeatures } from './socialReplyFeatures';
import trained from './socialReplyModel.json';
import type { ReplyIntent } from './socialReplyInterpretation';

const weights: Record<string, number[][]> = trained.model;

export function classifyReplyText(text: string): { intent: ReplyIntent; margin: number; evidence: number } | undefined {
  const scores = trained.labels.map(() => 0);
  let evidence = 0;
  for (const [feature, strength] of Array.from(replyTextFeatures(text))) {
    const entries = weights[feature];
    if (!entries) continue;
    if (strength === 1) evidence++;
    for (const [label, weight] of entries) scores[label] += weight * strength;
  }
  const [first, second] = scores.map((score, index) => ({ score, index })).sort((a, b) => b.score - a.score);
  const margin = first.score - second.score;
  if (first.score < 15 || margin < 6) return undefined;
  return { intent: trained.labels[first.index] as ReplyIntent, margin: Math.round(margin), evidence };
}
