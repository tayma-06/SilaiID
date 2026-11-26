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
  if (!landmarker) {
    landmarker = createLandmarker().catch(() => {
      landmarker = null;
      throw new Error('Face landmark model could not start. Check that the local MediaPipe assets are available.');
    });
  }
  const task = await landmarker;
  const result = task.detect(image);
  return result.faceLandmarks?.[0] ?? [];
}

export function resetFaceLandmarker(): void {
  landmarker = null;
}
