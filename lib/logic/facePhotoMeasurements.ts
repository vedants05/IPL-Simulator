type Point = { x: number; y: number };

export const PHOTO_FIT_FEATURES = ["head", "eyes", "nose", "mouth", "brows"] as const;
export type PhotoFitFeature = typeof PHOTO_FIT_FEATURES[number];
export type PhotoMeasurements = Record<PhotoFitFeature, number[]>;

/** MediaPipe mesh indices, measured in the plane of the eyes to correct for camera roll. */
export function measurePhotoFace(points: Point[], width: number, height: number): PhotoMeasurements {
  const leftEye = points[33], rightEye = points[263];
  const dx = (rightEye.x - leftEye.x) * width;
  const dy = (rightEye.y - leftEye.y) * height;
  const eyeLine = Math.hypot(dx, dy);
  if (eyeLine < 12) throw new Error("The face is too small. Try a closer, front-facing photo.");
  const cosine = dx / eyeLine, sine = dy / eyeLine;
  const horizontal = (first: number, second: number) => (
    (points[second].x - points[first].x) * width * cosine + (points[second].y - points[first].y) * height * sine
  );
  const vertical = (first: number, second: number) => (
    (points[second].y - points[first].y) * height * cosine - (points[second].x - points[first].x) * width * sine
  );
  const cheek = horizontal(234, 454);
  const faceHeight = vertical(10, 152);
  const eyeWidth = horizontal(33, 133) + horizontal(362, 263);
  if (cheek <= 0 || faceHeight <= 0 || eyeWidth <= 0) throw new Error("Use a front-facing photo with both eyes visible.");
  const leftNose = horizontal(234, 1), rightNose = horizontal(1, 454);
  if (Math.min(leftNose, rightNose) / cheek < .26) throw new Error("Use a photo looking straight at the camera.");

  return {
    head: [faceHeight / cheek, horizontal(172, 397) / cheek, horizontal(127, 356) / cheek, vertical(2, 152) / faceHeight],
    eyes: [(vertical(159, 145) + vertical(386, 374)) / eyeWidth, eyeWidth / cheek,
      (vertical(33, 133) + vertical(263, 362)) / eyeWidth],
    nose: [horizontal(98, 327) / cheek, vertical(168, 2) / faceHeight],
    mouth: [horizontal(61, 291) / cheek, (vertical(0, 13) + vertical(14, 17)) / cheek],
    brows: [(vertical(105, 159) + vertical(334, 386)) / eyeWidth,
      (vertical(105, 52) + vertical(334, 282)) / eyeWidth],
  };
}
