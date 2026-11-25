"""Run REAL model inference explicitly; never substitutes fixture predictions."""
import argparse
import hashlib
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.vision import get_vision_provider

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
    start=time.monotonic()
    result=provider.analyze(args.image)
    report=dict(provider=status.provider,model=status.model,real_inference=True,
                image_sha256=hashlib.sha256(args.image.read_bytes()).hexdigest(),
                elapsed_seconds=round(time.monotonic()-start,2),attributes=result.model_dump(),
                note='Single-image execution check, not a validated garment accuracy benchmark.')
    if args.output:
        args.output.parent.mkdir(parents=True,exist_ok=True)
        args.output.write_text(json.dumps(report,indent=2),encoding='utf-8')
    print(json.dumps(report,indent=2))
