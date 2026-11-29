export function replyTextFeatures(text: string): Map<string, number> {
  const words = (text.slice(0, 600).normalize('NFKD').toLowerCase().replace(/[’']/g, '').match(new RegExp('[\\p{L}\\p{N}]+|\\p{Extended_Pictographic}', 'gu')) ?? [])
    .slice(0, 80).map(word => word.replace(/(.)\1{2,}/g, '$1$1'));
  const features = new Map<string, number>();
  words.forEach((word, index) => {
    features.set('word:' + word, 1);
    if (index) features.set('pair:' + words[index - 1] + ' ' + word, 0.7);
    if (word.length < 3) return;
    const padded = '^' + word + '$';
    for (let i = 0; i <= padded.length - 3; i++) features.set('tri:' + padded.slice(i, i + 3), 0.3);
  });
  return features;
}
