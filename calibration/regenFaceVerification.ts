import assert from "node:assert/strict";
import { OVERSEAS_FACE_GROUPS, DEFAULT_FACE, FACE_FEATURES, FACE_OPTIONS, RETIRED_SPORTS_HEADBAND, defaultFacePools, isFaceRecipe, randomFace, facialHairColour, selectableFaceOptionIndices, SKIN_COLOURS } from "../lib/logic/regenFace";
import { copyFaceRecipe, playerFaceRecipe } from "../lib/logic/regenFace";
import { matchPhotoFace } from "../lib/logic/facePhotoImport";
import { FACE_PHOTO_REFERENCES } from "../lib/logic/facePhotoReferences";
import { PHOTO_FIT_FEATURES, type PhotoMeasurements } from "../lib/logic/facePhotoMeasurements";

for (const feature of PHOTO_FIT_FEATURES) {
  assert.deepEqual(Object.keys(FACE_PHOTO_REFERENCES[feature]).map(Number), selectableFaceOptionIndices(feature));
}
const matchedFeatures = { head: 32, eyes: 9, nose: 2, mouth: 5, brows: 7 };
const photoMeasurements: PhotoMeasurements = {
  head: FACE_PHOTO_REFERENCES.head[matchedFeatures.head], eyes: FACE_PHOTO_REFERENCES.eyes[matchedFeatures.eyes],
  nose: FACE_PHOTO_REFERENCES.nose[matchedFeatures.nose], mouth: FACE_PHOTO_REFERENCES.mouth[matchedFeatures.mouth],
  brows: FACE_PHOTO_REFERENCES.brows[matchedFeatures.brows],
};
const photoRecipe = matchPhotoFace(photoMeasurements, { ...DEFAULT_FACE, hair: 4, variation: 1000 }, [183, 128, 86]);
assert.ok(isFaceRecipe(photoRecipe));
for (const feature of PHOTO_FIT_FEATURES) assert.equal(photoRecipe[feature], matchedFeatures[feature]);
assert.equal(photoRecipe.hair, 4);
assert.equal(photoRecipe.variation, undefined);
const untrustedRecipe = { ...photoRecipe, originalPhoto: "extra data" };
assert.deepEqual(copyFaceRecipe(untrustedRecipe), photoRecipe);
assert.deepEqual(playerFaceRecipe(JSON.parse(JSON.stringify({ faceRecipe: photoRecipe }))), photoRecipe);
assert.equal(playerFaceRecipe({ faceRecipe: null, careerState: { faceRecipe: photoRecipe } }), undefined);

const pools = defaultFacePools();
pools.head = [2, 6]; pools.skin = [1, 8]; pools.hair = [3];
for (let i = 0; i < 200; i++) {
  const face = randomFace(pools, DEFAULT_FACE);
  for (const key of FACE_FEATURES) assert.ok(pools[key].includes(face[key]), `${key} escaped its allowed range`);
  assert.equal(face.hair, 3, "A single allowed option must remain fixed");
  assert.ok(isFaceRecipe(face));
  assert.ok(!("age" in face), "The photographic recipe has no ageing controls");
}
for (const key of FACE_FEATURES) {
  const invalid = defaultFacePools(); invalid[key] = [-1, FACE_OPTIONS[key].length, 1.5];
  assert.equal(randomFace(invalid, DEFAULT_FACE)[key], DEFAULT_FACE[key]);
}
assert.equal(isFaceRecipe({ ...DEFAULT_FACE, head: 99 }), false);
assert.equal(isFaceRecipe({ head: 0 }), false);
assert.equal(isFaceRecipe(null), false);
const formerHeadband = { ...DEFAULT_FACE, accessory: RETIRED_SPORTS_HEADBAND };
assert.ok(isFaceRecipe(formerHeadband));
assert.deepEqual(selectableFaceOptionIndices("accessory"), [0, 1, 2, 4, 5, 6, 7, 8]);
assert.equal(randomFace({ ...pools, accessory: [formerHeadband.accessory] }, formerHeadband).accessory, 0);
assert.equal(SKIN_COLOURS.length, FACE_OPTIONS.skin.length);
assert.equal(FACE_OPTIONS.hair[113], "Wrapped joora (patka)");
assert.equal(FACE_OPTIONS.hair.length, 122);
assert.equal(FACE_OPTIONS.head.length, 76);
assert.equal(FACE_OPTIONS.skin.length, 24);
assert.ok(isFaceRecipe({ ...DEFAULT_FACE, hair: 112, skin: 23 }));
console.log("Photographic face builder: constrained combinations and recipe validation passed.");

assert.equal(facialHairColour({ ...DEFAULT_FACE, hairColour: 10 }, "browColour"), 10);
assert.equal(facialHairColour({ ...DEFAULT_FACE, hairColour: 10, beardColour: 5 }, "beardColour"), 4);
assert.equal(facialHairColour({ ...DEFAULT_FACE, hairColour: 19, browColour: 1 }, "browColour"), 0);
assert.deepEqual(defaultFacePools().browColour, [0]);
assert.deepEqual(defaultFacePools().beardColour, [0]);

