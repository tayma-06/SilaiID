"""Read-only diagnostics; never installs packages or downloads weights."""
import argparse
import importlib.metadata
import importlib.util
import json
import platform
import subprocess
import sys
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]

def command(args):
    try:
        r=subprocess.run([str(a) for a in args],capture_output=True,text=True,timeout=20)
        return {'exit_code':r.returncode,'stdout':r.stdout.strip(),'stderr':r.stderr.strip()}
    except Exception as exc:return {'error':type(exc).__name__+': '+str(exc)}

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--output',type=Path);args=p.parse_args()
    packages={}
    for name in ['torch','torchvision','transformers','accelerate','bitsandbytes','fastapi','httpx','sqlmodel','pillow']:
        try:packages[name]=importlib.metadata.version(name)
        except importlib.metadata.PackageNotFoundError:packages[name]=None
    torch_info={'installed':packages['torch'] is not None,'cuda_build':None,'cuda_available':False}
    if torch_info['installed']:
        try:
            import torch
            torch_info.update(cuda_build=torch.version.cuda,cuda_available=torch.cuda.is_available(),version=torch.__version__)
            if torch.cuda.is_available():torch_info.update(device=torch.cuda.get_device_name(0),capability=torch.cuda.get_device_capability(0))
        except Exception as exc:torch_info['import_error']=type(exc).__name__+': '+str(exc)
    report=dict(python=sys.version,executable=sys.executable,os=platform.platform(),packages=packages,torch=torch_info,
        gpu=command(['nvidia-smi','--query-gpu=name,memory.total,memory.free,driver_version','--format=csv,noheader']),
        nvidia_smi=command(['nvidia-smi']))
    runtime=ROOT/'backend/models/llama-b12719/llama-server.exe'
    if runtime.exists():report['llama_runtime']={'version':command([runtime,'--version']),'devices':command([runtime,'--list-devices'])}
    report['initial_failure_cause']='No torch/transformers runtime was installed and no complete weight shards existed. Installation/download never finished; there was no attempted model load, CUDA kernel failure, or out-of-memory failure to diagnose in the original attempt.'
    text=json.dumps(report,indent=2)
    if args.output:args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(text,encoding='utf-8')
    print(text)
