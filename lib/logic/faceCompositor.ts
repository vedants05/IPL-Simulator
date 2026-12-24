import { CRICKET_CUT_START, JOORA, FaceRecipe, FACE_OPTIONS, SKIN_COLOURS, HAIR_COLOURS, currentBeard, RETIRED_SHORT_BANTU_KNOTS, SHORT_BANTU_KNOTS_REPLACEMENT, RETIRED_SPORTS_HEADBAND, SIKH_TURBAN, facialHairColour } from "./regenFace";
import { skinToneRgb, type SkinTone } from "./faceSkinTone";
import { faceAgeProfile, silverHair, PORTRAIT_REFERENCE_AGE, type FaceAgeProfile } from "./faceAge";
import { paintFaceAccessory } from "./faceAccessories";
import { HEAD_SHAPES, type HeadShape } from "./faceHeadShapes";
import { EYE_DESIGNS } from "./faceEyeDesigns";
import { BEARD_BASE_COLOUR, BEARD_DONORS, LOWER_FACE, extractBeard, fitBeard } from "./faceBeardLayer";

export const FACE_ATLASES = { joora: "illustrated-joora.png", dastaar: "illustrated-sikh-dastaar.png", heads: "illustrated-heads-v4.png", hair: "illustrated-hair-v4.png", hairExtraA: "illustrated-hair-extra-a-v4.png", hairExtraB: "illustrated-hair-extra-b-v4.png", beard: "illustrated-beards-v4.png",
  internationalA: "illustrated-heads-international-a-v4.png",
  internationalB: "illustrated-heads-international-b-v4.png",
  headExpansion: "illustrated-heads-expansion-v4.png",
  hairLong: "illustrated-hair-long-v4.png",
  cricketCuts: "illustrated-hair-cricket-v4.png",
  hair0: "illustrated-hair-collection-0.png", hair1: "illustrated-hair-collection-1.png", hair2: "illustrated-hair-collection-2.png", hair3: "illustrated-hair-collection-3.png", hair4: "illustrated-hair-collection-4.png", hair5: "illustrated-hair-collection-5.png", hair6: "illustrated-hair-collection-6.png", hair7: "illustrated-hair-collection-7.png", hair8: "illustrated-hair-collection-8.png", hair9: "illustrated-hair-collection-9.png",
};
type Atlas = keyof typeof FACE_ATLASES;
// Keep the original eight styles and bald recipe index stable.
export function hairArtwork(index: number): { atlas: Atlas; cell: number } {
  if (index === JOORA) return { atlas: "joora", cell: 0 };
  if (index >= CRICKET_CUT_START) return { atlas: "cricketCuts", cell: index - CRICKET_CUT_START };
  if (index === 8) return { atlas: "heads", cell: 0 };
  if (index < 8) return { atlas: "hair", cell: index };
  if (index >= 105) return { atlas: "hairLong", cell: index - 105 };
  if (index >= 25) return { atlas: `hair${Math.floor((index - 25) / 8)}` as Atlas, cell: (index - 25) % 8 };
  return { atlas: index < 17 ? "hairExtraA" : "hairExtraB", cell: (index - 9) % 8 };
}
const SIZE = 384;
const cache = new Map<string, Promise<HTMLCanvasElement>>();
export const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function surface() { const canvas = document.createElement("canvas"); canvas.width = canvas.height = SIZE; return canvas; }
function context(canvas: HTMLCanvasElement) { return canvas.getContext("2d", { willReadFrequently: true })!; }

// Measure the bald source's crown and temples, rather than using face/jaw width
// to size hair. A broad jaw does not necessarily mean a broad scalp.
const scalpCache = new Map<number, { crown: number; centre: number; width: number; brow: number }>();
async function scalp(head: number) {
  if (scalpCache.has(head)) return scalpCache.get(head)!;
  const data = context(await cell("heads", head)).getImageData(0, 0, SIZE, SIZE).data;
  let crown = .09, left = .25, right = .75;
  for (let y = Math.round(SIZE * .025); y < SIZE * .2; y++) {
    let count = 0;
    for (let x = Math.round(SIZE * .2); x < SIZE * .8; x++) { const i = (y * SIZE + x) * 4; if (skinWeight(data[i], data[i + 1], data[i + 2]) > .6) count++; }
    if (count > SIZE * .08) { crown = y / SIZE; break; }
  }
  const y = Math.round(SIZE * (LANDMARKS[head].brow - .055));
  const points: number[] = [];
  for (let x = Math.round(SIZE * .15); x < SIZE * .85; x++) { const i = (y * SIZE + x) * 4; if (skinWeight(data[i], data[i + 1], data[i + 2]) > .6) points.push(x / SIZE); }
  if (points.length > SIZE * .2) { left = points[0]; right = points[points.length - 1]; }
  const result = { crown, centre: (left + right) / 2, width: right - left, brow: LANDMARKS[head].brow };
  scalpCache.set(head, result); return result;
}

// Dense strands are opaque regardless of whether their backing is skin or gray.
// Only the antialiased boundary is translucent; using a beard-style opacity
// estimate here previously tinted the centre with the underlying skin colour.
export function hairOpacity(r: number, g: number, b: number, darkening: number, warmStrandCoverage = 0) {
  const light = (r + g + b) / 3;
  return smooth(5, 30, darkening) * (1 - smooth(110, 155, light)) *
    (1 - smooth(.35, .85, skinWeight(r, g, b)) * (1 - warmStrandCoverage));
}

// Normalize broad lighting in the painted atlas while retaining small strands.
function hairLocalLight(data: Uint8ClampedArray, lights: Float32Array, width: number) {
  const height = lights.length / width, stride = width + 1;
  const sums = new Float64Array(stride * (height + 1)), weights = new Float64Array(sums.length);
  for (let y = 0; y < height; y++) {
    let sum = 0, weight = 0;
    for (let x = 0; x < width; x++) {
      const p = y * width + x, a = data[p * 4 + 3] / 255, j = (y + 1) * stride + x + 1;
      sum += lights[p] * a; weight += a;
      sums[j] = sums[j - stride] + sum; weights[j] = weights[j - stride] + weight;
    }
  }
  return lights.map((light, p) => {
    const x = p % width, y = Math.floor(p / width), x0 = Math.max(0, x - 12), x1 = Math.min(width, x + 13), y0 = Math.max(0, y - 12), y1 = Math.min(height, y + 13);
    const total = (a: Float64Array) => a[y1 * stride + x1] - a[y0 * stride + x1] - a[y1 * stride + x0] + a[y0 * stride + x0];
    const weight = total(weights); return weight ? total(sums) / weight : light;
  });
}

export function colourHair(data: Uint8ClampedArray, option: number, width?: number, rootColour?: number) {
  if ((!option && !rootColour) || !HAIR_COLOURS[option]) return;
  const target = HAIR_COLOURS[option].slice(1).match(/../g)!.map(n => parseInt(n, 16));
  const roots = rootColour && HAIR_COLOURS[rootColour] ? HAIR_COLOURS[rootColour].slice(1).match(/../g)!.map(n => parseInt(n, 16)) : null;
  const count = data.length / 4;
  const lights = new Float32Array(count);
  for (let p = 0; p < count; p++) {
    const i = p * 4;
    lights[p] = .2126 * data[i] + .7152 * data[i + 1] + .0722 * data[i + 2];
  }
  if (width && count % width === 0) {
    // Edge pixels contain the original light gray background. They must inherit
    // strand shading from opaque hair, not turn that backing into a bright rim.
    const visited = new Uint8Array(count), queue = new Int32Array(count);
    let start = 0, end = 0;
    for (let p = 0; p < count; p++) if (data[p * 4 + 3] >= 250 && lights[p] < 95) {
      visited[p] = 1; queue[end++] = p;
    }
    while (start < end) {
      const p = queue[start++];
      for (const q of [p % width ? p - 1 : -1, p % width < width - 1 ? p + 1 : -1, p - width, p + width]) {
        if (q < 0 || q >= count || visited[q] || !data[q * 4 + 3]) continue;
        visited[q] = 1; lights[q] = lights[p]; queue[end++] = q;
      }
    }
  }
  const local = width ? hairLocalLight(data, lights, width) : null;
  for (let p = 0; p < count; p++) {
    const i = p * 4;
    if (!data[i + 3]) continue;
    const light = lights[p];
    // Keep the chosen swatch dominant. The former wide shading range made the
    // crown markedly darker than the perimeter, especially for blond and gray.
    const shade = local ? Math.max(.80, Math.min(1.12, .96 + (light - local[p]) * .012)) : .78 + Math.min(95, light) / 95 * .32;
    const pepper = option === 16 ? .52 + .48 * smooth(20, 70, light) : 1;
    const rootBlend = roots && width ? .88 * smooth(.12, .28, Math.floor(p / width) / width + .20 * Math.abs((p % width) / width - .5)) : 0;
    for (let c = 0; c < 3; c++) data[i + c] = (target[c] + ((roots?.[c] ?? target[c]) - target[c]) * rootBlend) * shade * pepper;
  }
}

// Blend the narrow transition around a lock or a stubble strand using the
// layer's own colour. A blurred matte on its own pulls in the atlas backing.
function softenStrandEdges(data: Uint8ClampedArray, strength: number) {
  const source = new Uint8ClampedArray(data);
  const row = SIZE * 4;
  for (let y = 1; y < SIZE - 1; y++) for (let x = 1; x < SIZE - 1; x++) {
    const i = (y * SIZE + x) * 4;
    const top = source[i - row + 3], bottom = source[i + row + 3];
    const left = source[i - 1], right = source[i + 7];
    const alpha = source[i + 3];
    if (alpha === top && alpha === bottom && alpha === left && alpha === right) continue;
    const blend = strength / 4;
    const a = alpha * (1 - strength), b = top * blend, c = bottom * blend, d = left * blend, e = right * blend;
    const coverage = a + b + c + d + e;
    if (coverage < 1) continue;
    for (let channel = 0; channel < 3; channel++) {
      const p = i + channel;
      data[p] = (source[p] * a + source[p - row] * b + source[p + row] * c + source[p - 4] * d + source[p + 4] * e) / coverage;
    }
    data[i + 3] = coverage;
  }
}