const greyOnly = { ...pools, hairColour: [19], browColour: [20], beardColour: [20] };
const previousGrey = { ...DEFAULT_FACE, hairColour: 19, browColour: 20, beardColour: 20 };
for (const age of [16, 24, 54]) {
  const generated = randomFace(greyOnly, previousGrey, () => .5, age);
  assert.deepEqual([generated.hairColour, generated.browColour, generated.beardColour], [0, 0, 0]);
}
const older = randomFace(greyOnly, DEFAULT_FACE, () => .5, 55);
assert.deepEqual([older.hairColour, older.browColour, older.beardColour], [19, 20, 20]);
for (const [age, colour] of [[35, 16], [45, 17], [50, 18], [55, 19]]) {
  const range = { ...pools, hairColour: [colour] };
  assert.equal(randomFace(range, DEFAULT_FACE, () => .5, age - 1).hairColour, 0);
  assert.equal(randomFace(range, DEFAULT_FACE, () => .5, age).hairColour, colour);
}
assert.ok(isFaceRecipe(older));
assert.equal(isFaceRecipe({ ...older, variation: Infinity }), false);

const allStyles = defaultFacePools();
const braidedStyles = (style: number) => /braid|cornrow/i.test(FACE_OPTIONS.hair[style]);
const samplesFor = (country: string) => Array.from({ length: 400 }, (_, index) => {
  return randomFace(allStyles, DEFAULT_FACE, () => (index + .5) / 400, 24, country).hair;
});
const indianStyles = samplesFor("India");
assert.ok(indianStyles.every(style => !braidedStyles(style)));
assert.ok(indianStyles.filter(style => FACE_OPTIONS.hair[style] === "Side part").length > 10);
assert.ok(samplesFor("West Indies").some(braidedStyles));
assert.ok(samplesFor("South Africa").some(braidedStyles));
const customBraid = FACE_OPTIONS.hair.indexOf("Long box braids");
assert.equal(randomFace({ ...allStyles, hair: [customBraid] }, DEFAULT_FACE, () => 0, 24, "India").hair, customBraid);

const indianFaces = Array.from({ length: 400 }, (_, index) =>
  randomFace(allStyles, DEFAULT_FACE, () => (index + .5) / 400, 24, "India"),
);
assert.ok(indianFaces.every(face => face.hairColour >= 1 && face.hairColour <= 4 && face.skin !== 10 && face.skin !== 11));
assert.ok(new Set(indianFaces.map(face => face.skinTone?.depth)).size > SKIN_COLOURS.length);
assert.ok(indianFaces.some(face => face.skin === 0));
assert.ok(indianFaces.some(face => face.skin === 23));
for (const origin of ["India", "India: Assam", "India: Punjab", "India: Kerala", "India: Gujarat", "India: Odisha"]) {
  for (let i = 0; i < 200; i++) {
    const face = randomFace(allStyles, DEFAULT_FACE, () => i / 200, 24, origin);
    assert.ok(face.head < 60 && face.nose < 8 && face.brows < 8, origin);
  }
}
const customStyleAndSkin = { ...allStyles, hair: [customBraid], skin: [10] };
const customColour = randomFace(customStyleAndSkin, DEFAULT_FACE, () => .5, 24, "India");
assert.equal(customColour.hair, customBraid);
assert.equal(customColour.skin, 10);
assert.ok(customColour.hairColour <= 6);
const continuous = randomFace(allStyles, DEFAULT_FACE, () => .25, 24, "India", [38.5, 39.5]);
assert.equal(continuous.skinTone?.depth, 38.8);
assert.ok(isFaceRecipe(continuous));
assert.equal(isFaceRecipe({ ...continuous, skinTone: { depth: 101, undertone: 0 } }), false);
assert.equal(isFaceRecipe({ ...continuous, skinTone: { depth: 40, undertone: NaN } }), false);
const chosenGinger = randomFace({ ...allStyles, hairColour: [15] }, DEFAULT_FACE, () => 0, 24, "India");
assert.equal(chosenGinger.hairColour, 15);

const retiredHeads = [3, 11, 13, 15, 16, 19, 26, 27, 29, 36, 37, 38, 39, 40, 41, 42, 44, 46, 47, 51, 58, 73];
const selectableHeads = selectableFaceOptionIndices("head");
assert.deepEqual(selectableHeads, FACE_OPTIONS.head.map((_, index) => index)
  .filter(index => !retiredHeads.includes(index)));
