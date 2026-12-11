import { loadPhotoFaceDetector } from "./facePhotoDetector";
import { PHOTO_FIT_FEATURES, measurePhotoFace, type PhotoFitFeature, type PhotoMeasurements } from "./facePhotoMeasurements";
import { FACE_PHOTO_REFERENCES } from "./facePhotoReferences";
import { DEFAULT_FACE, SKIN_COLOURS, type FaceRecipe } from "./regenFace";

const MEASUREMENT_SCALES: Record<PhotoFitFeature, number[]> = {
  head: [.08, .04, .06, .035], eyes: [.06, .04, .06], nose: [.025, .035],
  mouth: [.065, .055], brows: [.075, .045],
};

function nearestOption(options: Record<number, number[]>, sample: number[], scales: number[], fallback: number) {
  let best = fallback, bestDistance = Infinity;
  for (const [id, reference] of Object.entries(options)) {
    const distance = reference.reduce((sum, value, index) => sum + ((value - sample[index]) / scales[index]) ** 2, 0);
    if (distance < bestDistance) {
      best = Number(id);
      bestDistance = distance;
    }
  }
  return best;
}

export function matchPhotoFace(measurements: PhotoMeasurements, base: FaceRecipe, complexion?: number[]): FaceRecipe {
  const face = { ...base };
  for (const key of PHOTO_FIT_FEATURES) {
    face[key] = nearestOption(FACE_PHOTO_REFERENCES[key], measurements[key], MEASUREMENT_SCALES[key], DEFAULT_FACE[key]);
  }
  // A random pose from a previously selected face should not affect the match.
  delete face.variation;
  if (complexion) {
    const swatches = SKIN_COLOURS.map((hex) => hex.slice(1).match(/../g)!.map((part) => parseInt(part, 16)));
    face.skin = nearestOption(swatches, complexion, [1, 1, 1], base.skin);
    delete face.skinTone;
  }
  return face;
}

const FACE_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

export async function createFaceFromPhoto(file: File, base: FaceRecipe): Promise<FaceRecipe> {
  if (!FACE_PHOTO_TYPES.includes(file.type) || file.size > 20 * 1024 * 1024) {
    throw new Error("Choose a JPEG, PNG, or WebP image up to 20 MB.");
  }
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("This image could not be opened."); });
  const canvas = document.createElement("canvas");
  try {
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Photo analysis is unavailable in this browser.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const detector = await loadPhotoFaceDetector().catch(() => { throw new Error("The bundled photo analyser could not start. Try again."); });
    const { faceLandmarks } = detector.detect(canvas);
    if (faceLandmarks.length !== 1) throw new Error(faceLandmarks.length
      ? "Choose a photo with one face."
      : "No face was detected. Try a well-lit, front-facing photo.");

    const landmarks = faceLandmarks[0];
    const measurements = measurePhotoFace(landmarks, canvas.width, canvas.height);
    const samples: number[][] = [];
    for (const index of [50, 101, 117, 280, 330, 346, 151]) {
      const x = Math.round(landmarks[index].x * canvas.width), y = Math.round(landmarks[index].y * canvas.height);
      if (x < 2 || y < 2 || x + 2 >= canvas.width || y + 2 >= canvas.height) continue;
      const pixels = context.getImageData(x - 2, y - 2, 5, 5).data;
      for (let pixel = 0; pixel < pixels.length; pixel += 4) {
        if (pixels[pixel + 3] === 255) samples.push([pixels[pixel], pixels[pixel + 1], pixels[pixel + 2]]);
      }
    }
    const complexion = samples.length > 0 ? [0, 1, 2].map((channel) =>
      samples.map((rgb) => rgb[channel]).sort((a, b) => a - b)[Math.floor(samples.length / 2)]) : undefined;
    return matchPhotoFace(measurements, base, complexion);
  } finally {
    bitmap.close();
    canvas.width = canvas.height = 0;
  }
}