// Atlas cells contain complete portraits. Never paint their entire head outline
// over another head: only internal features or isolated detail pixels are used.
async function cell(atlas: Atlas, index: number): Promise<HTMLCanvasElement> {
  if (atlas === "heads" && index >= 16) return cell(index < 24 ? "internationalA" : "internationalB", index % 8);
  if (atlas === "heads" && index >= 8) return cell("headExpansion", index - 8);
  const key = `${atlas}:${index}`;
  if (!cache.has(key)) cache.set(key, new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const result = surface(), w = image.naturalWidth / 4, h = image.naturalHeight / 2;
      if (atlas === "joora" || atlas === "dastaar") {
        result.width = image.naturalWidth;
        result.height = image.naturalHeight;
        context(result).drawImage(image, 0, 0);
      }
      else context(result).drawImage(image, index % 4 * w + 1, Math.floor(index / 4) * h + 1, w - 2, h - 2, 0, 0, SIZE, SIZE);
      // Bring the darker paint on this sheet into the shared tinting range
      // before extracting features. Preserve shirt, backdrop and pupil values.
      if (atlas === "internationalA") {
        const ctx = context(result);
        const imageData = ctx.getImageData(0, 0, SIZE, SIZE);
        const pixels = imageData.data;
        for (let i = 0; i < pixels.length; i += 4) {
          const amount = skinWeight(pixels[i], pixels[i + 1], pixels[i + 2]);
          pixels[i] += 34 * amount;
          pixels[i + 1] += 31 * amount;
          pixels[i + 2] += 25 * amount;
        }
        ctx.putImageData(imageData, 0, 0);
      }
      resolve(result);
    };
    image.onerror = () => { cache.delete(key); reject(new Error("Portrait artwork could not be loaded.")); };
    image.src = `/images/regen-faces/${FACE_ATLASES[atlas]}`;
  }));
  return cache.get(key)!;
}
// Measured landmarks in the painted base cells, in portrait fractions.
const ORIGINAL_LANDMARKS = [
  { eye: .391, brow: .345, nose: .535, mouth: .632, width: .99 },
  { eye: .400, brow: .352, nose: .538, mouth: .630, width: 1.05 },
  { eye: .384, brow: .337, nose: .528, mouth: .630, width: 1.01 },
  { eye: .375, brow: .327, nose: .533, mouth: .618, width: .95 },
  { eye: .397, brow: .350, nose: .545, mouth: .642, width: .98 },
  { eye: .396, brow: .350, nose: .550, mouth: .647, width: .98 },
  { eye: .402, brow: .353, nose: .551, mouth: .647, width: 1.05 },
  { eye: .389, brow: .338, nose: .539, mouth: .631, width: 1.02 },
];

const LANDMARKS = [...ORIGINAL_LANDMARKS, ...ORIGINAL_LANDMARKS.map((landmark, index) => ({
  ...landmark, width: [.98, 1.02, 1.04, .94, .99, .99, 1.07, 1.04][index],
})),
  { eye: 0.378, brow: 0.311, nose: 0.505, mouth: 0.593, width: 1 },
  { eye: 0.376, brow: 0.309, nose: 0.501, mouth: 0.584, width: 1 },
  { eye: 0.382, brow: 0.317, nose: 0.512, mouth: 0.601, width: 1 },
  { eye: 0.382, brow: 0.322, nose: 0.507, mouth: 0.59, width: 1 },
  { eye: 0.39, brow: 0.335, nose: 0.516, mouth: 0.6, width: 1 },
  { eye: 0.378, brow: 0.316, nose: 0.503, mouth: 0.592, width: 1 },
  { eye: 0.383, brow: 0.329, nose: 0.518, mouth: 0.601, width: 1 },
  { eye: 0.39, brow: 0.328, nose: 0.519, mouth: 0.611, width: 1 },
  { eye: 0.391, brow: 0.34, nose: 0.54, mouth: 0.617, width: 1 },
  { eye: 0.379, brow: 0.34, nose: 0.512, mouth: 0.598, width: 1 },
  { eye: 0.385, brow: 0.333, nose: 0.511, mouth: 0.597, width: 1 },
  { eye: 0.391, brow: 0.342, nose: 0.538, mouth: 0.617, width: 1 },
  { eye: 0.381, brow: 0.347, nose: 0.53, mouth: 0.607, width: 1 },
  { eye: 0.383, brow: 0.341, nose: 0.521, mouth: 0.6, width: 1 },
  { eye: 0.383, brow: 0.325, nose: 0.519, mouth: 0.6, width: 1 },
  { eye: 0.384, brow: 0.327, nose: 0.528, mouth: 0.603, width: 1 },
];

// The painted heads have slightly different gaze centres and uneven eye lines.
// Register each iris independently so a donor's gaze does not drift on a swap.
const ORIGINAL_PUPILS = [
  [[.399, .382], [.603, .380]],
  [[.394, .402], [.603, .393]],
  [[.399, .379], [.608, .378]],
  [[.409, .368], [.607, .363]],
  [[.399, .390], [.606, .388]],
  [[.404, .390], [.600, .390]],
  [[.390, .390], [.612, .391]],
  [[.403, .396], [.606, .385]],
] as const;

const PUPILS = [...ORIGINAL_PUPILS, ...ORIGINAL_PUPILS,
  [[0.397, 0.378], [0.614, 0.378]],
  [[0.385, 0.376], [0.617, 0.376]],
  [[0.39, 0.382], [0.613, 0.382]],
  [[0.39, 0.382], [0.607, 0.382]],
  [[0.394, 0.39], [0.607, 0.39]],
  [[0.395, 0.378], [0.61, 0.378]],
  [[0.39, 0.383], [0.61, 0.383]],
  [[0.39, 0.39], [0.61, 0.39]],
  [[0.405, 0.391], [0.599, 0.391]],
  [[0.402, 0.379], [0.603, 0.379]],
  [[0.4, 0.385], [0.601, 0.385]],
  [[0.405, 0.391], [0.602, 0.391]],
  [[0.401, 0.381], [0.601, 0.381]],
  [[0.406, 0.383], [0.606, 0.383]],
  [[0.396, 0.383], [0.609, 0.383]],
  [[0.401, 0.384], [0.605, 0.384]],
] as const;

function fittedPupilHeight(head: number, side: 0 | 1) {
  const [left, right] = PUPILS[head];
  // Keep slight natural asymmetry and limit the visible roll on older bases.
  const middle = (left[1] + right[1]) / 2;
  return middle + Math.max(-.002, Math.min(.002, PUPILS[head][side][1] - middle));
}

// Lower brow edges at the inner end, arch and tail of each artwork cell.
// The eyelid can be as dark as the brow, so pixel darkness alone cannot
// distinguish them. Coordinates are measured before fitting the features.
const ORIGINAL_BROW_EDGES = [
  { left: [.369, .359, .365], right: [.367, .354, .363], lid: .371 },
  { left: [.377, .372, .375], right: [.377, .359, .372], lid: .382 },
  { left: [.367, .359, .365], right: [.365, .351, .363], lid: .366 },
  { left: [.349, .344, .347], right: [.348, .340, .347], lid: .353 },
  { left: [.377, .370, .373], right: [.376, .365, .372], lid: .379 },
  { left: [.378, .372, .374], right: [.378, .369, .373], lid: .378 },
  { left: [.375, .359, .365], right: [.371, .355, .364], lid: .374 },
  { left: [.368, .359, .369], right: [.367, .354, .369], lid: .372 },
] as const;

const BROW_EDGES = [...ORIGINAL_BROW_EDGES, ...ORIGINAL_BROW_EDGES,
  ...LANDMARKS.slice(16).map(({ eye, brow }) => {
    const edge = Math.min(eye - .024, brow + .024);
    const curve = [edge, edge - .008, edge - .003];
    return { left: curve, right: curve, lid: eye - .019 };
  }),
];

function eyeFeatureScale(from: (typeof LANDMARKS)[number], to: (typeof LANDMARKS)[number]) {
  return Math.max(.84, Math.min(1.17, (to.eye - to.brow) / (from.eye - from.brow)));
}

type Region = { x: number; y: number; rx: number; ry: number };
function regionWeight(x: number, y: number, r: Region) {
  return 1 - smooth(.72, 1, Math.hypot((x - r.x) / r.rx, (y - r.y) / r.ry));
}
export function skinWeight(r: number, g: number, b: number) {
  return smooth(9, 25, r - g) * smooth(5, 19, g - b) * smooth(40, 95, r);
}

function luminance(r: number, g: number, b: number) {
  return .2126 * r + .7152 * g + .0722 * b;
}