assert.deepEqual(defaultFacePools().head, selectableHeads);
for (const head of retiredHeads) {
  const legacyRecipe = { ...DEFAULT_FACE, head };
  assert.ok(isFaceRecipe(legacyRecipe), "Earlier drafts must retain their shape index");
  assert.equal(randomFace({ ...pools, head: [head, 12] }, legacyRecipe, () => 0).head, 12);
  assert.equal(randomFace({ ...pools, head: [head] }, legacyRecipe).head, DEFAULT_FACE.head);
}

function sampleCountryDepths(country: string) {
  let seed = 1977;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: 500 }, () => randomFace(allStyles, DEFAULT_FACE, random, 24, country).skinTone!.depth)
    .sort((a, b) => a - b);
}

const irelandDepths = sampleCountryDepths("Ireland");
const indiaDepths = sampleCountryDepths("India");
assert.ok(irelandDepths[250] + 20 < indiaDepths[250], "Ireland and India should have distinct centres");
assert.ok(irelandDepths[450] > indiaDepths[50], "Their default ranges should still overlap");
assert.ok(sampleCountryDepths("South Africa")[50] < sampleCountryDepths("West Indies")[50]);

function sampleEyeDesigns(origin: string) {
  let seed = 275;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  return Array.from({ length: 1_500 }, () => randomFace(allStyles, DEFAULT_FACE, random, 24, origin).eyes);
}

const indiaEyes = sampleEyeDesigns("India");
const assamEyes = sampleEyeDesigns("India: Assam");
const odishaEyes = sampleEyeDesigns("India: Odisha");
const irelandEyes = sampleEyeDesigns("Ireland");
const countDesigns = (draws: number[], preferred: number[]) => draws.filter(eye => preferred.includes(eye)).length;
assert.equal(new Set(assamEyes).size, FACE_OPTIONS.eyes.length - 1);
assert.ok(!assamEyes.includes(14));
assert.equal(new Set(irelandEyes).size, FACE_OPTIONS.eyes.length);
assert.ok(countDesigns(assamEyes, [8, 9, 10]) > countDesigns(indiaEyes, [8, 9, 10]));
assert.ok(countDesigns(odishaEyes, [8, 10, 11]) > countDesigns(indiaEyes, [8, 10, 11]));
assert.ok(countDesigns(irelandEyes, [1, 2, 11, 12, 13]) > countDesigns(indiaEyes, [1, 2, 11, 12, 13]));
assert.equal(randomFace({ ...allStyles, eyes: [13] }, DEFAULT_FACE, () => .25, 24, "India: Assam").eyes, 13);

for (const country of ["England", "Australia", "New Zealand", "South Africa", "West Indies",
  "Zimbabwe", "Ireland", "Sri Lanka", "Bangladesh", "Afghanistan", "Pakistan"]) {
  const groups = OVERSEAS_FACE_GROUPS[country]!;
  assert.ok(groups.length >= 2 && groups.every(([, share]) => share > 0));
  assert.equal(groups.reduce((total, [, share]) => total + share, 0), 100, country);
  const specific = { ...allStyles, eyes: [3], hair: [customBraid], beard: [12], hairColour: [15] };
  const face = randomFace(specific, DEFAULT_FACE, () => .25, 24, country);
  assert.deepEqual([face.eyes, face.hair, face.beard, face.hairColour], [3, customBraid, 12, 15]);
}

// Hold the country and portrait family fixed, varying only the background draw.
// Both groups draw "varied" at .99, so texture cannot account for the difference.
function countEnglishStyles(groupDraw: number) {
  let braided = 0, combed = 0;
  for (let i = 0; i < 2400; i++) {
    let call = 0;
    const draws = [groupDraw, .99];
    const random = () => draws[call++] ?? (i + .5) / 2400;
    const style = FACE_OPTIONS.hair[randomFace(allStyles, DEFAULT_FACE, random, 24, "England").hair];
    if (/braid|cornrow/i.test(style)) braided++;
    if (style === "Comb over") combed++;
  }
  return { braided, combed };
}
const whiteBritishStyles = countEnglishStyles(.4);
const blackBritishStyles = countEnglishStyles(.92);
assert.ok(blackBritishStyles.braided > whiteBritishStyles.braided && whiteBritishStyles.braided > 0);
assert.ok(whiteBritishStyles.combed > blackBritishStyles.combed && blackBritishStyles.combed > 0);

// Reproduce the second highlighted England portrait in the 20-column review.
let gallerySeed = 7147;
const galleryRandom = () => ((gallerySeed = (Math.imul(gallerySeed, 1664525) + 1013904223) >>> 0) / 4294967296);
const englandReview = Array.from({ length: 20 }, () => randomFace(defaultFacePools(), DEFAULT_FACE, galleryRandom, 24, "England"));
assert.ok(englandReview[18].head >= 68 && englandReview[18].head <= 75);
assert.equal(randomFace({ ...pools, head: [62], eyes: [16] }, DEFAULT_FACE, () => .1, 24, "England").head, 62);
