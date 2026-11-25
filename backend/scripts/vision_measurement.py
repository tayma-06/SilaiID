"""Explicit local evaluation telemetry; not called for private application jobs."""
import subprocess
import threading
import time

def gpu_sample():
    try:
        r=subprocess.run(['nvidia-smi','--query-gpu=memory.used,utilization.gpu','--format=csv,noheader,nounits'],capture_output=True,text=True,timeout=5)
        row=r.stdout.splitlines()[0].split(',')
        return {'used_mib':int(row[0].strip()),'utilization_percent':int(row[1].strip())}
    except (OSError,subprocess.SubprocessError,ValueError,IndexError):return None

def measured_inference(provider,image):
    stop=threading.Event();samples=[]
    def watch():
        while not stop.is_set():
            sample=gpu_sample()
            if sample:samples.append(sample)
            stop.wait(.75)
    watcher=threading.Thread(target=watch,daemon=True);watcher.start();started=time.monotonic()
    result=None;error=None
    try:result=provider.analyze(image)
    except Exception as exc:error={'type':type(exc).__name__,'message':str(exc)}
    finally:stop.set();watcher.join(timeout=6)
    trace=provider.trace() if hasattr(provider,'trace') else {}
    return dict(elapsed_seconds=round(time.monotonic()-started,3),attributes=result.model_dump() if result else None,
                error=error,raw_model_output=trace.get('raw_output'),timings=trace.get('timings'),usage=trace.get('usage'),
                resource_usage={'gpu_sample_count':len(samples),'gpu_peak_used_mib':max((x['used_mib'] for x in samples),default=None),
                    'gpu_peak_utilization_percent':max((x['utilization_percent'] for x in samples),default=None),
                    'note':'nvidia-smi whole-device observations, including the loaded model and any other GPU processes; not per-request exclusive allocation.'})
