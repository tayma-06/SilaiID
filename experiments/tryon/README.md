# Local FASHN research proof of concept

Actual run on 2026-11-26: **real weights loaded and CUDA inference succeeded**. Job `e6701c2376d2185f7fc6d610508bd9c9`, public permissioned evaluation images 09 (person) and 03 (garment). No external inference or image upload occurred.

| Evidence | Value |
|---|---|
| Model | fashn-ai/fashn-vton-1.5, revision 7720683168567eb5a2a4c67f15116c6e29c83ded |
| Source | 7c0f10af3f91ad4048fe9729c470a13ef905d25a |
| GPU | NVIDIA GeForce RTX 5050 Laptop GPU, compute 12.0, 8,546,484,224 bytes total |
| Runtime | Python 3.12, torch 2.11.0+cu128, torchvision 0.26.0+cu128, bf16 |
| Other dependencies | transformers 4.57.1, onnxruntime 1.23.2, fashn-human-parser 0.1.1 |
| Device allocation | CPU pose/parser, CUDA diffusion; CUDA kernel check passed |
| Actual load / inference | 14.781 / 47.531 seconds |
| Worker / controller total | 87.828 / 91.532 seconds |
| Peak Torch allocated / reserved | 2,919,913,472 / 3,688,890,368 bytes; excludes other processes and non-Torch allocation |
| Settings | one-pieces, flat-lay, 20 steps, seed 42 |
| Actual output | 485×864 PNG, SHA-256 baef53eeecbf27dfd9c4200501fb9836bf3344956c6019445bdfb6fd0f3d5ba8 |

The output was visually inspected: the star pattern transferred, but patterned background-like material contaminated the garment and sleeve appearance changed. This proves execution, not faithful customization or fitting. The sample background is cluttered. A larger permissioned paired evaluation and clean garment inputs are required before integration. **Visualization — not a fitting guarantee.** The customer website does not currently offer this POC as a product feature.

## Licensing and isolation

The [VTON model/source](https://github.com/fashn-AI/fashn-vton-1.5) is Apache-2.0; [DWPose](https://huggingface.co/fashn-ai/DWPose) is Apache-2.0. The [human parser](https://github.com/fashn-AI/fashn-human-parser) inherits the [NVIDIA SegFormer license](https://github.com/NVlabs/SegFormer/blob/master/LICENSE), including noncommercial research/evaluation restrictions. The full pipeline is therefore not cleared for commercial deployment. Image permission records are in `sample-permissions.json`; copyright permission does not constitute a model release or commercial clearance.

Separate ignored environment `backend/.venv-tryon` and `backend/models` preserve working Qwen/app dependencies. All large weights were SHA-256 verified. No private images, generated images, models or environments belong in git. Offline worker environment prevents model downloads; staging weights and preprocessing on CPU reduces GPU pressure. Do not run this concurrently with Qwen on the 8 GB GPU.

## Run with the installed local environment (PowerShell, repository root)

```powershell
# Completed files are reused; only use download if artifacts are missing.
backend/.venv/Scripts/python experiments/tryon/download_runtime.py --help
$job = backend/.venv/Scripts/python experiments/tryon/poc.py create --person data/evaluation/images/commons-09.jpg --garment data/evaluation/images/commons-03.jpg --permissions experiments/tryon/sample-permissions.json --category one-pieces --steps 20
backend/.venv/Scripts/python experiments/tryon/poc.py run $job
backend/.venv/Scripts/python experiments/tryon/poc.py status $job
Start-Process "tmp/tryon-jobs/$job/preview.html"
# From another terminal while running:
backend/.venv/Scripts/python experiments/tryon/poc.py cancel $job
# Deletes only the isolated job copies, output and logs; original samples remain.
backend/.venv/Scripts/python experiments/tryon/poc.py delete $job
```

Progress reports actual phases/sampling steps. Failed/cancelled jobs never publish a successful preview. Deletion refuses unsafe identifiers/paths and waits for the controller. Retry creates a fresh job. Tests use process doubles for lifecycle errors/cancellation and explicitly do not establish inference quality.

Fresh installation requires Python 3.12, the verified CUDA wheel and matching torchvision, `requirements.txt`, plus the pinned official source at `backend/models/fashn-source` (source imports are configured by the worker). Download official source revision above, rather than an unpinned main branch. The runtime downloader contains pinned model/pose/parser revisions and expected hashes and resumes interrupted ranges. Existing installation and completed downloads should be retained.
