import type { FaceLandmarker } from "@mediapipe/tasks-vision";

let detector: Promise<FaceLandmarker> | undefined;

/** Both the runtime and model ship with the app. The detector sees only local pixels. */
export function loadPhotoFaceDetector(): Promise<FaceLandmarker> {
  detector ??= import("@mediapipe/tasks-vision").then(({ FaceLandmarker }) => FaceLandmarker.createFromOptions({
    wasmLoaderPath: "/face-import/vision_wasm_nosimd_internal.js",
    wasmBinaryPath: "/face-import/vision_wasm_nosimd_internal.wasm",
  }, {
    baseOptions: { modelAssetPath: "/face-import/face_landmarker.task", delegate: "CPU" },
    runningMode: "IMAGE",
    numFaces: 2,
  })).catch((error) => {
    detector = undefined;
    throw error;
  });

  return detector;
}
