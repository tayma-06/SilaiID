"""Run REAL model inference explicitly; never substitutes fixture predictions."""
import argparse
import hashlib
import json
import os
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.vision import get_vision_provider
from vision_measurement import measured_inference

if __name__ == '__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('image',type=Path)
    parser.add_argument('--output',type=Path)
    args=parser.parse_args()
    provider=get_vision_provider();status=provider.status()
    if status.external:
        raise SystemExit('This CLI is local-only. Use the authenticated UI for remote consent.')
    if not status.available:
        raise SystemExit(status.reason)
    measurement=measured_inference(provider,args.image)
    report=dict(provider=status.provider,model=status.model,real_inference=measurement['attributes'] is not None,
                device='Vulkan1 / NVIDIA RTX 5050 (see verified launch log)' if status.provider=='local-server' else os.getenv('VISION_DEVICE','cuda'),
                image_sha256=hashlib.sha256(args.image.read_bytes()).hexdigest(),
                **measurement,
                note='Single-image execution check, not a validated garment accuracy benchmark.')
    if args.output:
        args.output.parent.mkdir(parents=True,exist_ok=True)
        args.output.write_text(json.dumps(report,indent=2),encoding='utf-8')
    print(json.dumps(report,indent=2))
    if report['error']:raise SystemExit(1)
