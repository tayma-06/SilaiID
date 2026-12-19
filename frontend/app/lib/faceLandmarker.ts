import type { FaceLandmarker as FaceLandmarkerTask, NormalizedLandmark } from '@mediapipe/tasks-vision';

const MODEL_PATH = '/models/face_landmarker.task';
const WASM_PATH = '/mediapipe/wasm';
let landmarker: Promise<FaceLandmarkerTask> | null = null;

async function createLandmarker(): Promise<FaceLandmarkerTask> {
  const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
  const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
  const options = {
    runningMode: 'IMAGE' as const,
    numFaces: 1,
    minFaceDetectionConfidence: 0.5,
    minFacePresenceConfidence: 0.5,
    outputFaceBlendshapes: false,
  };
  try {
    return await FaceLandmarker.createFromOptions(fileset, {
      ...options,
      baseOptions: { modelAssetPath: MODEL_PATH, delegate: 'GPU' },
    });
  } catch {
    return FaceLandmarker.createFromOptions(fileset, {
      ...options,
      baseOptions: { modelAssetPath: MODEL_PATH, delegate: 'CPU' },
    });
  }
}

export async function detectFace(image: HTMLImageElement): Promise<NormalizedLandmark[]> {
  // MediaPipe's WASM runtime logs this informational line through console.error,
  // including while the task is first created. Filter only that exact message.
  const originalError = console.error;
  console.error = (...args: Parameters<typeof console.error>) => {
    if (typeof args[0] === 'string' && args[0].includes('Created TensorFlow Lite XNNPACK delegate for CPU.')) return;
    originalError(...args);
  };
  try {
    if (!landmarker) {
      landmarker = createLandmarker().catch(() => {
        landmarker = null;
        throw new Error('Face landmark model could not start. Check that the local MediaPipe assets are available.');
      });
    }
    const task = await landmarker;
    const result = task.detect(image);
    return result.faceLandmarks?.[0] ?? [];
  } finally {
    console.error = originalError;
  }
}

export function resetFaceLandmarker(): void {
  landmarker = null;
}
