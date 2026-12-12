import {createHash} from 'node:crypto';
import {copyFile,mkdir,readFile,stat,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const modelPath = path.join(root, 'public', 'models', 'face_landmarker.task');
const wasmDir = path.join(root, 'public', 'mediapipe', 'wasm');
const modelUrl = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const modelSha = '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff';
const posePath = path.join(root, 'public', 'models', 'pose_landmarker_lite.task');
const poseUrl = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';
const poseSha = '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a';
const wasmFiles = [
  'vision_wasm_internal.js',
  'vision_wasm_internal.wasm',
  'vision_wasm_module_internal.js',
  'vision_wasm_module_internal.wasm',
];
const require = createRequire(import.meta.url);

async function digest(filePath) {
  return createHash('sha256').update(await readFile(filePath)).digest('hex');
}

async function exists(filePath) {
  try {
    return (await stat(filePath)).size > 0;
  } catch {
    return false;
  }
}

await mkdir(path.dirname(modelPath), {recursive: true});
await mkdir(wasmDir, {recursive: true});
for (const [target, url, expected] of [[modelPath, modelUrl, modelSha], [posePath, poseUrl, poseSha]]) {
  if (await exists(target) && await digest(target) === expected) continue;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not download ${path.basename(target)}: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(bytes).digest('hex') !== expected) {
    throw new Error(`${path.basename(target)} failed its SHA-256 check.`);
  }
  await writeFile(target, bytes);
}

const packageDir = path.dirname(require.resolve('@mediapipe/tasks-vision'));
for (const file of wasmFiles) {
  const source = path.join(packageDir, 'wasm', file);
  const target = path.join(wasmDir, file);
  if (!(await exists(target))) await copyFile(source, target);
  if (!(await exists(target))) throw new Error(`MediaPipe runtime file missing: ${file}`);
}
console.log('Face and pose models and the MediaPipe WASM runtime are ready.');
