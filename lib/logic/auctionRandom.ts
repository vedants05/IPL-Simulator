/** Stable independent draws. A preview, extra bidder or skipped lot cannot
 * advance the stream of another club, player or decision. */
export function auctionDraw(seed: string, ...keys: (string | number)[]): number {
  const input = [seed, ...keys].join("\u001f");
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h = Math.imul(h ^ input.charCodeAt(i), 16777619);
  }
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function auctionSeed(saveId: string, season: number) {
  return saveId + "/auction/" + season;
}
