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
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0/wasm"
      );
      return FaceDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite",
        },
        runningMode: "IMAGE",
        minDetectionConfidence: 0.55,
      });
    })().catch((err) => {
      cachedDetectorPromise = null;
      throw err;
    });
  }
  return cachedDetectorPromise;
}

/**
 * Verifies that an uploaded profile image contains at least one clearly visible human face.
 * Uses Google MediaPipe BlazeFace with native browser FaceDetector fallback.
 */
export async function verifyHumanFace(
  img: HTMLImageElement
): Promise<FaceVerificationResult> {
  // 1. Primary: MediaPipe BlazeFace neural face detector
  try {
    const detector = await getMediaPipeFaceDetector();
    const res = detector.detect(img);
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
  } catch {
    // Fall through to native browser Shape Detection API if MediaPipe CDN is blocked
  }

  // 2. Fallback: Native browser FaceDetector API (Chrome / Edge / Android)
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
    } catch {
      // Fall through to failure notice below
    }
  }

  return {
    verified: false,
    faceCount: 0,
    reason:
      "Face verification could not be completed. Please check your internet connection and try a clear portrait photo.",
  };
}
