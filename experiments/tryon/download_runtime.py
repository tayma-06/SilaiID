"""Download pinned public research artifacts; never uploads an image or installs.

Reuses the interrupted CUDA wheel's completed ranges. Uses the existing bounded,
resumable SHA-256 downloader; does not touch the working Qwen files/environment.
"""
import argparse
import json
import sys
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'backend/scripts'))
from download_local_runtime import download

SOURCE_REVISION = '7c0f10af3f91ad4048fe9729c470a13ef905d25a'
MODEL_REVISION = '7720683168567eb5a2a4c67f15116c6e29c83ded'
POSE_REVISION = '548b5df25b84d9f4aac0611dfa1c2a7a12f15571'
PARSER_REVISION = '1f80c34dbab321c5730dda5c3fea279fd3e97498'
WEIGHTS = ROOT / 'backend/models/fashn-vton'
ARTIFACTS = [
 ('fashn-ai/fashn-vton-1.5', MODEL_REVISION, 'model.safetensors', 'model.safetensors', 1943668048,
  'd6cd38286885bc29fa487ea9383f80ffeb95862e7747c630d42c5d3c05bdd35a'),
 ('fashn-ai/DWPose', POSE_REVISION, 'yolox_l.onnx', 'dwpose/yolox_l.onnx', 216746733,
  '7860ae79de6c89a3c1eb72ae9a2756c0ccfbe04b7791bb5880afabd97855a411'),
 ('fashn-ai/DWPose', POSE_REVISION, 'dw-ll_ucoco_384.onnx', 'dwpose/dw-ll_ucoco_384.onnx', 134399116,
  '724f4ff2439ed61afb86fb8a1951ec39c6220682803b4a8bd4f598cd913b1843'),
 ('fashn-ai/fashn-human-parser', PARSER_REVISION, 'model.safetensors', 'parser/model.safetensors', 256146352,
  'e43c8c8a9b04f28798f0a4630cf18caa2cdb27a0d454fae43a5716e6f7078244'),
]
TORCH_NAME = 'torch-2.11.0+cu128-cp312-cp312-win_amd64.whl'
TORCH_URL = 'https://download-r2.pytorch.org/whl/cu128/torch-2.11.0%2Bcu128-cp312-cp312-win_amd64.whl'
TORCH_HASH = '7c78215c3af4f62e63f2b2e360f1722fc719b0853c7ac22666483d9810613a4c'
TORCH_SIZE = 2753189216


def resume_torch(workers=4):
    destination = ROOT / 'tmp/wheels' / TORCH_NAME
    old_partial = destination.with_suffix('.whl.ranged-part')
    old_manifest = destination.with_suffix('.whl.ranges.json')
    parts = destination.with_suffix('.whl.parts')
    if old_partial.exists() and old_manifest.exists() and not destination.exists():
        parts.mkdir(parents=True, exist_ok=True)
        chunk = 8 * 1024 * 1024
        identity = dict(url=TORCH_URL, size=TORCH_SIZE, sha256=TORCH_HASH, chunk=chunk)
        manifest = parts / 'source.json'
        if manifest.exists() and json.loads(manifest.read_text()) != identity:
            raise RuntimeError('Partial source changed; preserved original ranges were not modified.')
        manifest.write_text(json.dumps(identity))
        with old_partial.open('rb') as stream:
            for index in json.loads(old_manifest.read_text()):
                if not isinstance(index, int) or not 0 <= index < (TORCH_SIZE + chunk - 1) // chunk:
                    raise RuntimeError('Invalid original range manifest.')
                size = min(chunk, TORCH_SIZE - index * chunk)
                path = parts / str(index)
                if not path.exists():
                    stream.seek(index * chunk); data = stream.read(size)
                    if len(data) != size:
                        raise RuntimeError('Incomplete cached range.')
                    path.write_bytes(data)
        print('Preserved original wheel/manifest; reused completed ranges.', flush=True)
    download(TORCH_URL, destination, TORCH_SIZE, TORCH_HASH, workers)


def weights(workers=4):
    for repo, revision, filename, relative, size, digest in ARTIFACTS:
        download(f'https://huggingface.co/{repo}/resolve/{revision}/{filename}', WEIGHTS / relative, size, digest, workers)
    for name in ['config.json', 'preprocessor_config.json']:
        path = WEIGHTS / 'parser' / name
        if not path.exists():
            with urllib.request.urlopen(f'https://huggingface.co/fashn-ai/fashn-human-parser/resolve/{PARSER_REVISION}/{name}', timeout=30) as response:
                data = response.read(100_000)
            json.loads(data); path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(data)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('target', choices=['torch', 'weights', 'all'])
    parser.add_argument('--workers', type=int, default=4)
    args = parser.parse_args()
    if not 1 <= args.workers <= 16:raise SystemExit('Use 1-16 download workers.')
    if args.target in ['torch', 'all']:
        resume_torch(args.workers)
    if args.target in ['weights', 'all']:
        weights(args.workers)
