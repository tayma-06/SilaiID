"""Actual pinned FASHN inference worker, exclusively local and offline.

CPU pose/parser and CPU checkpoint staging reduce competing GPU allocations.
The unchanged diffusion model runs on CUDA at native resolution/bfloat16.
"""
import importlib.metadata
import json
import sys
import time
from pathlib import Path

from poc import ROOT, write_json, validate_output_image
from download_runtime import ARTIFACTS, WEIGHTS, SOURCE_REVISION, MODEL_REVISION


def infer(folder):
    started = time.monotonic();report = dict(real_inference=False, weights_loaded=False, model='fashn-ai/fashn-vton-1.5',
        source_revision=SOURCE_REVISION, model_revision=MODEL_REVISION, error=None, external=False,
        purpose='isolated research/evaluation; parser is non-commercial', progress_type='actual sampling steps')
    try:
        write_json(folder / 'progress.json', dict(phase='checking_runtime_and_hashes', progress=1))
        import hashlib
        import torch
        from PIL import Image
        from download_local_runtime import sha256
        report['environment'] = {name: importlib.metadata.version(name) for name in
            ['torch','torchvision','onnxruntime','transformers','fashn-human-parser','safetensors']}
        report['cuda_build'] = torch.version.cuda
        if not torch.cuda.is_available():
            raise RuntimeError('CUDA PyTorch is not available in the isolated environment. No CPU fallback was used.')
        if not torch.cuda.is_bf16_supported():
            raise RuntimeError('This experiment requires a CUDA device with bfloat16 support.')
        report['device'] = torch.cuda.get_device_name(0)
        report['capability'] = torch.cuda.get_device_capability(0)
        report['memory_before'] = dict(zip(['free_bytes','total_bytes'], torch.cuda.mem_get_info()))
        # A real CUDA kernel verifies that this wheel supports the GPU architecture.
        torch.ones(4, device='cuda').sum().item();torch.cuda.synchronize()
        report['cuda_kernel_verified'] = True
        torch.cuda.reset_peak_memory_stats()
        for _, _, _, relative, size, digest in ARTIFACTS:
            path = WEIGHTS / relative
            if not path.is_file() or path.stat().st_size != size or sha256(path) != digest:
                raise RuntimeError('Missing or unverified checkpoint: ' + relative)
        sys.path.insert(0, str(ROOT / 'backend/models/fashn-source/src'))
        import fashn_vton.pipeline as upstream
        from fashn_vton.dwpose import DWposeDetector
        from fashn_vton.tryon_mmdit import TryOnModel
        from fashn_vton.utils import load_checkpoint
        from fashn_human_parser import FashnHumanParser

        class ResearchPipeline(upstream.TryOnPipeline):
            def _setup_tryon_model(self):
                # No pickle checkpoint or network code: only pinned safetensors.
                self.tryon_model = TryOnModel()
                checkpoint = load_checkpoint(str(WEIGHTS / 'model.safetensors'), device='cpu')
                self.tryon_model.load_state_dict(checkpoint);del checkpoint
                self.tryon_model.to(self.device, dtype=self.inference_dtype).eval()

            def _setup_pose_model(self):
                self.pose_model = DWposeDetector(checkpoints_dir=str(WEIGHTS / 'dwpose'), device='cpu')

            def _setup_hp_model(self):
                self.hp_model = FashnHumanParser(model_id=str(WEIGHTS / 'parser'), device='cpu')

        # Report actual completed diffusion steps without changing sampler math.
        def sampling_progress(iterable, total=None, **kwargs):
            for index, value in enumerate(iterable):
                yield value
                write_json(folder / 'progress.json', dict(phase=f'completed_sampling_{index + 1}_of_{total}', progress=30 + int(60 * (index+1) / (total or 1))))
        upstream.tqdm = sampling_progress
        write_json(folder / 'progress.json', dict(phase='loading_actual_weights', progress=10))
        load_started = time.monotonic()
        pipeline = ResearchPipeline(weights_dir=str(WEIGHTS), device='cuda:0')
        torch.cuda.synchronize();report['load_seconds'] = round(time.monotonic() - load_started, 3)
        report['weights_loaded'] = True
        report['dtype'] = str(pipeline.inference_dtype)
        # Diagnose numerical failures before PIL can silently cast NaN to black.
        original_forward = pipeline.tryon_model.forward_for_cfg
        report['finite_sampling_steps'] = 0
        def checked_forward(*args, **kwargs):
            if not torch.isfinite(args[0]).all().item():
                raise RuntimeError('Non-finite diffusion input at sampling step '+str(report['finite_sampling_steps']+1))
            prediction=original_forward(*args, **kwargs)
            for name,value in prediction.items():
                if not torch.isfinite(value).all().item():
                    raise RuntimeError('Non-finite model '+name+' at sampling step '+str(report['finite_sampling_steps']+1))
            report['finite_sampling_steps']+=1
            return prediction
        pipeline.tryon_model.forward_for_cfg=checked_forward
        state = json.loads((folder / 'state.json').read_text())
        write_json(folder / 'progress.json', dict(phase='pose_and_parser_preprocessing_cpu', progress=25))
        inference_started = time.monotonic()
        with Image.open(folder / 'person.png') as person, Image.open(folder / 'garment.png') as garment:
            result = pipeline(person_image=person.convert('RGB'), garment_image=garment.convert('RGB'),
                              category=state['category'], garment_photo_type='flat-lay', num_samples=1,
                              num_timesteps=state['steps'], seed=state['seed'], segmentation_free=True)
        torch.cuda.synchronize()
        report.update(inference_seconds=round(time.monotonic() - inference_started, 3),
                      peak_torch_allocated_bytes=torch.cuda.max_memory_allocated(),
                      peak_torch_reserved_bytes=torch.cuda.max_memory_reserved(),
                      preprocessing_device='CPU (DWPose and FASHN human parser)', diffusion_device='cuda:0',
                      settings=dict(category=state['category'],garment_photo_type='flat-lay',steps=state['steps'],seed=state['seed']))
        if not result.images:
            raise RuntimeError('The actual model returned no image.')
        write_json(folder / 'progress.json', dict(phase='saving_generated_image', progress=95))
        result.images[0].save(folder / 'result.partial.png')
        report['output_channel_stddev']=validate_output_image(folder/'result.partial.png')
        (folder / 'result.partial.png').replace(folder / 'result.png')
        report.update(real_inference=True, output_size=list(result.images[0].size),
                      output_sha256=hashlib.sha256((folder / 'result.png').read_bytes()).hexdigest())
    except Exception as exc:
        report['error'] = type(exc).__name__ + ': ' + str(exc)
        print(report['error'], flush=True)
    report['total_seconds'] = round(time.monotonic() - started, 3)
    write_json(folder / 'worker-result.json', report)
    return 0 if report['real_inference'] else 1


if __name__ == '__main__':
    sys.path.insert(0, str(ROOT / 'backend/scripts'))
    raise SystemExit(infer(Path(sys.argv[1]).resolve()))