export function tintSkin(data: Uint8ClampedArray, tone: number, skinTone?: SkinTone) {
  if (tone === 4 && !skinTone) return;
  const target = skinTone ? skinToneRgb(skinTone) : SKIN_COLOURS[tone].slice(1).match(/../g)!.map(n => parseInt(n, 16));
  const base = [183, 128, 86] as const;
  const baseLight = luminance(...base);
  const targetLight = luminance(target[0], target[1], target[2]);
  // Pale paint already carries bright highlights. Limit the extra lift and
  // retain warm midtones instead of bleaching the cheek and forehead planes.
  const fair = smooth(147, 196, targetLight);
  const lightChange = (targetLight - baseLight) * (targetLight > baseLight ? .76 - .24 * fair : .85);
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const warm = smooth(6, 21, r - g) * smooth(2, 15, g - b);
    const reddish = smooth(16, 42, r - b) * smooth(9, 28, r - g) * .75;
    const weight = Math.max(warm, reddish) * smooth(42, 91, r);
    if (!weight) continue;
    const light = luminance(r, g, b);
    // Preserve the shading range when moving the midtone. Multiplying RGB
    // independently can clip pale foreheads and shift shadows toward pink.
    const shadeRatio = light / baseLight;
    const range = lightChange > 0
      ? Math.min(shadeRatio, (255 - light) / (255 - baseLight))
      : Math.min(1.15, shadeRatio ** 1.34);
    const shaded = light + lightChange * range;
    const toneStrength = Math.min(1, shadeRatio) * (skinTone ? 1 - .16 * smooth(163, 233, light) : 1);
    // Keep warm colour in the cheek and jaw shadows when tinting lighter skin.
    // The skin mask keeps this adjustment off the eyes, jersey and background.
    const shadowWarmth = fair * smooth(60, 104, light) * (1 - smooth(148, 205, light));
    const contrast = skinTone ? (.39 + .12 * smooth(75, 167, light)) * (1 - .65 * smooth(160, 207, targetLight)) : lightChange < 0 ? .67 : .9;
    const redChroma = (r - light - (base[0] - baseLight) * toneStrength) * contrast + (target[0] - targetLight + 5 * fair) * toneStrength + 9 * shadowWarmth;
    const greenChroma = (g - light - (base[1] - baseLight) * toneStrength) * contrast + (target[1] - targetLight) * toneStrength - 2 * shadowWarmth;
    const blueChroma = (b - light - (base[2] - baseLight) * toneStrength) * contrast + (target[2] - targetLight - 5 * fair) * toneStrength - 7 * shadowWarmth;
    // Compress chroma together near white and black so one clipped channel
    // does not flatten a highlight or turn it into a different hue.
    const gamut = Math.max(0, Math.min(1,
      (254 - shaded) / Math.max(1, redChroma, greenChroma, blueChroma),
      shaded / Math.max(1, -redChroma, -greenChroma, -blueChroma),
    ));
    data[i] += weight * (shaded + redChroma * gamut - r);
    data[i + 1] += weight * (shaded + greenChroma * gamut - g);
    data[i + 2] += weight * (shaded + blueChroma * gamut - b);
  }
}
function featureDonor(option: number) {
  return option < 8 ? option : option + 8;
}

async function paintFeature(canvas: HTMLCanvasElement, head: number, option: number, feature: "eye" | "nose" | "mouth") {
  const eyeFit = feature === "eye" ? EYE_DESIGNS[option] : undefined;
  const donor = eyeFit?.donor ?? featureDonor(option);
  if (head === donor && (!eyeFit || (eyeFit.opening === 1 && eyeFit.width === 1 && eyeFit.rise === 0 &&
    Math.abs(PUPILS[head][0][1] - PUPILS[head][1][1]) <= .004))) return;
  const source = feature === "eye" ? (await browCell(donor)).skin : await cell("heads", donor);
  const aligned = surface();
  const from = LANDMARKS[donor], to = LANDMARKS[head];
  const fromMouth = LOWER_FACE[donor], toMouth = LOWER_FACE[head];
  const isMouth = feature === "mouth";
  const scaleX = to.width / from.width;
  const scaleY = feature === "eye"
    ? eyeFeatureScale(from, to)
    : isMouth ? 1 : scaleX;
  const fromX = isMouth ? fromMouth.centre : .5, toX = isMouth ? toMouth.centre : .5;
  const fromY = isMouth ? fromMouth.lip : from[feature], toY = isMouth ? toMouth.lip : to[feature];
  const shiftY = toY - fromY * scaleY;
  const alignedContext = context(aligned);
  if (eyeFit) {
    // Pivot each eye at its own pupil. The feathered eye patch below confines
    // the adjustment to the lids and corners, before brows are painted.
    for (const eyeIndex of [0, 1] as const) {
      const side = eyeIndex === 0 ? -1 : 1;
      const halfStart = eyeIndex * SIZE / 2;
      const [sourceX, sourceY] = PUPILS[donor][eyeIndex];
      const [targetX] = PUPILS[head][eyeIndex];
      const targetY = fittedPupilHeight(head, eyeIndex);
      alignedContext.save();
      alignedContext.translate(SIZE * targetX, SIZE * targetY);
      alignedContext.transform(scaleX * eyeFit.width, -side * eyeFit.rise * scaleX, 0, scaleY * eyeFit.opening, 0, 0);
      alignedContext.translate(-SIZE * sourceX, -SIZE * sourceY);
      alignedContext.drawImage(source, halfStart, 0, SIZE / 2, SIZE, halfStart, 0, SIZE / 2, SIZE);
      alignedContext.restore();
    }
  } else {
    alignedContext.drawImage(source, SIZE * (toX - fromX * scaleX), SIZE * shiftY, SIZE * scaleX, SIZE * scaleY);
  }
  const dst = context(canvas).getImageData(0, 0, SIZE, SIZE), src = context(aligned).getImageData(0, 0, SIZE, SIZE);
  const regions: Region[] = feature === "eye"
    ? ([0, 1] as const).map(side => ({ x: PUPILS[head][side][0], y: fittedPupilHeight(head, side) + .006, rx: .107 * to.width, ry: .055 }))
    : [{ x: .5, y: to[feature], rx: .093, ry: .087 }];
  const featureWeight = (x: number, y: number) => {
    if (isMouth) {
      const halfWidth = Math.max(toMouth.lipWidth, fromMouth.lipWidth * scaleX);
      return (1 - smooth(halfWidth + .008, halfWidth + .035, Math.abs(x - toX))) *
        (1 - smooth(y < toY ? .032 : .039, y < toY ? .053 : .062, Math.abs(y - toY)));
    }
    const patch = Math.max(...regions.map(r => regionWeight(x, y, r)));
    if (feature === "nose") {
      const firstLip = Math.min(toMouth.lip, fromMouth.lip * scaleY + shiftY);
      return patch * (1 - smooth(firstLip - .051, firstLip - .036, y));
    }
    if (feature === "eye") {
      const lowestBrow = Math.max(to.brow, from.brow * scaleY + shiftY);
      return patch * smooth(lowestBrow + .022, lowestBrow + .032, y);
    }
    return patch;
  };
  // Match donor skin to the surrounding destination skin before blending.
  // This preserves the feature's shading without a light/dark patch around it.
  const corrections = [[0, 0, 0], [0, 0, 0]];
  const samples = [0, 0];
  for (let y = 0; y < SIZE; y += 2) for (let x = 0; x < SIZE; x += 2) {
    const weight = featureWeight(x / SIZE, y / SIZE);
    const i = (y * SIZE + x) * 4;
    if (weight > .05 && weight < .7 && skinWeight(src.data[i], src.data[i + 1], src.data[i + 2]) > .9 && skinWeight(dst.data[i], dst.data[i + 1], dst.data[i + 2]) > .9) {
      const side = x < toX * SIZE ? 0 : 1;
      for (let c = 0; c < 3; c++) corrections[side][c] += dst.data[i + c] - src.data[i + c];
      samples[side]++;
    }
  }
  for (const side of [0, 1]) {
    for (let c = 0; c < 3; c++) {
      corrections[side][c] = Math.max(-30, Math.min(30, corrections[side][c] / Math.max(1, samples[side])));
    }
  }
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = (y * SIZE + x) * 4;
    const weight = featureWeight(x / SIZE, y / SIZE) * src.data[i + 3] / 255;
    // Opaque centres replace the old feature; only the outer skin seam feathers.
    const skin = skinWeight(src.data[i], src.data[i + 1], src.data[i + 2]);
    if (!weight) continue;
    const right = smooth(toX - .035, toX + .035, x / SIZE);
    for (let c = 0; c < 3; c++) {
      const correction = corrections[0][c] * (1 - right) + corrections[1][c] * right;
      dst.data[i + c] += weight * (src.data[i + c] + correction * skin - dst.data[i + c]);
    }
  }
  context(canvas).putImageData(dst, 0, 0);
}
const EAR_SCALES = [1, .83, 1.16, 1.08, 1.23, .92, .79, 1.04];

function shapeEars(canvas: HTMLCanvasElement, option: number) {
  // Warp the selected head's own ears rather than add a donor head silhouette.
  const source = context(canvas).getImageData(0, 0, SIZE, SIZE);
  const result = new ImageData(new Uint8ClampedArray(source.data), SIZE, SIZE);
  for (const cx of [.245, .755]) for (let y = Math.floor(.37 * SIZE); y < .61 * SIZE; y++) for (let x = Math.floor((cx - .07) * SIZE); x < (cx + .07) * SIZE; x++) {
    const weight = regionWeight(x / SIZE, y / SIZE, { x: cx, y: .49, rx: .07, ry: .12 });
    const sx = cx * SIZE + (x - cx * SIZE) / (1 + (EAR_SCALES[option] - 1) * weight);
    const i = (y * SIZE + x) * 4, j = (y * SIZE + Math.floor(sx)) * 4;
    const fraction = sx - Math.floor(sx);
    for (let c = 0; c < 3; c++) result.data[i + c] = source.data[j + c] * (1 - fraction) + source.data[j + 4 + c] * fraction;
  }
  context(canvas).putImageData(result, 0, 0);
}
const CHINS = [.785, .815, .792, .783, .806, .815, .827, .795, .792, .798, .794, .789, .792, .789, .815, .799, ...LOWER_FACE.slice(16).map(face => face.chin)];
const contours = new Map<number, Promise<Float32Array>>();
function faceContour(head: number) {
  if (!contours.has(head)) contours.set(head, (async () => {
    const d = context(await cell("heads", head)).getImageData(0, 0, SIZE, SIZE).data;
    const widths = new Float32Array(SIZE);
    for (let y = 0; y < SIZE; y++) {
      let left = SIZE / 2, right = left;
      for (let x = Math.floor(SIZE * .18); x < SIZE * .82; x++) {
        const i = (y * SIZE + x) * 4;
        if (skinWeight(d[i], d[i + 1], d[i + 2]) > .6) { left = Math.min(left, x); right = Math.max(right, x); }
      }
      widths[y] = Math.max(.12, (right - left) / SIZE);
    }
    return widths.map((v, y) => { let sum = 0, n = 0; for (let k = Math.max(0, y - 4); k <= Math.min(SIZE - 1, y + 4); k++) { sum += widths[k]; n++; } return sum / n; });
  })());
  return contours.get(head)!;
}
// Close only the tiny attachment seam above each ear. This uses neighbouring
// hair pixels, not a solid painted patch or another global hairstyle resize.
export function closeHairEarSeam(data: Uint8ClampedArray, width: number, eye: number) {
  const source = new Uint8ClampedArray(data), radius = Math.max(1, Math.round(width * .016));
  for (const centre of [.245, .755]) {
    for (let y = Math.floor((eye - .045) * width); y < (eye + .028) * width; y++) {
      for (let x = Math.floor((centre - .043) * width); x < (centre + .043) * width; x++) {
        const i = (y * width + x) * 4;
        if (source[i + 3] >= 245) continue;
        const envelope = (1 - smooth(.029, .043, Math.abs(x / width - centre))) * (1 - smooth(eye + .014, eye + .028, y / width));
        let best = i, alpha = source[i + 3];
        for (let dy = 1; dy <= radius; dy++) for (let dx = -1; dx <= 1; dx++) {
          const j = ((y - dy) * width + x + dx) * 4;
          if (j < 0 || j + 3 >= source.length) continue;
          const candidate = source[j + 3] * envelope * (1 - smooth(radius - 2, radius + 1, dy));
          if (candidate > alpha) { best = j; alpha = candidate; }
        }
        if (best !== i) {
          for (let c = 0; c < 3; c++) data[i + c] = source[best + c];
          data[i + 3] = alpha;
        }
      }
    }
  }
}

