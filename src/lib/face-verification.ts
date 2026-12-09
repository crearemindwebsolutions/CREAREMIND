export interface FaceVerificationResult {
  verified: boolean;
  faceCount: number;
  reason?: string;
}

type FaceDetectorInstance = {
  detect: (image: HTMLImageElement | HTMLCanvasElement) => {
    detections?: Array<{ categories?: Array<{ score?: number }> }>;
  };
};

let cachedDetectorPromise: Promise<FaceDetectorInstance> | null = null;

async function getMediaPipeFaceDetector(): Promise<FaceDetectorInstance> {
  if (!cachedDetectorPromise) {
    cachedDetectorPromise = (async () => {
      const { FilesetResolver, FaceDetector } = await import("@mediapipe/tasks-vision");
      const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
      return FaceDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: "/mediapipe/blaze_face_short_range.tflite",
        },
        runningMode: "IMAGE",
        minDetectionConfidence: 0.5,
      });
    })().catch((err) => {
      cachedDetectorPromise = null;
      console.warn("MediaPipe FaceDetector init failed:", err);
      throw err;
    });
  }
  return cachedDetectorPromise;
}

function toDetectionInput(img: HTMLImageElement): HTMLImageElement | HTMLCanvasElement {
  try {
    const maxDim = 640;
    const w = img.naturalWidth || img.width || 0;
    const h = img.naturalHeight || img.height || 0;
    if (!w || !h) return img;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const targetW = Math.max(1, Math.round(w * scale));
    const targetH = Math.max(1, Math.round(h * scale));
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return img;
    ctx.drawImage(img, 0, 0, targetW, targetH);
    return canvas;
  } catch {
    return img;
  }
}

/**
 * Verifies that an uploaded profile image contains at least one clearly visible human face.
 * Uses same-origin Google MediaPipe BlazeFace with native browser FaceDetector fallback.
 */
export async function verifyHumanFace(
  img: HTMLImageElement
): Promise<FaceVerificationResult> {
  const input = toDetectionInput(img);

  // 1. Primary: Same-origin MediaPipe BlazeFace neural face detector
  try {
    const detector = await getMediaPipeFaceDetector();
    const res = detector.detect(input);
    const detections = res?.detections || [];
    if (detections.length === 0) {
      return {
        verified: false,
        faceCount: 0,
        reason:
          "No human face detected. Please upload a clear photo showing your face (no logos, landscapes, or avatars).",
      };
    }
    return {
      verified: true,
      faceCount: detections.length,
    };
  } catch (err) {
    console.warn("MediaPipe face detection error:", err);
  }

  // 2. Fallback: Native browser Shape Detection API (Chrome / Edge / Android)
  const NativeFaceDetector = (
    window as unknown as {
      FaceDetector?: new (opts?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
        detect: (image: HTMLImageElement) => Promise<Array<unknown>>;
      };
    }
  ).FaceDetector;

  if (typeof NativeFaceDetector === "function") {
    try {
      const nativeDetector = new NativeFaceDetector({
        fastMode: true,
        maxDetectedFaces: 3,
      });
      const faces = await nativeDetector.detect(img);
      if (!faces || faces.length === 0) {
        return {
          verified: false,
          faceCount: 0,
          reason:
            "No human face detected. Please upload a clear photo showing your face.",
        };
      }
      return {
        verified: true,
        faceCount: faces.length,
      };
    } catch (err) {
      console.warn("Native FaceDetector fallback error:", err);
    }
  }

  return {
    verified: false,
    faceCount: 0,
    reason:
      "Face verification could not be completed. Please try a clear JPEG or PNG portrait photo.",
  };
}
