"""Explicit download step. Never invoked by uploads or inference requests."""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.vision import DEFAULT_MODEL_DIR, MODEL_ID

if __name__ == '__main__':
    from huggingface_hub import snapshot_download
    destination = Path(os.getenv('VISION_MODEL_DIR', str(DEFAULT_MODEL_DIR))).resolve()
    snapshot_download(MODEL_ID, local_dir=str(destination), allow_patterns=[
        '*.json','*.safetensors','*.txt','*.model','*.jinja','LICENSE','README.md'], max_workers=2)
    print('Model downloaded to',destination)
