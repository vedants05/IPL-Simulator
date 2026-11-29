export const PORTRAIT_REFERENCE_AGE = 24;

export function portraitAgeOnDate(birth: string | null | undefined, date: string, fallback: number) {
  if (!birth || !/^\d{4}-\d{2}-\d{2}/.test(birth) || !/^\d{4}-\d{2}-\d{2}/.test(date)) return fallback;
  const year = Number(date.slice(0, 4)) - Number(birth.slice(0, 4));
  const months = Number(date.slice(5, 7)) - Number(birth.slice(5, 7));
  const days = Number(date.slice(8, 10)) - Number(birth.slice(8, 10));
  return year + (months - Number(days < 0)) / 12;
}

function unit(seed: number) {
  let value = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

function textureSeed(identity: string) {
  let hash = 2166136261;
  for (let i = 0; i < identity.length; i++) hash = Math.imul(hash ^ identity.charCodeAt(i), 16777619);
  return hash;
}

export function faceAgeProfile(input: number, identity: string) {
  const age = Number.isFinite(input) ? Math.max(16, Math.min(44, input)) : PORTRAIT_REFERENCE_AGE;
  const seed = textureSeed(identity);
  const sample = (channel: number) => unit(seed + Math.imul(channel, 0x9e3779b1));
  const timeline = (channel: number, earliest: number, span: number) => {
    const start = earliest + span * sample(channel);
    const progress = Math.max(0, Math.min(1, (age - start) / (12 + 14 * sample(channel + 1))));
    return progress * progress * (3 - 2 * progress);
  };
  const diffuse = sample(10);
  return {
    seed,
    young: Math.max(0, (24 - age) / 8),
    older: Math.max(0, (age - 24) / 20),
    eyeLines: .75 + sample(11) * .5,
    smileLines: .75 + sample(12) * .5,
    recession: timeline(1, 25, 21) * (.009 + .050 * sample(3)),
    frontRecession: sample(4),
    recessionBias: (sample(5) - .5) * 1.35,
    corner: .12 + .065 * sample(6),
    span: .035 + .045 * sample(7),
    scalpGrey: timeline(8, 24, 25) * (.26 + .55 * sample(13)),
    beardGrey: timeline(14, 25, 24) * (.20 + .58 * sample(16)),
    templeGrey: .14 + .72 * (1 - diffuse),
    diffuseGrey: .025 + .31 * diffuse,
    streak: .30 + .40 * sample(17),
    streakGrey: sample(18) ** 3 * .65,
  };
}

export type FaceAgeProfile = ReturnType<typeof faceAgeProfile>;

export function silverHair(data: Uint8ClampedArray, size: number, profile: FaceAgeProfile, beard: boolean, texture: "straight" | "curl" | "short") {
  const amount = beard ? profile.beardGrey : profile.scalpGrey;
  if (!amount) return;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const index = (y * size + x) * 4;
    if (data[index + 3] < 32) continue;
    const across = x / size, down = y / size;
    const temple = Math.min(1, Math.max(0, (Math.abs(across - .5) - .10) / .14));
    const streak = Math.exp(-(((across - profile.streak) / .063) ** 2));
    const density = beard ? .44 + .45 * Math.max(0, 1 - Math.abs(across - .5) * 5)
      : profile.diffuseGrey + profile.templeGrey * temple * Math.min(1, down / .25) + profile.streakGrey * streak;
    const group = unit(profile.seed + Math.floor(x / 14) * 257 + Math.floor(y / 11) * 4039);
    const slant = beard ? (x < size / 2 ? -.16 : .16) : texture === "straight" ? .85 : .18;
    const curl = texture === "curl" && !beard ? 1.6 * Math.sin(y * .64 + x * .3) : .35 * Math.sin(y * .27);
    const strand = Math.floor(x + y * slant + curl);
    const segment = Math.floor((y + unit(strand) * 9) / (beard || texture !== "straight" ? 4 : 9));
    const strandSeed = profile.seed + strand * 8191 + segment * 15733;
    if (unit(strandSeed) >= amount * density * (.65 + .65 * group)) continue;
    const grey = (87 + 67 * unit(strandSeed + 1)) * (.68 + .32 * Math.min(1, data[index] / 60));
    const blend = .44 + .29 * unit(strandSeed + 2);
    for (let c = 0; c < 3; c++) data[index + c] += (grey + (2 - c) * 2 - data[index + c]) * blend;
  }
}
