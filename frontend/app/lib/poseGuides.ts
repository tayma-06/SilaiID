import type { PoseLandmarker, PoseLandmarkerResult } from '@mediapipe/tasks-vision';

type Point = { x: number; y: number };
type View = 'front' | 'side';
type Guides = Partial<Record<'height' | 'shoulder' | 'sleeve' | 'bust' | 'waist' | 'hip', Point[]>>;

const framing = 'Include your whole body, with space above your head and below both feet, or place the guides manually.';
const arms = [[11, 13, 15], [12, 14, 16]];
const feet = [[27, 29, 31], [28, 30, 32]];

function readGuides(result: PoseLandmarkerResult, view: View, width: number, height: number): Guides {
  if (!result.landmarks.length) throw new Error('No standing person detected. ' + framing);
  if (result.landmarks.length > 1) throw new Error('Use a photo of just one person, or place the guides manually.');
  const mask = result.segmentationMasks?.[0];
  if (!mask) throw new Error('The outline could not be detected. Try a contrasting background or place the guides manually.');

  const pose = result.landmarks[0];
  const points = pose.map(({ x, y }) => ({ x: x * width, y: y * height }));
  const confidence = (i: number) => Math.min(pose[i].visibility, pose[i].presence ?? 1);
  const visible = (i: number, threshold = .6) => {
    const p = points[i];
    return p && confidence(i) >= threshold && p.x > 0 && p.x < width && p.y > 0 && p.y < height;
  };
  // In a profile the far shoulder or hip may be occluded.
  const midpoint = (a: number, b: number) => {
    if (!visible(a)) return points[b];
    if (!visible(b)) return points[a];
    return { x: (points[a].x + points[b].x) / 2, y: (points[a].y + points[b].y) / 2 };
  };
  const front = view === 'front';
  const head = [7, 8, 0].find(i => visible(i));
  const standingFeet = feet.filter(([ankle, heel, toe]) =>
    visible(ankle) && (visible(heel, .5) || visible(toe, .5)) && visible(ankle - 2)
  );
  if (pose.length < 33 || head === undefined || standingFeet.length < (front ? 2 : 1)) throw new Error(framing);
  for (const a of [11, 23]) {
    const b = a + 1;
    if (front ? !visible(a) || !visible(b) : !visible(a) && !visible(b)) {
      throw new Error('Keep your shoulders and hips clearly visible, or place the guides manually.');
    }
  }
  const shoulder = midpoint(11, 12);
  const hip = midpoint(23, 24);
  const torso = hip.y - shoulder.y;
  if (torso < 60 || points[head].y >= shoulder.y || Math.abs(shoulder.x - hip.x) > torso * .3 ||
      Math.abs(points[11].y - points[12].y) > torso * .22 ||
      standingFeet.some(([ankle]) => points[ankle - 2].y <= hip.y || points[ankle].y <= points[ankle - 2].y)) {
    throw new Error('Stand upright closer to the camera and keep it level, or place the guides manually.');
  }
  // Check both the projected shoulder span and rotation in depth. Z uses the X scale.
  const span = Math.abs(points[11].x - points[12].x);
  const depth = Math.abs(pose[11].z - pose[12].z) * width;
  if (front ? span < torso * .43 || depth > span * .8 : span > torso * .38 || span > depth * .8) {
    throw new Error(front
      ? 'Face the camera squarely with both shoulders in view, or place the guides manually.'
      : 'Turn fully sideways and keep your arms forward, or place the guides manually.');
  }

  // Work on the native mask grid. Convert to natural image pixels only at its boundaries.
  const data = mask.getAsFloat32Array();
  const cols = mask.width;
  const rows = mask.height;
  const sx = cols / width;
  const sy = rows / height;
  const at = (x: number, y: number) => data[y * cols + x];
  const row = (y: number) => Math.floor(y * sy);
  const col = (x: number) => Math.floor(x * sx);

  // Follow connected rows away from the head/ankles. Isolated background pixels
  // and arms held out to the side must not set the scale for the entire image.
  function extent(anchor: Point, direction: -1 | 1) {
    const left = Math.max(0, col(anchor.x - .46 * torso));
    const right = Math.min(cols - 1, col(anchor.x + .46 * torso));
    const minimum = Math.max(2, Math.round(torso * sx * .035));
    let y = row(anchor.y);
    for (; y >= 0 && y < rows; y += direction) {
      let run = 0;
      for (let x = left; x <= right && run < minimum; x++) {
        run = at(x, y) >= .55 ? run + 1 : 0;
      }
      if (run < minimum) break;
    }
    if (y < 1 || y >= rows - 1 || y === row(anchor.y)) throw new Error(framing);
    return (direction === -1 ? y + 1 : y) / sy;
  }
  const top = extent(points[head], -1);
  const bottom = Math.max(...standingFeet.map(([ankle]) => extent(points[ankle], 1)));
  if (points[head].y - top < torso * .09 || bottom - hip.y < torso * .95 ||
      bottom - top < 220 || bottom - top < height * .35) throw new Error(framing);
  const guides: Guides = { height: [{ x: hip.x, y: top }, { x: hip.x, y: bottom }] };
  if (front) {
    guides.shoulder = [points[11], points[12]].sort((a, b) => a.x - b.x);
    const world = result.worldLandmarks[0];
    const score = (arm: number[]) => Math.min(...arm.map(confidence));
    const best = arms.filter(arm => arm.every(i =>
      visible(i) && at(col(points[i].x), row(points[i].y)) >= .7
    ) && arm.slice(1).every((i, j) => {
      const from = arm[j];
      const length = Math.hypot(points[i].x - points[from].x, points[i].y - points[from].y);
      // Test foreshortening in a common 3D coordinate system. Only the
      // projected image positions are ever used for the editable sleeve.
      const a = world[from], b = world[i];
      return length > torso * .23 && Math.abs(b.z - a.z) < Math.hypot(b.x - a.x, b.y - a.y) * .85;
    })).sort((a, b) => score(b) - score(a))[0];
    if (best) guides.sleeve = best.map(i => points[i]);
  }

  function armAtEdge(y: number, left: number, right: number) {
    // An arm inside the front silhouette can hide its true edge. In profile,
    // ignore joints deep inside the outline, but reject an arm touching an edge.
    return arms.some(arm => arm.slice(1).some((i, j) => {
      const from = arm[j];
      const a = points[from], b = points[i];
      if (y < Math.min(a.y, b.y) - torso * .04 || y > Math.max(a.y, b.y) + torso * .04) return false;
      if (!visible(from, .45) || !visible(i, .45)) return front;
      if (Math.abs(b.y - a.y) < torso * .04) return Math.min(a.x, b.x) <= right && Math.max(a.x, b.x) >= left;
      const t = Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y)));
      const x = a.x + t * (b.x - a.x);
      if (x < left || x > right) return false;
      return front || Math.min(x - left, right - x) < torso * .09;
    }));
  }

  function section(y: number): Point[] | undefined {
    const cy = row(y);
    const cx = col(shoulder.x + (hip.x - shoulder.x) * (y - shoulder.y) / torso);
    if (cx <= 0 || cx >= cols - 1 || cy < 0 || cy >= rows || at(cx, cy) < .75) return;
    let l = cx, r = cx;
    // Stop at the first background gap on each side, even when an arm lies beyond it.
    while (l > 0 && at(l, cy) >= .5) l--;
    while (r < cols - 1 && at(r, cy) >= .5) r++;
    const gap = Math.max(2, Math.round(.025 * torso * sx));
    if (l < gap || r + gap >= cols || at(l - gap, cy) > .35 || at(r + gap, cy) > .35) return;
    const left = (l + 1) / sx, right = r / sx;
    if (right - left < .18 * torso || right - left > 1.3 * torso || armAtEdge(y, left, right)) return;
    return [{ x: left, y }, { x: right, y }];
  }

  // Pose has no bust or waist landmarks. Probe narrow bands relative to the
  // shoulder/hip axis and keep a measured row only if neighboring edges agree.
  for (const [key, fraction] of [['bust', .3], ['waist', .65], ['hip', 1]] as const) {
    // Just below the underarm, a narrow gap may only appear a few rows
    // lower. Never use the outside edges of both sleeves as a bust width.
    const offsets = [0, -.02, .02, -.04, .04];
    if (front && key === 'bust') offsets.push(.06, .08, .10, .12);
    const candidates = offsets.map(offset => section(shoulder.y + torso * (fraction + offset)));
    const stable = candidates.find(pair => pair && candidates.filter(other =>
      other && pair.every((p, i) => Math.abs(p.x - other[i].x) < torso * .045)
    ).length >= 3);
    if (stable) guides[key] = stable;
  }
  return guides;
}

