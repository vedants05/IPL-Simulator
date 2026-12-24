// Measurements refer to the clean-shaven artwork cells. The lip centre
// and corners stay aligned independently of the width or length of the jaw.
export const LOWER_FACE = [
  { centre: .502, lip: .623, lipWidth: .087, jawWidth: .213, chin: .785, jawCorner: .634, curve: 3.5, ear: .567 },
  { centre: .500, lip: .612, lipWidth: .095, jawWidth: .233, chin: .810, jawCorner: .644, curve: 3.7, ear: .591 },
  { centre: .504, lip: .607, lipWidth: .093, jawWidth: .222, chin: .794, jawCorner: .650, curve: 4.5, ear: .563 },
  { centre: .507, lip: .622, lipWidth: .085, jawWidth: .204, chin: .795, jawCorner: .650, curve: 3.6, ear: .560 },
  { centre: .502, lip: .622, lipWidth: .085, jawWidth: .213, chin: .786, jawCorner: .624, curve: 2.8, ear: .551 },
  { centre: .504, lip: .623, lipWidth: .087, jawWidth: .205, chin: .788, jawCorner: .630, curve: 3.4, ear: .551 },
  { centre: .503, lip: .616, lipWidth: .106, jawWidth: .238, chin: .812, jawCorner: .677, curve: 4.4, ear: .580 },
  { centre: .501, lip: .619, lipWidth: .087, jawWidth: .222, chin: .800, jawCorner: .647, curve: 3.6, ear: .570 },
  { centre: 0.501, lip: 0.626, lipWidth: 0.086, jawWidth: 0.204, chin: 0.792, jawCorner: 0.63, curve: 3, ear: 0.566 },
  { centre: 0.502, lip: 0.617, lipWidth: 0.095, jawWidth: 0.218, chin: 0.798, jawCorner: 0.643, curve: 3.4, ear: 0.586 },
  { centre: 0.505, lip: 0.605, lipWidth: 0.094, jawWidth: 0.229, chin: 0.794, jawCorner: 0.667, curve: 4.5, ear: 0.563 },
  { centre: 0.507, lip: 0.622, lipWidth: 0.085, jawWidth: 0.205, chin: 0.789, jawCorner: 0.647, curve: 3.6, ear: 0.56 },
  { centre: 0.501, lip: 0.624, lipWidth: 0.085, jawWidth: 0.197, chin: 0.792, jawCorner: 0.623, curve: 2.8, ear: 0.553 },
  { centre: 0.505, lip: 0.624, lipWidth: 0.089, jawWidth: 0.211, chin: 0.789, jawCorner: 0.646, curve: 3.7, ear: 0.565 },
  { centre: 0.504, lip: 0.618, lipWidth: 0.109, jawWidth: 0.25, chin: 0.815, jawCorner: 0.678, curve: 4.4, ear: 0.58 },
  { centre: 0.501, lip: 0.619, lipWidth: 0.088, jawWidth: 0.216, chin: 0.799, jawCorner: 0.644, curve: 3.6, ear: 0.571 },
  { centre: .504, lip: 0.593, lipWidth: 0.105, jawWidth: 0.208, chin: 0.768, jawCorner: 0.618, curve: 3.5, ear: 0.55 },
  { centre: .504, lip: 0.584, lipWidth: 0.1, jawWidth: 0.233, chin: 0.775, jawCorner: 0.625, curve: 3.5, ear: 0.57 },
  { centre: .504, lip: 0.601, lipWidth: 0.097, jawWidth: 0.199, chin: 0.77, jawCorner: 0.620, curve: 3.5, ear: 0.55 },
  { centre: .504, lip: 0.59, lipWidth: 0.092, jawWidth: 0.202, chin: 0.76, jawCorner: 0.610, curve: 3.5, ear: 0.56 },
  { centre: .504, lip: 0.6, lipWidth: 0.094, jawWidth: 0.211, chin: 0.772, jawCorner: 0.622, curve: 3.5, ear: 0.565 },
  { centre: .504, lip: 0.592, lipWidth: 0.092, jawWidth: 0.195, chin: 0.76, jawCorner: 0.610, curve: 3.5, ear: 0.55 },
  { centre: .504, lip: 0.601, lipWidth: 0.093, jawWidth: 0.216, chin: 0.769, jawCorner: 0.619, curve: 3.5, ear: 0.55 },
  { centre: .504, lip: 0.611, lipWidth: 0.102, jawWidth: 0.218, chin: 0.784, jawCorner: 0.634, curve: 3.5, ear: 0.57 },
  { centre: .504, lip: 0.617, lipWidth: 0.082, jawWidth: 0.204, chin: 0.776, jawCorner: 0.626, curve: 3.5, ear: 0.56 },
  { centre: .504, lip: 0.598, lipWidth: 0.09, jawWidth: 0.217, chin: 0.775, jawCorner: 0.625, curve: 3.5, ear: 0.56 },
  { centre: .504, lip: 0.597, lipWidth: 0.09, jawWidth: 0.226, chin: 0.78, jawCorner: 0.630, curve: 3.5, ear: 0.56 },
  { centre: .504, lip: 0.617, lipWidth: 0.082, jawWidth: 0.199, chin: 0.774, jawCorner: 0.624, curve: 3.5, ear: 0.56 },
  { centre: .504, lip: 0.607, lipWidth: 0.084, jawWidth: 0.2, chin: 0.766, jawCorner: 0.616, curve: 3.5, ear: 0.54 },
  { centre: .504, lip: 0.6, lipWidth: 0.092, jawWidth: 0.218, chin: 0.778, jawCorner: 0.628, curve: 3.5, ear: 0.56 },
  { centre: .504, lip: 0.6, lipWidth: 0.094, jawWidth: 0.229, chin: 0.782, jawCorner: 0.632, curve: 3.5, ear: 0.57 },
  { centre: .504, lip: 0.603, lipWidth: 0.086, jawWidth: 0.209, chin: 0.765, jawCorner: 0.615, curve: 3.5, ear: 0.55 },
];