type ScalpRow = { left: number; right: number };
const scalpOutlines = new WeakMap<HTMLCanvasElement, { crown: number; rows: ScalpRow[] }>();

function scalpOutline(portrait: HTMLCanvasElement) {
  const cached = scalpOutlines.get(portrait);
  if (cached) return cached;
  const { data } = context(portrait).getImageData(0, 0, SIZE, SIZE);
  const rows: ScalpRow[] = [];
  let crown = 0;
  for (let y = 0; y <= SIZE * .44; y++) {
    const backing = (y * SIZE + Math.round(SIZE * .1)) * 4;
    let left = SIZE, right = 0;
    for (let x = Math.round(SIZE * .18); x < SIZE * .82; x++) {
      const i = (y * SIZE + x) * 4;
      const distance = Math.max(
        Math.abs(data[i] - data[backing]),
        Math.abs(data[i + 1] - data[backing + 1]),
        Math.abs(data[i + 2] - data[backing + 2]),
      );
      if (distance > 24) {
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
    }
    if (!crown && right - left >= SIZE * .025) crown = y;
    rows.push({ left, right });
  }
  const outline = { rows, crown };
  scalpOutlines.set(portrait, outline);
  return outline;
}

function scalpRow(outline: ReturnType<typeof scalpOutline>, y: number, first: number, last: number) {
  const middle = Math.max(first, Math.min(last, Math.round(y)));
  const a = outline.rows[Math.max(first, middle - 1)];
  const b = outline.rows[middle];
  const c = outline.rows[Math.min(last, middle + 1)];
  return { left: (a.left + b.left * 2 + c.left) / 4, right: (a.right + b.right * 2 + c.right) / 4 };
}

// Attach a near-miss to the scalp using texture from the same lock. Only the
// perimeter is eligible, so a part in the middle and the front hairline stay open.
export function attachHairToScalp(data: Uint8ClampedArray, width: number, rows: readonly ScalpRow[], crown: number, brow: number, eye: number) {
  const source = new Uint8ClampedArray(data);
  const temple = rows[Math.round((brow - .02) * width)];
  const joinEnd = Math.min(rows.length, Math.floor((eye + .014) * width));
  const stretch = Math.round(width * .046);
  for (let y = crown; y < joinEnd; y++) {
    const height = y / width;
    const atTemple = smooth(brow - .115, brow - .02, height);
    const reach = Math.round(width * (.046 - atTemple * .014));
    const join = 1 - smooth(eye - .011, eye + .014, height);
    for (const side of [-1, 1]) {
      // Once the ear enters the silhouette, stop following it outwards.
      const outline = side < 0 ? Math.max(rows[y].left, temple.left - 2) : Math.min(rows[y].right, temple.right + 2);
      const edge = Math.round(outline);
      const alphaAt = (x: number) => source[(y * width + x) * 4 + 3];
      if (alphaAt(edge) >= 224) continue;

      // Some atlas styles put a sideburn just outside the donor's scalp.
      // Bridge that narrow slit from the lock on the outside of the temple.
      if (atTemple > .5) {
        let outside = 0;
        for (let step = 1; step <= 6; step++) {
          if (alphaAt(edge + side * step) >= 152) { outside = step; break; }
        }
        if (outside) {
          const hair = (y * width + edge + side * outside) * 4;
          for (let step = -1; step < outside; step++) {
            const target = (y * width + edge + side * step) * 4;
            const coverage = source[hair + 3] * (step < 0 ? .58 : .92);
            if (coverage <= data[target + 3]) continue;
            data[target] = source[hair];
            data[target + 1] = source[hair + 1];
            data[target + 2] = source[hair + 2];
            data[target + 3] = coverage;
          }
          continue;
        }
      }

      let gap = 0;
      while (gap <= reach && alphaAt(edge - side * gap) < 224) gap++;
      if (gap > reach) continue;
      const expansion = (gap + .7) * join;
      for (let offset = -stretch; offset <= gap + 1; offset++) {
        const x = edge - side * (gap - offset);
        const pull = expansion * smooth(-stretch, 0, offset);
        const sample = x - side * pull;
        const left = Math.floor(sample), right = left + 1;
        const leftPixel = (y * width + left) * 4, rightPixel = leftPixel + 4;
        const fraction = sample - left;
        const leftWeight = source[leftPixel + 3] * (1 - fraction);
        const rightWeight = source[rightPixel + 3] * fraction;
        const alpha = leftWeight + rightWeight;
        const target = (y * width + x) * 4;
        const coverage = alpha * (1 - smooth(gap - .15, gap + 1.25, offset));
        if (coverage <= data[target + 3]) continue;
        for (let channel = 0; channel < 3; channel++) {
          data[target + channel] = (source[leftPixel + channel] * leftWeight + source[rightPixel + channel] * rightWeight) / alpha;
        }
        data[target + 3] = coverage;
      }
    }
  }
}

async function fitBuzzCut(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement, artwork: HTMLCanvasElement, donor: number, head: number) {
  const from = scalpOutline(artwork);
  const to = scalpOutline(await cell("heads", head));
  const fromTemple = Math.round((LANDMARKS[donor].brow - .025) * SIZE);
  const toTemple = Math.round((LANDMARKS[head].brow - .025) * SIZE);
  // Short hair needs to cover the scalp silhouette at every height. Keep a
  // couple of pixels of thickness above it for the painted stubble.
  const top = Math.max(0, to.crown - 2);
  const verticalScale = (fromTemple - from.crown) / (toTemple - top);
  const fitted = surface(), ctx = context(fitted);
  for (let y = top; y < SIZE * .44; y++) {
    const sourceY = from.crown + (y - top) * verticalScale;
    const source = scalpRow(from, sourceY, from.crown, fromTemple);
    const target = scalpRow(to, y + 2, to.crown, toTemple);
    const scale = (target.right - target.left + 3) / Math.max(1, source.right - source.left);
    const left = target.left - 1.5 - source.left * scale;
    ctx.drawImage(overlay, 0, sourceY, SIZE, 1, left, y, SIZE * scale, 1);
  }
  const pixels = ctx.getImageData(0, 0, SIZE, SIZE);
  fillCrownSeam(pixels.data, to);
  ctx.putImageData(pixels, 0, 0);
  context(canvas).drawImage(fitted, 0, 0);
}

function fillCrownSeam(data: Uint8ClampedArray, outline: ReturnType<typeof scalpOutline>) {
  const source = data.slice();
  const lastRow = outline.crown + 22;
  for (let y = outline.crown; y < lastRow; y++) {
    const { left, right } = outline.rows[y];
    const strength = 1 - smooth(lastRow - 8, lastRow, y);
    for (let x = left; x <= right; x++) {
      const target = (y * SIZE + x) * 4;
      if (source[target + 3] >= 215) continue;
      for (let step = 1; step <= 22; step++) {
        const sample = target + step * SIZE * 4;
        const coverage = source[sample + 3] * strength;
        if (coverage <= Math.max(128, data[target + 3])) continue;
        data.set(source.subarray(sample, sample + 3), target);
        data[target + 3] = coverage;
        break;
      }
    }
  }
}

async function fitHairLayer(canvas: HTMLCanvasElement, overlay: HTMLCanvasElement, fromHead: number, toHead: number, joinEars: boolean) {
  const [from, to, fromWidths, toWidths, bareSource, bareTarget] = await Promise.all([
    scalp(fromHead), scalp(toHead), faceContour(fromHead), faceContour(toHead), cell("heads", fromHead), cell("heads", toHead),
  ]);
  const fromOutline = scalpOutline(bareSource), toOutline = scalpOutline(bareTarget);
  const fromTemple = Math.round((from.brow - .02) * SIZE);
  const toTemple = Math.round((to.brow - .02) * SIZE);
  const sourceCrown = fromOutline.crown / SIZE;
  const targetCrown = toOutline.crown / SIZE;
  const anchorsFrom = [sourceCrown, from.brow, LANDMARKS[fromHead].eye + .035, LANDMARKS[fromHead].mouth, CHINS[fromHead], .94];
  const anchorsTo = [targetCrown, to.brow, LANDMARKS[toHead].eye + .035, LANDMARKS[toHead].mouth, CHINS[toHead], .94];
  const fitted = surface(), ctx = context(fitted);
  for (let y = 0; y < SIZE; y++) {
    const fy = y / SIZE;
    let segment = 0; while (segment < anchorsTo.length - 2 && fy > anchorsTo[segment + 1]) segment++;
    const t = (fy - anchorsTo[segment]) / (anchorsTo[segment + 1] - anchorsTo[segment]);
    // Above the crown the brow-to-crown slope can crop the top of a taller
    // donor's hair. Map the entire available space while keeping roots fixed.
    const sy = fy < targetCrown
      ? y * sourceCrown / targetCrown
      : (anchorsFrom[segment] + t * (anchorsFrom[segment + 1] - anchorsFrom[segment])) * SIZE;
    if (sy < 0 || sy >= SIZE) continue;
    // Interpolate anatomical widths, avoiding ear silhouettes causing kinks.
    const ratioAt = (a: number, b: number) => toWidths[Math.round(a * SIZE)] / fromWidths[Math.round(b * SIZE)];
    const cheekRatio = ratioAt(LANDMARKS[toHead].mouth - .04, LANDMARKS[fromHead].mouth - .04);
    const jawRatio = ratioAt(CHINS[toHead] - .07, CHINS[fromHead] - .07);
    const contourRatio = cheekRatio + (jawRatio - cheekRatio) * smooth(LANDMARKS[toHead].mouth, CHINS[toHead], fy);
    const scalpRatio = to.width / from.width;
    const blend = smooth(to.brow - .06, to.brow + .12, fy);
    const faceScale = scalpRatio * (1 - blend) + contourRatio * blend;
    // Keep the side hair attached to the ear root, rather than aligning this
    // area to cheek width (which differs independently between head shapes).
    const earRatio = ratioAt(LANDMARKS[toHead].eye + .035, LANDMARKS[fromHead].eye + .035);
    const earBlend = smooth(to.brow - .02, to.brow + .05, fy) * (1 - smooth(LANDMARKS[toHead].eye + .075, LANDMARKS[toHead].mouth, fy));
    const overallScale = Math.max(.78, Math.min(1.25, faceScale * (1 - earBlend) + earRatio * earBlend));
    const sourceRow = scalpRow(fromOutline, sy, fromOutline.crown + 24, fromTemple);
    const targetRow = scalpRow(toOutline, y, toOutline.crown + 24, toTemple);
    const outlineScale = Math.max(.78, Math.min(1.25, (targetRow.right - targetRow.left) / (sourceRow.right - sourceRow.left)));
    const scalpBlend = smooth(to.crown - .045, to.crown + .052, fy) * (1 - smooth(to.brow - .025, to.brow + .083, fy));
    const scale = overallScale + (outlineScale - overallScale) * scalpBlend;
    const overallLeft = SIZE * (to.centre - from.centre * overallScale);
    const outlineLeft = (targetRow.left + targetRow.right - (sourceRow.left + sourceRow.right) * outlineScale) / 2;
    const left = overallLeft + (outlineLeft - overallLeft) * scalpBlend;
    ctx.drawImage(overlay, 0, sy, SIZE, 1, left, y, SIZE * scale, 1);
  }
  const fittedPixels = ctx.getImageData(0, 0, SIZE, SIZE);
  attachHairToScalp(fittedPixels.data, SIZE, toOutline.rows, toOutline.crown, to.brow, LANDMARKS[toHead].eye);
  if (joinEars) closeHairEarSeam(fittedPixels.data, SIZE, LANDMARKS[toHead].eye);
  softenStrandEdges(fittedPixels.data, .38);
  // Keep tall styles within the frame by easing just the crown down to the
  // margin. The front hairline, temples and ears stay anchored to the face.
  // A tall bare head may already reach the normal margin. Never push hair
  // below the actual scalp merely to give it more padding in the frame.
  const margin = Math.min(14, Math.max(0, toOutline.crown - 3));
  let top = 0;
  for (; top < margin; top++) {
    const row = top * SIZE * 4;
    let covered = 0;
    for (let x = 0; x < SIZE; x++) if (fittedPixels.data[row + x * 4 + 3] > 45) covered++;
    if (covered >= 3) break;
  }
  if (top === 0) {
    for (let y = 0; y < 4; y++) for (let x = 0; x < SIZE; x++) {
      fittedPixels.data[(y * SIZE + x) * 4 + 3] *= (y + 1) / 5;
    }
  }
  ctx.putImageData(fittedPixels, 0, 0);
  const alignedHair = surface(), target = context(alignedHair);
  const crown = Math.round((to.brow - .10) * SIZE);
  const inset = margin - top;
  if (inset > 0) {
    target.drawImage(fitted, 0, 0, SIZE, crown, 0, inset, SIZE, crown - inset);
    target.drawImage(fitted, 0, crown, SIZE, SIZE - crown, 0, crown, SIZE, SIZE - crown);
  } else target.drawImage(fitted, 0, 0);
  const alignedPixels = target.getImageData(0, 0, SIZE, SIZE);
  fillCrownSeam(alignedPixels.data, toOutline);
  target.putImageData(alignedPixels, 0, 0);
  context(canvas).drawImage(alignedHair, 0, 0);
}

// Find where the ear first projects beyond the temple on each side of the
// finished head. A tilted head or a different ear shape can change either join.
function upperEar(outline: ReturnType<typeof scalpOutline>, side: keyof ScalpRow, brow: number, eye: number) {
  const direction = side === "left" ? -1 : 1;
  const temple = scalpRow(outline, brow, outline.crown, Math.floor(eye))[side];
  for (let y = Math.round(eye - SIZE * .035); y < eye + SIZE * .03; y++) {
    if ((outline.rows[y][side] - temple) * direction > SIZE * .012 &&
        (outline.rows[y + 1][side] - temple) * direction > SIZE * .012) {
      return { x: outline.rows[y - 2][side], y };
    }
  }
  return { x: temple, y: Math.round(eye) };
}

const clothContours = new WeakMap<HTMLCanvasElement, { upper: number; hem: number }[]>();
function clothContour(art: HTMLCanvasElement) {
  const cached = clothContours.get(art);
  if (cached) return cached;
  const { data } = context(art).getImageData(0, 0, art.width, art.height);
  const contour = Array.from({ length: art.width }, (_, x) => {
    let upper = 0, hem = art.height;
    while (upper < hem && data[(upper * art.width + x) * 4 + 3] < 64) upper++;
    while (hem > upper && data[((hem - 1) * art.width + x) * 4 + 3] < 64) hem--;
    return { upper: upper / art.height, hem: hem / art.height };
  });
  clothContours.set(art, contour);
  return contour;
}

// Bend the painted outer pleats down to the ears, then turn them inward
// around the temples. Both passes use intact strips of the original folds.
function fitDastaar(art: HTMLCanvasElement, width: number, height: number,
  joins: { x: number; y: number }[]) {
  const columns = surface(), vertical = context(columns);
  const half = width / 2;
  const mid = SIZE / 2;
  const contour = clothContour(art);
  for (let x = Math.floor(mid - half); x < mid + half; x++) {
    const offset = (x + .5 - mid) / half;
    const side = Math.abs(offset);
    const join = offset < 0 ? joins[0] : joins[1];
    const sourceX = (x - mid + half) * art.width / width;
    const column = contour[Math.max(0, Math.min(art.width - 1, Math.floor(sourceX + .5 * art.width / width)))];
    if (column.hem <= column.upper) continue;
    const edge = column.hem * height;
    const turn = smooth(.40, .94, side) * (1 - smooth(.94, 1, side));
    const drop = turn * (join.y + SIZE * .023 - edge);
    // Keep the crown at its natural height. Lengthen the lower diagonal folds.
    const seam = Math.round(height * Math.max(.35, column.upper));
    const sourceSeam = seam * art.height / height;
    vertical.drawImage(art, sourceX, 0, art.width / width, sourceSeam, x, 0, 1, seam);
    const stretch = 1 + drop / Math.max(1, edge - seam);
    vertical.drawImage(art, sourceX, sourceSeam, art.width / width, art.height - sourceSeam,
      x, seam, 1, (height - seam) * stretch);
  }

  const wrapped = surface(), ctx = context(wrapped);
  for (let i = 0; i < joins.length; i++) {
    const join = joins[i];
    const sign = i === 0 ? -1 : 1;
    // The last third of the fabric turns away from the viewer. Foreshorten
    // that part gradually, leaving the forehead crossing in place.
    const front = Math.round(half * .64);
    const innerX = sign < 0 ? mid - front : mid;
    ctx.drawImage(columns, innerX, 0, front, SIZE, innerX, 0, front, SIZE);
    for (let y = 0; y < join.y + height * .12; y++) {
      const turn = smooth(height * .38, join.y, y);
      const outer = half + ((Math.abs(join.x) + 2) / .94 - half) * turn;
      const startX = sign < 0 ? mid - half : mid + front;
      const destX = sign < 0 ? mid - outer : mid + front;
      ctx.drawImage(columns, startX, y, half - front, 1, destX, y, outer - front, 1);
    }
  }
  // Darken the folds as they turn away from the light at the temples.
  ctx.globalCompositeOperation = "source-atop";
  for (const join of joins) {
    const shade = ctx.createRadialGradient(mid + join.x, join.y, 0,
      mid + join.x, join.y, width * .24);
    shade.addColorStop(0, "rgba(8, 8, 19, .58)");
    shade.addColorStop(1, "rgba(8, 8, 19, 0)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, SIZE, SIZE);
  }
  return wrapped;
}

async function frameHeadwear(face: HTMLCanvasElement, head: number, atlas: "joora" | "dastaar", variation?: number) {
  const art = await cell(atlas, 0);
  const outline = scalpOutline(face);
  const eye = LANDMARKS[head].eye * SIZE;
  const brow = LANDMARKS[head].brow * SIZE;
  const temple = scalpRow(outline, brow - SIZE * .02, outline.crown, Math.floor(brow));
  const crown = scalpRow(outline, (outline.crown + brow) / 2, outline.crown, Math.floor(brow));
  const dastaar = atlas === "dastaar";
  const centre = (temple.left + temple.right) / 2;
  const templeWidth = temple.right - temple.left;
  const width = dastaar
    ? Math.max(templeWidth * 1.20, (crown.right - crown.left) * 1.32)
    : templeWidth + 2;
  const browClearance = brow - SIZE * .022;
  // The joora has a knot above its dome and a curved band below it.
  // A tall scalp needs more cloth vertically without widening the band.
  const height = dastaar ? width * art.height / art.width
    : Math.max(width * art.height / art.width, (browClearance - outline.crown) / .60);
  // The two low folds of the dastaar sit over the brows, well below its centre V.
  const top = dastaar
    ? Math.min(brow - SIZE * .038 - height, outline.crown - height * .14)
    : browClearance - height * .91;
  const shift = Math.max(0, Math.ceil(SIZE * .035 - top));
  const framed = surface();
  const ctx = context(framed);
  if (shift) ctx.drawImage(face, 0, 0, SIZE, 1, 0, 0, SIZE, shift);
  ctx.drawImage(face, 0, shift);
  const tilt = variation === undefined ? 0 : ((variation & 255) / 127.5 - 1) * .046;
  if (dastaar) {
    const ears = (["left", "right"] as const).map(side => upperEar(outline, side, brow, eye));
    const joins = ears.map(ear => {
      // Undo the head tilt so the join lands at the ear after drawing.
      const dx = ear.x - centre, dy = ear.y - eye;
      return { x: dx * Math.cos(tilt) + dy * Math.sin(tilt),
        y: -dx * Math.sin(tilt) + dy * Math.cos(tilt) + eye - top };
    });
    const cloth = surface(), paint = context(cloth);
    paint.translate(centre, shift + eye);
    paint.rotate(tilt);
    paint.drawImage(fitDastaar(art, width, height, joins), -SIZE / 2, top - eye);
    paint.resetTransform();

    // The cloth passes behind the upper rim. Use the visible ear silhouette
    // for the outer edge and a short curve for the rim facing the temple.
    paint.globalCompositeOperation = "destination-out";
    paint.filter = "blur(0.65px)";
    ears.forEach((ear, i) => {
      const sign = i === 0 ? -1 : 1;
      const last = Math.min(outline.rows.length - 1, ear.y + 16);
      paint.beginPath();
      const rim = outline.rows[ear.y][i === 0 ? "left" : "right"];
      paint.moveTo(rim, ear.y + shift);
      for (let y = ear.y; y <= last; y++) {
        const row = outline.rows[y];
        paint.lineTo(i === 0 ? row.left : row.right, y + shift);
      }
      paint.lineTo(ear.x - sign * 5, last + shift);
      paint.quadraticCurveTo(ear.x - sign * 5, ear.y + shift + 3, rim, ear.y + shift);
      paint.fill();
    });

    // Let the hem cast a short shadow only on the face beneath the fabric.
    ctx.save();
    ctx.beginPath();
    const first = Math.round((outline.crown + brow) / 2);
    const last = outline.rows.length - 1;
    for (let y = first; y <= last; y++) ctx.lineTo(outline.rows[y].left, y + shift);
    for (let y = last; y >= first; y--) ctx.lineTo(outline.rows[y].right, y + shift);
    ctx.clip();
    ctx.shadowColor = "rgba(42, 25, 23, .42)";
    ctx.shadowBlur = 2.5;
    ctx.shadowOffsetY = 1.7;
    ctx.drawImage(cloth, 0, 0);
    ctx.restore();
    ctx.drawImage(cloth, 0, 0);
  } else {
    ctx.translate(centre, shift + eye);
    ctx.rotate(tilt);
    ctx.drawImage(art, -width / 2, top - eye, width, height);
  }
  return framed;
}

async function paintHair(canvas: HTMLCanvasElement, head: number, index: number, hairColour: number, rootColour?: number) {
  // Cover the crown underneath the braided overlay on taller heads.
  if (index === 70) await paintHair(canvas, head, 1, hairColour || 2, rootColour);
  const artwork = hairArtwork(index);
  const sidePart = artwork.atlas === "hair" && artwork.cell === 2;
  const closeCut = index === 1 || (index >= 25 && index <= 27);
  const [art, base] = await Promise.all([cell(artwork.atlas, artwork.cell), cell("heads", artwork.cell)]);
  const overlay = surface(), pixels = context(art).getImageData(0, 0, SIZE, SIZE), original = context(base).getImageData(0, 0, SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const i = (y * SIZE + x) * 4, r = pixels.data[i], g = pixels.data[i + 1], b = pixels.data[i + 2];
    const darkening = (original.data[i] + original.data[i + 1] + original.data[i + 2] - r - g - b) / 3;
    const brow = LANDMARKS[artwork.cell].brow;
    const side = smooth(.17, .23, Math.abs(x / SIZE - .5));
    const bottom = brow - .005 + side * .09;
    let area = (1 - smooth(bottom - .018, bottom, y / SIZE)) * (1 - smooth(.34, .39, Math.abs(x / SIZE - .5)));
    if (artwork.atlas === "hairLong") {
      const sideDistance = Math.abs(x / SIZE - .5);
      // Preserve the real temple/sideburn strands above the ear; the old
      // fixed .22 cutout removed them and left an artificial bald gap.
      const temple = smooth(.29, .35, y / SIZE) * (1 - smooth(.49, .57, y / SIZE));
      const faceEdge = .22 - temple * .045 - smooth(.55, .78, y / SIZE) * .055;
      const longSides = smooth(faceEdge - .025, faceEdge, sideDistance) * (1 - smooth(.82, .88, y / SIZE));
      area = Math.max(area, longSides * (1 - smooth(.41, .46, sideDistance)));
    }
    // The Side part's warm painted highlights look like skin to the generic
    // mask. Keep those strands opaque on the crown, tapering at the hairline.
    const warmStrands = sidePart ? 1 - smooth(.18, .21, y / SIZE) : 0;
    const ink = hairOpacity(r, g, b, darkening, warmStrands);
    pixels.data[i + 3] = Math.round(255 * area * ink);
  }
  colourHair(pixels.data, hairColour, SIZE, rootColour);
  if (closeCut) softenStrandEdges(pixels.data, .3);
  context(overlay).putImageData(pixels, 0, 0);
  if (closeCut) await fitBuzzCut(canvas, overlay, art, artwork.cell, head);
  else await fitHairLayer(canvas, overlay, artwork.cell, head, artwork.atlas === "hairLong");
}

async function paintAccessory(canvas: HTMLCanvasElement, head: number, ears: number, accessory: number) {
  const { eye, width } = LANDMARKS[head];
  const earY = LOWER_FACE[head].ear - .007;
  const lobes = [.233, .767];
  if (accessory === 4 || accessory === 5) {
    const { data } = context(await cell("heads", head)).getImageData(0, 0, SIZE, SIZE);
    const row = Math.round(earY * SIZE) * SIZE * 4;
    for (const side of [-1, 1]) {
      const index = side < 0 ? 0 : 1;
      for (let step = 0; step < SIZE * .18; step++) {
        const x = Math.round(SIZE * (.5 + side * .32)) - side * step;
        const i = row + x * 4;
        if (skinWeight(data[i], data[i + 1], data[i + 2]) > .7) {
          const lobe = x / SIZE - side * .015;
          const centre = .5 + side * .255;
          const weight = regionWeight(lobe, earY, { x: centre, y: .49, rx: .07, ry: .12 });
          lobes[index] = centre + (lobe - centre) * (1 + (EAR_SCALES[ears] - 1) * weight);
          break;
        }
      }
    }
  }
  paintFaceAccessory(context(canvas), SIZE, accessory, {
    eye, faceWidth: width,
    ears: [{ x: lobes[0], y: earY }, { x: lobes[1], y: earY }],
  });
}

// Separate the brow in the original artwork coordinates. Removing it from
// the skin plate also keeps the eye swap from bringing back an old brow.
export function separateBrows(source: Uint8ClampedArray, head: number) {
  const landmark = LANDMARKS[head], edges = BROW_EDGES[head];
  const skin = new Uint8ClampedArray(source);
  const brow = new Uint8ClampedArray(source.length);
  const firstRow = Math.round((landmark.brow - .045) * SIZE);
  const lidRow = Math.floor(edges.lid * SIZE);

  for (let x = Math.ceil(.28 * SIZE); x < .72 * SIZE; x++) {
    const distance = Math.abs(x / SIZE - .5);
    const [inner, arch, tail] = x < SIZE / 2 ? edges.left : edges.right;
    const bottom = distance < .105
      ? inner + (arch - inner) * smooth(.033, .105, distance)
      : arch + (tail - arch) * smooth(.105, .171, distance);
    const temple = 1 - smooth(.077, .112, distance - .105 * landmark.width);
    const bridge = smooth(.022, .067, distance);
    const lidFeather = .008 + .015 * (1 - smooth(.054, .102, distance));
    const upper = (firstRow * SIZE + x) * 4;
    const lower = (lidRow * SIZE + x) * 4;
    // Follow the deeper shadow on the nose side of each eye socket.
    const shadowFloor = .68 + .14 * smooth(.045, .097, distance);
    const lowerSkin = [0, 1, 2].map(channel =>
      Math.max(source[upper + channel] * shadowFloor, Math.min(source[upper + channel] * 1.05, source[lower + channel])),
    );

    for (let y = firstRow + 1; y < lidRow; y++) {
      const i = (y * SIZE + x) * 4;
      const height = y / SIZE;
      const lit = (y - firstRow) / (lidRow - firstRow);
      const backing = lowerSkin.map((channel, c) => source[upper + c] + (channel - source[upper + c]) * lit);
      const originalLight = luminance(source[i], source[i + 1], source[i + 2]);
      const skinLight = luminance(backing[0], backing[1], backing[2]);
      const darkness = skinLight - originalLight;
      const boundary = temple * bridge * smooth(0, .009, height - firstRow / SIZE) *
        smooth(0, lidFeather, edges.lid - height);
      const clean = boundary * smooth(5, 20, darkness);
      if (!clean) continue;

      const coverage = Math.min(1, Math.max(0, darkness / Math.max(1, skinLight - 37)));
      // Clear the whole old brow, including painted shadow below its hairs.
      // Put back only the hair supported by the brow's traced lower edge.
      const strandEnd = Math.min(edges.lid - lidFeather * .45, bottom + .006);
      const strand = 1 - smooth(strandEnd - .008, strandEnd, height);
      const alpha = coverage * strand * clean;
      for (let channel = 0; channel < 3; channel++) {
        skin[i + channel] += clean * (backing[channel] - source[i + channel]);
        if (alpha > 0) brow[i + channel] = (source[i + channel] - backing[channel] * (1 - coverage)) / coverage;
      }
      brow[i + 3] = Math.round(255 * alpha);
    }
  }
  return { skin, brow };
}

const browCells = new Map<number, Promise<{ skin: HTMLCanvasElement; brow: ImageData }>>();

function browCell(head: number) {
  if (!browCells.has(head)) {
    browCells.set(head, cell("heads", head).then(source => {
      const separated = separateBrows(context(source).getImageData(0, 0, SIZE, SIZE).data, head);
      const skin = surface(), ctx = context(skin);
      const skinImage = ctx.createImageData(SIZE, SIZE), brow = ctx.createImageData(SIZE, SIZE);
      skinImage.data.set(separated.skin);
      brow.data.set(separated.brow);
      ctx.putImageData(skinImage, 0, 0);
      return { skin, brow };
    }).catch(error => {
      browCells.delete(head);
      throw error;
    }));
  }
  return browCells.get(head)!;
}

async function paintBrows(canvas: HTMLCanvasElement, head: number, donor: number, eyeStyle: number, colour: number) {
  const { brow } = await browCell(donor);
  const layer = surface(), layerContext = context(layer);
  const tinted = layerContext.createImageData(SIZE, SIZE);
  tinted.data.set(brow.data);
  colourHair(tinted.data, colour);
  // Fine brow hairs expose more of their natural root shadow than scalp hair.
  for (let i = 0; colour >= 9 && i < tinted.data.length; i += 4) {
    if (!tinted.data[i + 3]) continue;
    const shade = .70 + .20 * smooth(22, 85, brow.data[i]);
    for (let channel = 0; channel < 3; channel++) tinted.data[i + channel] *= shade;
  }
  layerContext.putImageData(tinted, 0, 0);

  const { donor: eyeDonor, opening, rise } = EYE_DESIGNS[eyeStyle];
  const from = LANDMARKS[donor], to = LANDMARKS[head], eyes = LANDMARKS[eyeDonor];
  const scaleX = to.width / from.width;
  const scaleY = eyeFeatureScale(from, to);
  const eyeScale = eyeFeatureScale(eyes, to) * opening;
  const donorLid = BROW_EDGES[eyeDonor].lid;
  const lid = Math.min(BROW_EDGES[head].lid, ...([0, 1] as const).map(side =>
    fittedPupilHeight(head, side) + (donorLid - PUPILS[eyeDonor][side][1]) * eyeScale - Math.abs(rise) * .045));
  const browEdge = Math.max(...BROW_EDGES[donor].left, ...BROW_EDGES[donor].right);
  // Keep the lowest brow hairs just above the selected upper eyelid.
  const shiftY = head >= 16 || donor >= 16
    ? Math.min(to.brow - from.brow * scaleY, lid - .012 - browEdge * scaleY)
    : lid - .008 - browEdge * scaleY;
  const ctx = context(canvas);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, SIZE, Math.floor(lid * SIZE));
  ctx.clip();
  // Stretch each brow towards the bridge from its own temple anchor.
  const browScale = scaleX * (head >= 16 || donor >= 16 || (donor === 6 && eyeStyle === 9) ? 1 : 1.135);
  for (const side of [-1, 1]) {
    const start = side < 0 ? 0 : SIZE / 2;
    const tail = SIZE * (.5 + side * .18 * from.width);
    const targetTail = SIZE / 2 + (tail - SIZE / 2) * scaleX;
    ctx.drawImage(layer, start, 0, SIZE / 2, SIZE,
      targetTail + (start - tail) * browScale, SIZE * shiftY, SIZE / 2 * browScale, SIZE * scaleY);
  }
  ctx.restore();
}

const beardMattes = new Map<number, Promise<Uint8ClampedArray>>();

async function paintBeard(canvas: HTMLCanvasElement, head: number, mouth: number, style: number, colour: number, ageing: FaceAgeProfile) {
  const donor = BEARD_DONORS[style];
  if (!beardMattes.has(donor)) {
    const load = Promise.all([cell("beard", donor), cell("heads", donor)]).then(([art, base]) => extractBeard(
      context(art).getImageData(0, 0, SIZE, SIZE).data,
      context(base).getImageData(0, 0, SIZE, SIZE).data,
      SIZE, donor, smooth,
    )).catch(error => {
      beardMattes.delete(donor);
      throw error;
    });
    beardMattes.set(donor, load);
  }
  const [matte, target] = await Promise.all([beardMattes.get(donor)!, cell("heads", head)]);
  const lipWidth = LOWER_FACE[mouth].lipWidth * LANDMARKS[head].width / LANDMARKS[mouth].width;
  const pixels = fitBeard(matte, context(target).getImageData(0, 0, SIZE, SIZE).data, SIZE, donor, head, style, smooth, lipWidth);
  if (colour > 0) {
    const swatch = HAIR_COLOURS[colour];
    const rgb = [1, 3, 5].map(start => parseInt(swatch.slice(start, start + 2), 16));
    for (let i = 0; i < pixels.length; i += 4) {
      if (!pixels[i + 3]) continue;
      // Reuse the painted strand intensity directly so darker swatches keep
      // their highlights even when dense hair is fully opaque.
      const greyMix = colour === 16 ? .38 + .62 * smooth(35, 62, pixels[i]) : 1;
      const roots = colour >= 9 ? .68 + .27 * smooth(26, 72, pixels[i]) : 1;
      const shade = Math.min(1.16, pixels[i] / BEARD_BASE_COLOUR[0]) * greyMix * roots;
      for (let channel = 0; channel < 3; channel++) pixels[i + channel] = rgb[channel] * shade;
    }
  }
  if (colour < 16 || colour >= 20) silverHair(pixels, SIZE, ageing, true, "short");
  softenStrandEdges(pixels, donor === 1 ? .68 : .52);
  const overlay = surface(), overlayContext = context(overlay);
  const image = overlayContext.createImageData(SIZE, SIZE);
  image.data.set(pixels);
  overlayContext.putImageData(image, 0, 0);
  context(canvas).drawImage(overlay, 0, 0);
}

function shapePortrait(canvas: HTMLCanvasElement, shape: HeadShape, variation?: number) {
  const { forehead = 0, cheek = 0, cheekInset = 0, jaw = 0, chin = 0, crownDrop = 0, chinDrop = 0 } = shape;
  const { jawCorner = .076, chinTip = 0 } = shape;
  if (!forehead && !cheek && !cheekInset && !jaw && !chin && !crownDrop && !chinDrop && !chinTip && variation === undefined) return canvas;

  const face = LOWER_FACE[shape.base];
  const eye = LANDMARKS[shape.base].eye;
  const varied = (shift: number) => variation === undefined ? 0 : ((variation >>> shift) & 255) / 127.5 - 1;
  const tilt = varied(0) * .018;
  const eyeSpacing = varied(8) * .008;
  const mouthCornerLift = varied(16) * .005;
  const cheekShape = varied(24) * .006;
  const source = context(canvas).getImageData(0, 0, SIZE, SIZE).data;
  const result = surface(), ctx = context(result);
  const output = ctx.createImageData(SIZE, SIZE);

  for (let y = 0; y < SIZE; y++) {
    const height = y / SIZE;
    const lengthWeight = smooth(face.lip + .015, face.chin - .012, height) *
      (1 - smooth(face.chin + .007, .958, height));
    const crownWeight = smooth(0, .065, height) * (1 - smooth(.145, .285, height));
    const sourceHeight = height - crownDrop * crownWeight - chinDrop * lengthWeight;
    const upperWidth = forehead + (cheek + cheekShape - forehead) * smooth(.21, .48, sourceHeight);
    const jawWidth = upperWidth + (jaw - upperWidth) * smooth(.54, face.chin - .052, sourceHeight);
    const chinBlend = smooth(face.chin - jawCorner, face.chin + .008, sourceHeight);
    const lowerCheek = smooth(.46, face.lip - .055, sourceHeight) * (1 - smooth(face.lip, face.chin - .035, sourceHeight));
    const width = (jawWidth - cheekInset * lowerCheek + (chin - jawWidth) * chinBlend) *
      (1 - smooth(face.chin + .018, .94, sourceHeight));
    // Pin the eyes, nose, lips and the edge of the portrait. The adjustment
    // moves the sides of the head, with more room to shape the chin below.
    const inner = .127 - .078 * smooth(face.lip + .018, face.chin - .001, sourceHeight);
    const outer = inner + .126 - .035 * chinBlend;
    const poseWeight = tilt * (1 - smooth(.76, .95, sourceHeight));
    const eyeBand = eyeSpacing * (1 - smooth(.028, .074, Math.abs(sourceHeight - eye + .015)));
    const mouthBand = mouthCornerLift * (1 - smooth(.012, .060, Math.abs(sourceHeight - face.lip)));
    for (let x = 0; x < SIZE; x++) {
      const offset = x / SIZE - face.centre;
      const distance = Math.abs(offset);
      const side = smooth(inner, outer, distance) * (1 - smooth(.29, .47, distance));
      const roll = poseWeight * (1 - smooth(.28, .47, distance));
      const spacing = eyeBand * Math.sign(offset) * smooth(.018, .086, distance) * (1 - smooth(.123, .209, distance));
      const smile = mouthBand * smooth(.019, .065, distance) * (1 - smooth(.073, .132, distance));
      const max = SIZE - 1;
      const sourceX = Math.max(0, Math.min(max, x + SIZE * (roll * (sourceHeight - .66) - spacing - Math.sign(offset) * width * side)));
      const tip = chinTip ? chinTip * lengthWeight * (1 - smooth(.018, .135, distance)) : 0;
      const sourceY = Math.max(0, Math.min(max, SIZE * (sourceHeight - roll * offset + smile - tip)));
      const topRow = Math.floor(sourceY);
      const bottomRow = Math.min(topRow + 1, max);
      const vertical = sourceY - topRow;
      const leftColumn = Math.floor(sourceX);
      const rightColumn = Math.min(leftColumn + 1, max);
      const horizontal = sourceX - leftColumn;
      const topLeft = (topRow * SIZE + leftColumn) * 4, topRight = (topRow * SIZE + rightColumn) * 4;
      const bottomLeft = (bottomRow * SIZE + leftColumn) * 4, bottomRight = (bottomRow * SIZE + rightColumn) * 4;
      const destination = (y * SIZE + x) * 4;
      for (let channel = 0; channel < 4; channel++) {
        const top = source[topLeft + channel] * (1 - horizontal) + source[topRight + channel] * horizontal;
        const bottom = source[bottomLeft + channel] * (1 - horizontal) + source[bottomRight + channel] * horizontal;
        output.data[destination + channel] = top * (1 - vertical) + bottom * vertical;
      }
    }
  }
  ctx.putImageData(output, 0, 0);
  return result;
}

async function paintAgeingHair(canvas: HTMLCanvasElement, head: number, hair: number, recipe: FaceRecipe, ageing: FaceAgeProfile) {
  const style = FACE_OPTIONS.hair[hair];
  const covered = /fringe|forward|bangs|curtain/i.test(style);
  const texture = /curl|coil|afro|twist|locs|waves/i.test(style) ? "curl"
    : /buzz|fade|crew|caesar|crop/i.test(style) ? "short" : "straight";
  const recession = ageing.recession * (covered ? .16 : texture === "curl" ? .7 : 1);
  const layer = surface();
  await paintHair(layer, head, hair, recipe.hairColour, recipe.rootColour);
  if ((recipe.hairColour < 16 || recipe.hairColour >= 20) && ageing.scalpGrey) {
    const ctx = context(layer), ink = ctx.getImageData(0, 0, SIZE, SIZE);
    silverHair(ink.data, SIZE, ageing, false, texture);
    ctx.putImageData(ink, 0, 0);
  }
  const target = context(canvas);
  if (recession * SIZE < .35) {
    target.drawImage(layer, 0, 0);
    return;
  }
  // Move the front edge while pinning the crown and the lower sideburns.
  const top = Math.round(SIZE * .125), line = Math.round(SIZE * (LANDMARKS[head].brow - .065));
  const bottom = Math.round(SIZE * (LANDMARKS[head].eye + .027));
  target.drawImage(layer, 0, 0, SIZE, top, 0, 0, SIZE, top);
  target.drawImage(layer, 0, bottom, SIZE, SIZE - bottom, 0, bottom, SIZE, SIZE - bottom);
  for (let x = 0; x < SIZE; x++) {
    const offset = x / SIZE - .5, distance = Math.abs(offset);
    const corners = Math.exp(-(((distance - ageing.corner) / ageing.span) ** 2));
    const acrossFront = Math.exp(-((distance / .20) ** 4));
    const lift = SIZE * recession * (1 + Math.sign(offset) * ageing.recessionBias) *
      (corners * (1 - .65 * ageing.frontRecession) + acrossFront * .65 * ageing.frontRecession);
    const raised = line - lift;
    target.drawImage(layer, x, top, 1, line - top, x, top, 1, raised - top);
    target.drawImage(layer, x, line, 1, bottom - line, x, raised, 1, bottom - raised);
  }
}

export async function composeFace(recipe: FaceRecipe, age = PORTRAIT_REFERENCE_AGE, identity = String(recipe.variation ?? recipe.head)): Promise<HTMLCanvasElement> {
  const ageing = faceAgeProfile(age, identity);
  const { young, older } = ageing;
  const base = HEAD_SHAPES[recipe.head];
  const shape = young || older ? {
    ...base,
    chinDrop: (base.chinDrop ?? 0) - .002 * young,
    chin: (base.chin ?? 0) - .006 * young + .003 * older,
    cheek: (base.cheek ?? 0) + .010 * young,
    jaw: (base.jaw ?? 0) - .012 * young,
    cheekInset: (base.cheekInset ?? 0) * (1 - young * .55) + .006 * older,
  } : base;
  const head = shape.base;
  const result = surface();
  context(result).drawImage((await browCell(head)).skin, 0, 0);
  for (const [key, feature] of [["eyes", "eye"], ["nose", "nose"], ["mouth", "mouth"]] as const) await paintFeature(result, head, recipe[key], feature);
  const skin = context(result).getImageData(0, 0, SIZE, SIZE);
  tintSkin(skin.data, recipe.skin, recipe.skinTone);
  if (young || older) ageFacialSkin(skin, head, ageing);
  context(result).putImageData(skin, 0, 0);
  await paintBrows(result, head, featureDonor(recipe.brows), recipe.eyes, facialHairColour(recipe, "browColour"));
  const beard = currentBeard(recipe.beard);
  if (beard > 0) await paintBeard(result, head, featureDonor(recipe.mouth), beard, facialHairColour(recipe, "beardColour"), ageing);
  const hair = recipe.hair === RETIRED_SHORT_BANTU_KNOTS ? SHORT_BANTU_KNOTS_REPLACEMENT : recipe.hair;
  const headwear = recipe.accessory === SIKH_TURBAN ? "dastaar" : hair === JOORA ? "joora" : undefined;
  if (hair !== 8 && !headwear) {
    if (ageing.recession || ageing.scalpGrey) await paintAgeingHair(result, head, hair, recipe, ageing);
    else await paintHair(result, head, hair, recipe.hairColour, recipe.rootColour);
  }
  // Warp the ear and adjoining hair together so wide/close-set ears do not
  // pull away from sideburns. Average ears are an identity transformation.
  shapeEars(result, recipe.ears);
  if (recipe.accessory !== SIKH_TURBAN && recipe.accessory > 0 && recipe.accessory !== RETIRED_SPORTS_HEADBAND) {
    await paintAccessory(result, head, recipe.ears, recipe.accessory);
  }
  const shaped = shapePortrait(result, shape, recipe.variation);
  return headwear ? frameHeadwear(shaped, head, headwear, recipe.variation) : shaped;
}

function ageFacialSkin(skin: ImageData, head: number, { young, older, seed, eyeLines, smileLines }: FaceAgeProfile) {
  const original = skin.data.slice();
  const { eye, nose, brow } = LANDMARKS[head];
  const { lip, centre } = LOWER_FACE[head];
  const variation = ((seed >>> 0) % 71) / 70;
  const gaussian = (distance: number) => Math.exp(-(distance ** 2));

  for (let y = 60; y < 300; y++) for (let x = 70; x < 315; x++) {
    const fx = x / SIZE, fy = y / SIZE, dx = Math.abs(fx - centre), i = (y * SIZE + x) * 4;
    const warmth = (original[i] - original[i + 2]) / Math.max(20, original[i]);
    const mask = smooth(.75, .95, warmth * 5) * (1 - smooth(.188, .225, dx));
    if (!mask) continue;

    const outer = dx - .155, eyeOffset = (dx - .105) / .076;
    const lid = fy - eye - .046 + .021 * eyeOffset ** 2;
    const socket = gaussian(eyeOffset * 1.05) * gaussian(lid / .018);
    const crease = gaussian(eyeOffset * 1.15) * gaussian(lid / .0035);
    const mouthProgress = (fy - nose + .008) / (lip - nose + .025);
    const smile = dx - (.063 + .052 * mouthProgress - .014 * mouthProgress ** 2);
    const fold = smooth(-.1, .23, mouthProgress) * (1 - smooth(.75, 1.19, mouthProgress)) *
      (.65 * gaussian(smile / .010) + .35 * gaussian(smile / .0038));
    const corner = smooth(-.005, .008, outer) * (1 - smooth(.019, .048, outer));
    const fan = corner * (gaussian((fy - eye - .005 - outer * .28) / .0028) +
      .62 * gaussian((fy - eye - .016 - outer * .57) / .0032));
    const forehead = (1 - smooth(.06, .17, dx)) *
      gaussian((fy - brow + .087 - .45 * dx ** 2 - .004 * Math.sin(fx * 30 + variation)) / .004);
    const cheek = gaussian((dx - .147) / .054) * gaussian((fy - lip + .044) / .054);
    const chinFold = gaussian(dx / .059) * gaussian((fy - lip - .060 + .95 * dx ** 2) / .009);
    const ageShade = eyeLines * (.090 * socket + .078 * crease + .068 * fan) +
      smileLines * (.120 * fold + .042 * chinFold) + .035 * forehead + .038 * cheek;
    const soft = gaussian((fy - eye - .055) / .044) * gaussian(eyeOffset) + .6 * cheek;
    const texture = (young * .65 - older * .55) * Math.min(1, soft + fold + forehead);
    for (let channel = 0; channel < 3; channel++) {
      const p = i + channel;
      const value = original[p];
      const nearby = (original[p - 8] + original[p + 8] + original[p - SIZE * 8] + original[p + SIZE * 8]) / 4;
      skin.data[p] = value + mask * (value * (young * .067 * soft - older * ageShade) + (nearby - value) * texture);
    }
  }
}