export async function detectGuides(image: HTMLImageElement, view: View): Promise<Guides> {
  const { naturalWidth: width, naturalHeight: height } = image;
  if (!width || !height) throw new Error('The photo could not be opened. Choose a different image.');
  // Use the same WebGL context for the capability check and inference.
  // CPU segmentation is unstable in this runtime, so leave unsupported devices in manual mode.
  const gpuCanvas = document.createElement('canvas');
  const gl = gpuCanvas.getContext('webgl2');
  if (!gl || gl.isContextLost()) {
    throw new Error('Automatic guides need WebGL 2. Place the guides manually on this device.');
  }
  let model: PoseLandmarker | undefined;
  let result: PoseLandmarkerResult | undefined;
  let canvas: HTMLCanvasElement | undefined;
  try {
    try {
      const { FilesetResolver, PoseLandmarker } = await import('@mediapipe/tasks-vision');
      const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
      model = await PoseLandmarker.createFromOptions(fileset, {
        canvas: gpuCanvas,
        baseOptions: { modelAssetPath: '/models/pose_landmarker_lite.task', delegate: 'GPU' },
        runningMode: 'IMAGE', numPoses: 2, outputSegmentationMasks: true,
        minPoseDetectionConfidence: .55, minPosePresenceConfidence: .55,
      });
    } catch {
      throw new Error('The on-device pose model could not load. Place the guides manually or retry when the model is available.');
    }
    // Cap the temporary float mask for high-resolution phone photos.
    const scale = 1440 / Math.max(width, height);
    if (scale < 1) {
      canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('The photo could not be resized. Try a smaller photo or place the guides manually.');
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
    }
    try {
      result = model.detect(canvas ?? image);
    } catch {
      throw new Error('The pose detector could not read this photo. Try another image or place the guides manually.');
    }
    return readGuides(result, view, width, height);
  } finally {
    result?.close();
    model?.close();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    if (canvas) canvas.width = canvas.height = 0;
  }
}
