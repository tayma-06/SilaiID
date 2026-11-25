"""Pinned, resumable, checksum-verified local Qwen/llama.cpp downloads.

No installation, process launch, credentials, or user-image transmission.
"""
import argparse
import concurrent.futures
import hashlib
import json
import threading
import time
import urllib.request
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
REVISION='5037fcf163dd95d1e41d1974465f0898ed108ca2'
MODEL_REPO='ggml-org/Qwen2.5-VL-3B-Instruct-GGUF'
FILES=[
 ('Qwen2.5-VL-3B-Instruct-Q4_K_M.gguf',1929901056,'d02fe9b69ad8cadbbd228e387667af66612c44bed29ffc8eb1e7caf9ac486c12'),
 ('mmproj-Qwen2.5-VL-3B-Instruct-Q8_0.gguf',844757728,'980c9b2f78c04e6cff93d277ada09e768394f112d75db3b4e9dea8a69f9fb904')]

def sha256(path):
    h=hashlib.sha256()
    with path.open('rb') as source:
        for block in iter(lambda:source.read(8*1024*1024),b''):h.update(block)
    return h.hexdigest()

def download(url,destination,size,checksum=None,workers=12):
    destination=Path(destination);destination.parent.mkdir(parents=True,exist_ok=True)
    if destination.is_file() and destination.stat().st_size==size and (not checksum or sha256(destination)==checksum):
        print('Verified existing',destination.name,flush=True);return
    chunk=8*1024*1024;count=(size+chunk-1)//chunk
    parts=destination.with_suffix(destination.suffix+'.parts');parts.mkdir(exist_ok=True)
    identity=dict(url=url,size=size,sha256=checksum,chunk=chunk)
    manifest=parts/'source.json'
    if manifest.exists() and json.loads(manifest.read_text())!=identity:raise RuntimeError('Partial download source changed')
    manifest.write_text(json.dumps(identity))
    completed=sum(1 for i in range(count) if (parts/str(i)).is_file() and (parts/str(i)).stat().st_size==min(chunk,size-i*chunk))
    counter=completed;lock=threading.Lock();start=time.monotonic()
    print(destination.name,round(size/1024**3,2),'GiB;',completed,'/',count,'ranges cached',flush=True)
    def fetch(i):
        nonlocal counter
        lo=i*chunk;hi=min(size-1,lo+chunk-1);target=parts/str(i)
        if target.is_file() and target.stat().st_size==hi-lo+1:return
        for attempt in range(4):
            try:
                req=urllib.request.Request(url,headers={'Range':f'bytes={lo}-{hi}','User-Agent':'silaiD-local-model-setup/1.0'})
                with urllib.request.urlopen(req,timeout=60) as response:
                    if response.status!=206 or response.headers.get('Content-Range')!=f'bytes {lo}-{hi}/{size}':
                        raise RuntimeError('Host did not honor the bounded byte range')
                    data=response.read(hi-lo+2)
                if len(data)!=hi-lo+1:raise RuntimeError('Incomplete range')
                temporary=parts/(str(i)+'.tmp');temporary.write_bytes(data);temporary.replace(target)
                with lock:
                    counter+=1
                    if counter%12==0 or counter==count:print(destination.name,f'{counter}/{count} ({counter/count:.0%}), {time.monotonic()-start:.0f}s',flush=True)
                return
            except Exception as exc:
                if attempt==3:raise RuntimeError(f'Range {i} failed: {type(exc).__name__}: {exc}') from exc
                time.sleep(attempt+1)
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as pool:list(pool.map(fetch,range(count)))
    temporary=destination.with_suffix(destination.suffix+'.assembling')
    with temporary.open('wb') as output:
        for i in range(count):
            with (parts/str(i)).open('rb') as source:
                for block in iter(lambda:source.read(1024*1024),b''):output.write(block)
    digest=sha256(temporary)
    if checksum and digest!=checksum:raise RuntimeError('SHA-256 verification failed; no model installed')
    temporary.replace(destination)
    print('Complete',destination.name,'SHA256',digest,flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('target',choices=['runtime','model','projector','all']);parser.add_argument('--workers',type=int,default=12)
    args=parser.parse_args()
    if not 1<=args.workers<=16:raise SystemExit('Use 1–16 download workers')
    if args.target in ['runtime','all']:
        download('https://github.com/ggml-org/llama.cpp/releases/download/b12719/llama-b12719-bin-win-vulkan-x64.zip',
                 ROOT/'models'/'llama-b12719-bin-win-vulkan-x64.zip',39090153,workers=args.workers)
    for index,(name,size,digest) in enumerate(FILES):
        if args.target in ['all', 'model' if index==0 else 'projector']:
            download(f'https://huggingface.co/{MODEL_REPO}/resolve/{REVISION}/{name}',ROOT/'models'/'qwen-gguf'/name,size,digest,args.workers)