type LowerFace = (typeof LOWER_FACE)[number];
type Feather = (low: number, high: number, value: number) => number;

export const BEARD_DONORS = [0, 1, 2, 3, 4, 5, 6, 7, 1, 3, 3, 4, 4, 5, 3, 3] as const;
export const BEARD_BASE_COLOUR = [49, 38, 31] as const;

function jawAt(face: LowerFace, x: number) {
  const across = Math.min(1, Math.abs(x - face.centre) / face.jawWidth);
  return face.chin - (face.chin - face.jawCorner) * Math.pow(across, face.curve);
}

function lipGuard(face: LowerFace, x: number, y: number, feather: Feather) {
  const distance = Math.hypot((x - face.centre) / (face.lipWidth * 1.03), (y - face.lip - .006) / .029);
  return feather(.80, 1.13, distance);
}

function beardBounds(donor: number, face: LowerFace, x: number, y: number, feather: Feather) {
  const across = Math.abs(x - face.centre);
  if (donor === 4) return (1 - feather(.12, .136, across)) * (1 - feather(face.lip + .013, face.lip + .025, y));
  if (donor === 5) return 1 - feather(.12, .139, across);
  if (donor === 7) return (1 - feather(.050, .061, across)) * feather(face.lip + .032, face.lip + .043, y);
  const jaw = jawAt(face, x);
  const margin = donor === 3 ? .039 : .019;
  // The upper envelope rises into the sideburns at the ear. A flat image
  // crop across the cheeks cuts through hairs at different heights.
  const upperFit = feather(.48, .94, across / face.jawWidth);
  const upperEdge = face.lip - .073 + (face.ear - .085 - (face.lip - .073)) * upperFit;
  const upper = feather(upperEdge, upperEdge + .024, y);
  return upper * (1 - feather(face.jawWidth, face.jawWidth + .019, across)) *
    (1 - feather(jaw + margin * .58, jaw + margin, y));
}

