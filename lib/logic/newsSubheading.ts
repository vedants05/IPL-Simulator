interface PreviewCopy {
  title: string;
  subheading: string;
  content: string;
  tag?: string;
}

export function isSignificantIplCareer(stats?: { matches?: number; runs?: number; wickets?: number }): boolean {
  return (stats?.matches ?? 0) >= 75 || (stats?.runs ?? 0) >= 1000 || (stats?.wickets ?? 0) >= 50;
}

const specificDetail = /\b(?:\d+(?:[.,/]\d+)*|₹\s*\d+)\b|\b(?:against|ahead of|after|before|alongside)\s+[A-Z]/;

/** Give legacy stories a short, self-contained preview drawn from their reporting. */
export function improveNewsSubheading(article: PreviewCopy): string {
  const plain = (value: string) => value.trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const existing = plain(article.subheading);
  if (existing.split(" ").length > 7 && existing !== plain(article.tag ?? "") && !plain(article.title).includes(existing)
    && (specificDetail.test(article.subheading) || !/^(an? (in depth|analytical)|analy[sz]ing|reviewing|the key stats)/i.test(article.subheading))) {
    return article.subheading;
  }
  const sentences = article.content.split(/(?<=[.!?])\s+|\n+/);
  const title = plain(article.title);
  const candidates = sentences.map(sentence => sentence.trim()).filter(sentence => {
    const words = sentence.split(/\s+/).length;
    return words >= 6 && words <= 42 && !title.includes(plain(sentence))
      && !/^(it|he|she|they|this|that|these|however|moreover|in reply)\b/i.test(sentence);
  });
  return candidates.find(sentence => specificDetail.test(sentence))
    ?? candidates[0] ?? (existing === plain(article.tag ?? "") || title.includes(existing) ? "" : article.subheading);
}

export function retirementNewsSubheading(options: {
  name: string; matches: number; runs: number; wickets: number; bowler: boolean; seasons: number;
}): string {
  const { name, matches, runs, wickets, bowler, seasons } = options;
  const career = matches > 0 ? `${matches} IPL ${matches === 1 ? "appearance" : "appearances"}` : "";
  const contribution = bowler && wickets > 0 ? `${wickets.toLocaleString("en-GB")} wickets`
    : runs > 0 ? `${runs.toLocaleString("en-GB")} runs` : wickets > 0 ? `${wickets.toLocaleString("en-GB")} wickets` : "";
  if (career && contribution) return `${name} closes an IPL career that brought ${contribution} across ${career}.`;
  if (career) return `${name} steps away after ${career}${seasons > 1 ? ` across ${seasons} seasons` : ""}.`;
  return `${name} was part of the IPL player pool but leaves the league without making an appearance.`;
}
