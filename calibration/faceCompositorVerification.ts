import assert from "node:assert/strict";
import { attachHairToScalp, closeHairEarSeam, hairOpacity, skinWeight, tintSkin, colourHair, separateBrows, hairArtwork, FACE_ATLASES, smooth } from "../lib/logic/faceCompositor";
import { extractBeard } from "../lib/logic/faceBeardLayer";
import { FACE_OPTIONS, HAIR_COLOURS } from "../lib/logic/regenFace";
import { skinToneRgb } from "../lib/logic/faceSkinTone";
import { existsSync } from "node:fs";

// The skin control must leave neutral backgrounds, clothing, hair and whites
// unchanged, including opacity. Run against both ends of the tone range.
const protectedPixels = new Uint8ClampedArray([130, 130, 130, 255, 35, 37, 40, 255, 25, 20, 17, 255, 245, 242, 240, 255]);
for (let tone = 0; tone < FACE_OPTIONS.skin.length; tone++) {
  const copy = new Uint8ClampedArray(protectedPixels);
  tintSkin(copy, tone);
  assert.deepEqual(copy, protectedPixels);
}
assert.equal(skinWeight(183, 128, 86), 1);
const skin = new Uint8ClampedArray([183, 128, 86, 255]);
const fair = new Uint8ClampedArray(skin), dark = new Uint8ClampedArray(skin);
tintSkin(fair, 0); tintSkin(dark, 9);
assert.ok(fair[0] > skin[0]); assert.ok(dark[0] < skin[0]);
assert.equal(fair[3], 255); assert.equal(dark[3], 255);
const unchanged = new Uint8ClampedArray(skin); tintSkin(unchanged, 4);
assert.deepEqual(unchanged, skin);
for (const undertone of [-100, 0, 100]) {
  const light = new Uint8ClampedArray(skin), medium = new Uint8ClampedArray(skin), deep = new Uint8ClampedArray(skin);
  tintSkin(light, 4, { depth: 10, undertone });
  tintSkin(medium, 4, { depth: 50.5, undertone });
  tintSkin(deep, 4, { depth: 90, undertone });
  assert.ok(light[1] > medium[1] && medium[1] > deep[1]);
  const protectedCopy = new Uint8ClampedArray(protectedPixels);
  tintSkin(protectedCopy, 4, { depth: 90, undertone });
  assert.deepEqual(protectedCopy, protectedPixels);
}
const start = skinToneRgb({ depth: 41, undertone: 0 });
const middle = skinToneRgb({ depth: 41.5, undertone: 0 });
const end = skinToneRgb({ depth: 42, undertone: 0 });
assert.ok(start[1] > middle[1] && middle[1] > end[1]);
console.log("Skin-only colour changes preserve background, clothing, dark hair, whites and opacity.");
for (let hair = 0; hair < FACE_OPTIONS.hair.length; hair++) {
  const art = hairArtwork(hair);
  assert.ok(art.cell >= 0 && art.cell < 8);
  assert.ok(existsSync(`public/images/regen-faces/${FACE_ATLASES[art.atlas]}`));
}
assert.equal(FACE_OPTIONS.hair[8], "Bald");
assert.equal(HAIR_COLOURS.length, FACE_OPTIONS.hairColour.length);
for (let colour = 1; colour < HAIR_COLOURS.length; colour++) {
  const pixels = new Uint8ClampedArray([20, 18, 15, 255, 75, 70, 65, 128, 100, 100, 100, 0]);
  colourHair(pixels, colour);
  assert.ok(pixels[4] > pixels[0], "Hair highlights must remain brighter than shadows");
  assert.deepEqual([pixels[3], pixels[7], pixels[11]], [255, 128, 0]);
  assert.deepEqual(Array.from(pixels.slice(8)), [100, 100, 100, 0], "Transparent pixels must not acquire a colour backing");
}
console.log("All hairstyle assets resolve; hair colours retain texture and alpha.");

// Identical dense hair must not change opacity over scalp versus background.
assert.equal(hairOpacity(55, 48, 42, 80), 1);
assert.equal(hairOpacity(55, 48, 42, 130), 1);
assert.equal(hairOpacity(183, 128, 86, 40), 0);
assert.equal(hairOpacity(130, 130, 130, 0), 0);
assert.ok(hairOpacity(55, 48, 42, 15) < 1);

// Warm highlights on the Side part must accept dye instead of showing scalp.
assert.ok(hairOpacity(104, 75, 53, 57) < .5);
assert.equal(hairOpacity(104, 75, 53, 57, 1), 1);
assert.equal(hairOpacity(183, 128, 86, 0, 1), 0);

// A light, partly transparent boundary must inherit the adjoining strand tone.
for (const colour of [7, 10, 17, 18, 19]) {
  const edge = new Uint8ClampedArray([45, 40, 35, 255, 125, 123, 120, 160]);
  colourHair(edge, colour, 2);
  assert.deepEqual(Array.from(edge.slice(0, 3)), Array.from(edge.slice(4, 7)));
  assert.equal(edge[7], 160);
}

// Broad painted lighting must not produce different colours in separate locks.
const lighting = new Uint8ClampedArray(80 * 4);
for (let x = 0; x < 80; x++) lighting.set(x < 40 ? [30, 30, 30, 255] : [75, 75, 75, 255], x * 4);
colourHair(lighting, 10, 80);
assert.deepEqual(Array.from(lighting.slice(4 * 5, 4 * 5 + 3)), Array.from(lighting.slice(4 * 70, 4 * 70 + 3)));