// Compare registered atlas cells to recover strands. The artwork includes
// skin and neck shadows, so an unrestricted image difference produces halos.
export function extractBeard(art: Uint8ClampedArray, base: Uint8ClampedArray, size: number, donor: number, feather: Feather) {
  const face = LOWER_FACE[donor];
  const pixels = new Uint8ClampedArray(art.length);
  const difference = new Float32Array(size * size);
  for (let p = 0, i = 0; p < difference.length; p++, i += 4) {
    difference[p] = (base[i] + base[i + 1] + base[i + 2] - art[i] - art[i + 1] - art[i + 2]) / 3;
  }
  for (let y = Math.ceil(size * .45); y < size * .87; y++) for (let x = Math.ceil(size * .21); x < size * .79; x++) {
    const fx = x / size, fy = y / size;
    const bounds = beardBounds(donor, face, fx, fy, feather) * lipGuard(face, fx, fy, feather);
    if (!bounds) continue;
    const p = y * size + x, i = p * 4;
    const darkening = difference[p];
    const baseLight = (base[i] + base[i + 1] + base[i + 2]) / 3;
    const artLight = (art[i] + art[i + 1] + art[i + 2]) / 3;
    const onSkin = base[i] - base[i + 2] >= 25;
    const hairOverSilhouette = donor === 3 && art[i] - art[i + 2] >= 9 && artLight < 86;
    // Permit actual hairs over the silhouette, while removing the donor's
    // plain backing. Dense strand highlights belong in RGB, not in opacity.
    const neutralBacking = art[i] - art[i + 2] < 9 && artLight > 66;
    if (neutralBacking || (!onSkin && !hairOverSilhouette) || darkening < 7) continue;
    const contrast = darkening / Math.max(1, baseLight - 26);
    const dense = donor === 3 || donor === 4 || donor === 5;
    let alpha = feather(.12, dense ? .60 : .72, contrast);
    if (donor === 1) {
      // Stubble is made of fine detail. Subtract broad lighting changes before
      // recolouring so pale stubble doesn't turn the whole cheek grey.
      const local = (difference[p - 3] + difference[p + 3] + difference[p - 3 * size] + difference[p + 3 * size]) / 4;
      alpha = Math.min(.54, Math.max(0, darkening - local - 2) / 55) * feather(8, 18, darkening);
    }
    const shade = Math.max(.69, Math.min(1.32, 1 + (artLight - 45) / 119));
    for (let channel = 0; channel < 3; channel++) pixels[i + channel] = BEARD_BASE_COLOUR[channel] * shade;
    pixels[i + 3] = Math.round(255 * alpha * bounds);
  }
  return pixels;
}

function styleMask(style: number, across: number, y: number, jaw: number, lip: number, feather: Feather) {
  switch (style) {
    case 9: { // Rise from the corner of the mouth towards the sideburns.
      const cheekLine = lip + .005 - .066 * feather(.33, .94, across);
      const cheeks = feather(cheekLine - .009, cheekLine + .014, y);
      const moustache = (1 - feather(.40, .61, across)) * (1 - feather(lip + .002, lip + .019, y));
      return Math.max(cheeks, moustache) * (1 - feather(jaw + .001, jaw + .018, y));
    }
    case 13: { // Keep the tip and jaw sweep detached from the moustache.
      const moustache = 1 - feather(lip - .012, lip + .002, y);
      const chin = feather(lip + .032 + across * .034, lip + .051 + across * .034, y);
      return Math.max(moustache, chin);
    }
    case 14: { // Balbo: an isolated moustache and a beard with shaved cheeks.
      const moustache = (1 - feather(.52, .57, across)) * (1 - feather(lip - .007, lip + .003, y));
      const cheekLine = lip + .029 + .056 * across ** 1.9;
      const chin = feather(cheekLine - .004, cheekLine + .016, y) * (1 - feather(.80, .95, across));
      return Math.max(moustache, chin);
    }
    case 15: {
      const tip = lip + .002 - .25 * (across - .91) ** 2;
      const innerEdge = .73 + .03 * feather(lip - .060, lip, y);
      return feather(innerEdge, innerEdge + .065, across) * (1 - feather(tip, tip + .014, y));
    }
    default:
      return 1;
  }
}

