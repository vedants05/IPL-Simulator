export type SkinTone = { depth: number; undertone: number };
export type SkinToneRange = readonly [lightest: number, deepest: number];

type Rgb = readonly [number, number, number];

// From light peach-beige to deep brown, with separate, restrained undertones.
// Interpolation keeps the transition smooth without pushing it through yellow.
const SKIN_GRADIENT: readonly Rgb[] = [
  [241, 214, 201], [222, 184, 164], [200, 153, 131], [175, 124, 102],
  [145, 98, 79], [111, 74, 59], [74, 50, 42],
];

export const FULL_SKIN_TONE_RANGE: SkinToneRange = [0, 100];

export function skinToneRgb({ depth, undertone }: SkinTone): Rgb {
  const position = depth / 100 * (SKIN_GRADIENT.length - 1);
  const segment = Math.min(Math.floor(position), SKIN_GRADIENT.length - 2);
  const from = SKIN_GRADIENT[segment];
  const to = SKIN_GRADIENT[segment + 1];
  const fraction = position - segment;
  const warmth = undertone / 100 * (.55 + .45 * (1 - Math.abs(depth - 50) / 50));
  return [
    from[0] + (to[0] - from[0]) * fraction + 2 * warmth,
    from[1] + (to[1] - from[1]) * fraction + 2 * warmth,
    from[2] + (to[2] - from[2]) * fraction - 6 * warmth,
  ];
}

export function skinToneForSwatch(hex: string): SkinTone {
  const swatch = hex.slice(1).match(/../g)!.map(channel => parseInt(channel, 16));
  const lightness = ([r, g, b]: readonly number[]) => .2126 * r + .7152 * g + .0722 * b;
  const light = lightness(swatch);
  const depthIndex = SKIN_GRADIENT.findIndex(rgb => lightness(rgb) <= light);
  const segment = Math.max(1, depthIndex === -1 ? SKIN_GRADIENT.length - 1 : depthIndex);
  const from = lightness(SKIN_GRADIENT[segment - 1]);
  const to = lightness(SKIN_GRADIENT[segment]);
  const fraction = Math.max(0, Math.min(1, (from - light) / (from - to)));
  const depth = Math.round(100 * (segment - 1 + fraction) / (SKIN_GRADIENT.length - 1));
  const [, green, blue] = skinToneRgb({ depth, undertone: 0 });
  const undertone = Math.round(Math.max(-65, Math.min(65, 9 * (swatch[1] - swatch[2] - (green - blue)))));
  return { depth, undertone };
}

export function skinToneSwatch(tone: SkinTone) {
  return `rgb(${skinToneRgb(tone).map(Math.round).join(" ")})`;
}