// Fill a narrow ear join from existing strands without painting central face.
const seam = new Uint8ClampedArray(384 * 384 * 4);
const strand = (Math.round(.38 * 384) * 384 + Math.round(.245 * 384)) * 4;
seam.set([40, 30, 20, 255], strand);
closeHairEarSeam(seam, 384, .39);
assert.ok(seam[strand + 384 * 4 * 2 + 3] > 200);
assert.equal(seam[(150 * 384 + 192) * 4 + 3], 0);

// Stretch actual strands into a narrow perimeter gap while leaving a part
// and a wide, intentional recession open.
const hairSize = 384;
const hairLayer = new Uint8ClampedArray(hairSize * hairSize * 4);
const scalp = Array.from({ length: 154 }, () => ({ left: 106, right: 278 }));
const hairPixel = (x: number, y: number) => (y * hairSize + x) * 4;
for (let y = 52; y <= 65; y++) {
  for (let x = 120; x <= 183; x++) hairLayer.set([64, 43, 32, 255], hairPixel(x, y));
  for (let x = 194; x <= (y < 63 ? 268 : 246); x++) hairLayer.set([91, 75, 49, 255], hairPixel(x, y));
}
for (let x = 282; x <= 286; x++) hairLayer.set([68, 49, 35, 255], hairPixel(x, 134));
attachHairToScalp(hairLayer, hairSize, scalp, 40, .345, .391);
assert.ok(hairLayer[hairPixel(106, 59) + 3] > 230);
assert.deepEqual(Array.from(hairLayer.slice(hairPixel(278, 59), hairPixel(278, 59) + 3)), [91, 75, 49]);
assert.ok(hairLayer[hairPixel(278, 59) + 3] > 230);
assert.equal(hairLayer[hairPixel(190, 59) + 3], 0);
assert.equal(hairLayer[hairPixel(278, 64) + 3], 0);
assert.ok(hairLayer[hairPixel(279, 134) + 3] > 200);
assert.equal(hairLayer[hairPixel(267, 134) + 3], 0);

// A highlight inside a dense beard must not reveal skin, and the top of a
// sideburn must survive above the old fixed crop.
const beardSize = 384;
const bareFace = new Uint8ClampedArray(beardSize * beardSize * 4);
for (let i = 0; i < bareFace.length; i += 4) bareFace.set([190, 140, 105, 255], i);
const paintedBeard = new Uint8ClampedArray(bareFace);
const pixel = (x: number, y: number) => (Math.round(y * beardSize) * beardSize + Math.round(x * beardSize)) * 4;
const shadow = pixel(.49, .73), highlight = pixel(.50, .73), backing = pixel(.51, .73);
const sideburn = pixel(.700, .503), lip = pixel(.507, .624);
paintedBeard.set([39, 27, 20, 255], shadow);
paintedBeard.set([84, 66, 54, 255], highlight);
paintedBeard.set([77, 77, 77, 255], backing);
paintedBeard.set([39, 27, 20, 255], sideburn);
paintedBeard.set([39, 27, 20, 255], lip);
const beard = extractBeard(paintedBeard, bareFace, beardSize, 3, smooth);
assert.equal(beard[shadow + 3], 255);
assert.equal(beard[highlight + 3], 255);
assert.ok(beard[highlight] > beard[shadow]);
assert.equal(beard[backing + 3], 0);
assert.ok(beard[sideburn + 3] > 170);
assert.equal(beard[lip + 3], 0);

// Remove the dark strip below the strands before repainting a brow. A
// similarly dark upper lash must remain in the face and out of the brow.
const browSource = new Uint8ClampedArray(bareFace);
const browStrand = pixel(.60, .342), lowerStrip = pixel(.60, .363), upperLash = pixel(.60, .373);
browSource.set([41, 31, 23, 255], browStrand);
browSource.set([92, 61, 39, 255], lowerStrip);
browSource.set([41, 31, 23, 255], upperLash);
for (let row = 133; row <= 141; row++) {
  browSource.set([148, 104, 72, 255], pixel(.44, row / beardSize));
}
const browLayers = separateBrows(browSource, 0);
assert.ok(browLayers.skin[browStrand] >= 175 && browLayers.brow[browStrand + 3] > 200);
assert.ok(browLayers.skin[lowerStrip] >= 175);
assert.equal(browLayers.brow[lowerStrip + 3], 0);
assert.equal(browLayers.brow[upperLash + 3], 0);
assert.deepEqual(browLayers.skin.slice(upperLash, upperLash + 4), browSource.slice(upperLash, upperLash + 4));
assert.ok(browLayers.skin[pixel(.44, .355)] > 170);
assert.ok(browLayers.skin[pixel(.44, .367)] < 157, "The nose-side socket shading must fade in before the eyelid");

// Bright skin highlights should remain distinct after a pale tint.
const highlights = new Uint8ClampedArray([217, 157, 109, 255, 232, 176, 132, 255, 242, 191, 153, 255]);
tintSkin(highlights, 0);
assert.ok(highlights[1] < highlights[5] && highlights[5] < highlights[9]);
assert.ok(highlights[8] < 255);