// Resample with premultiplied colour to preserve fine strands at the edge when
// the layer is shortened or stretched over a different jaw.
function sampleBeard(matte: Uint8ClampedArray, size: number, x: number, y: number, output: Uint8ClampedArray, index: number) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const dx = x - ix, dy = y - iy;
  const top = (iy * size + ix) * 4, bottom = top + size * 4;
  const nw = matte[top + 3] * (1 - dx) * (1 - dy), ne = matte[top + 7] * dx * (1 - dy);
  const sw = matte[bottom + 3] * (1 - dx) * dy, se = matte[bottom + 7] * dx * dy;
  const alpha = nw + ne + sw + se;
  if (alpha > 0) for (let channel = 0; channel < 3; channel++) {
    output[index + channel] = (nw * matte[top + channel] + ne * matte[top + 4 + channel] +
      sw * matte[bottom + channel] + se * matte[bottom + 4 + channel]) / alpha;
  }
  return alpha;
}

export function fitBeard(matte: Uint8ClampedArray, headPixels: Uint8ClampedArray, size: number, donor: number, head: number, style: number, feather: Feather, lipWidth = LOWER_FACE[head].lipWidth) {
  const from = LOWER_FACE[donor], to = LOWER_FACE[head];
  const lip = { ...to, lipWidth };
  const output = new Uint8ClampedArray(matte.length);
  for (let x = Math.ceil(.20 * size); x < .80 * size; x++) {
    const offset = x / size - to.centre;
    const width = style === 11 ? 1.13 : 1;
    const distance = Math.abs(offset) / width;
    // Interpolate from the lips to the jaw, so a broad jaw does not also
    // stretch a moustache or a small tuft beneath the mouth.
    const lipScale = from.lipWidth / lipWidth;
    const outerScale = (from.jawWidth - from.lipWidth) / (to.jawWidth - lipWidth);
    const sourceDistance = distance <= lipWidth
      ? distance * lipScale
      : from.lipWidth + (distance - lipWidth) * outerScale;
    const sourceX = from.centre + Math.sign(offset) * sourceDistance;
    const across = distance / to.jawWidth;
    const toJaw = jawAt(to, x / size);
    const fromJaw = jawAt(from, sourceX);
    const extraLength = style === 10 ? .036 * (1 - feather(.14, .65, across)) : 0;
    const cheekWeight = feather(.46, .97, across);
    const earScale = (from.lip - from.ear + .037) / (to.lip - to.ear + .037);
    const aboveLipScale = style === 12 ? 2.5 : 1 + (earScale - 1) * cheekWeight;
    const belowLipScale = Math.max(.035, fromJaw - from.lip) / Math.max(.035, toJaw + extraLength - to.lip);
    for (let y = Math.ceil(.44 * size); y < .90 * size; y++) {
      const fy = y / size, relativeY = fy - to.lip;
      const lipOffset = style === 12 ? .024 : 0;
      const sourceY = from.lip + (relativeY + lipOffset) * (relativeY < 0 ? aboveLipScale : belowLipScale);
      if (sourceX < 0 || sourceX * size >= size - 1 || sourceY < 0 || sourceY * size >= size - 1) continue;
      const i = (y * size + x) * 4;
      // Anchor outer hairs to the actual cheek rather than permit donor
      // sideburns to hang in the background beside a narrower face.
      const cheekCoverage = feather(10, 32, headPixels[i] - headPixels[i + 2]);
      const lobe = (1 - feather(to.ear - .012, to.ear + .025, fy)) *
        feather(to.jawWidth - .029, to.jawWidth - .009, Math.abs(offset));
      const attachment = (1 - lobe) * (1 - (1 - cheekCoverage) * feather(.62, .93, across));
      const mask = styleMask(style, across, fy, toJaw, to.lip, feather) *
        lipGuard(lip, x / size, fy, feather) * attachment;
      if (mask === 0) continue;
      const alpha = sampleBeard(matte, size, sourceX * size, sourceY * size, output, i);
      output[i + 3] = Math.round(Math.min(255, alpha * (style === 8 ? 1.8 : 1)) * mask);
    }
  }
  return output;
}
