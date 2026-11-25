# Garment AI — setup, boundaries and verification

## Architecture

`app/vision.py` defines validated `GarmentAttributes`, a replaceable `VisionProvider` protocol, `LocalQwenVisionProvider`, `RemoteQwenVisionProvider`, and `ManualVisionProvider`. The local adapter calls the real `Qwen2_5_VLForConditionalGeneration.generate` with the uploaded garment image and a structured extraction prompt. Model code is not downloaded/executed with `trust_remote_code`; only official weights/processor files are read locally.

`app/vision_api.py` integrates owner-scoped jobs/reviews with the existing record table. The queue admits at most two tasks, local model inference is serialized, and jobs transition queued → running → succeeded / failed / unavailable. Background work runs in the backend process; it is not a durable distributed worker. A restart marks pending tasks failed and allows a new request. One Uvicorn worker is intended for the local prototype.

The upload endpoint never invokes AI or sends images externally. Local inference never downloads weights from inside an image request. Remote requests use a fixed administrator-configured endpoint, no redirects or inherited proxy credentials, and require the user's per-image opt-in matching the shown destination. Failed or invalid output leaves the private inspiration and manual editor available. No model output automatically creates or changes a design.

The upload screen shows the original image, provider status, explicit Analyze action, progress/errors, all required editable garment fields, approximate color names/swatches, decoration, and uncertainty. **Use reviewed suggestions** persists a separate approved review before applying supported fields to the existing editor. A later **Save draft** persists the design's review reference. Unknown/unsupported values are shown in review and do not overwrite manual editor defaults; users must check those editor choices. Fabric and measurements are not inferred. All visible suggestions must still be checked before tailoring.

## Local setup — Windows PowerShell

Run from `D:\GitHubProjects\SilaiID`. Existing non-AI dependencies remain in `backend/requirements.txt`. Local inference is optional and uses no paid provider.

```powershell
python -m pip --python D:\GitHubProjects\SilaiID\backend\.venv\Scripts\python.exe install torch torchvision --index-url https://download.pytorch.org/whl/cu128
python -m pip --python D:\GitHubProjects\SilaiID\backend\.venv\Scripts\python.exe install -r backend/requirements-vision.txt
backend/.venv/Scripts/python backend/scripts/download_vision_model.py
backend/.venv/Scripts/python -c "import torch; print(torch.__version__, torch.cuda.is_available()); print(torch.cuda.get_device_name(0))"
```

The download is multiple gigabytes. Model files go into ignored `backend/models/qwen2.5-vl-3b`; do not commit them. The checkpoint's [Qwen Research License](https://huggingface.co/Qwen/Qwen2.5-VL-3B-Instruct/raw/main/LICENSE) is non-commercial; commercial product use needs the licensor's permission or a differently licensed replacement provider/model.

Start backend in terminal 1:

```powershell
cd D:\GitHubProjects\SilaiID\backend
$env:VISION_PROVIDER='local'
$env:VISION_DEVICE='cuda'
$env:VISION_QUANTIZATION='4bit'
.\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Terminal 2:

```powershell
cd D:\GitHubProjects\SilaiID\frontend
npm.cmd run dev -- --port 3000
```

Open http://127.0.0.1:3000. Sign in → Create a design → upload photo → **Analyze garment** → edit/approve suggestions → **Use reviewed suggestions** → customize/save → choose approved measurements → confirm/export PDF. A first request loads weights and can take substantially longer than subsequent requests.

`VISION_MODEL_DIR` overrides the absolute weights directory. `VISION_DEVICE=cpu` with `VISION_QUANTIZATION=none` is an explicitly selected, slower path with substantially higher RAM requirements; it is not automatically chosen on a small laptop. Missing packages/weights give an honest unavailable message. GPU/quantization/runtime failures are persisted as failure, not replaced with invented results.

## Optional self-hosted remote GPU

No endpoint or token is assumed to exist. Provision your own compatible server separately; no paid deployment is created by this application. For example, the [official Qwen model card](https://huggingface.co/Qwen/Qwen2.5-VL-3B-Instruct) documents vLLM/SGLang serving.

Set on the backend process only:

```powershell
$env:VISION_PROVIDER='remote'
$env:VISION_REMOTE_URL='https://YOUR-GPU-HOST/v1/chat/completions'
$env:VISION_REMOTE_MODEL='Qwen/Qwen2.5-VL-3B-Instruct'
# Set VISION_REMOTE_TOKEN privately if your own server requires it.
```

HTTPS required except localhost HTTP. The application sends a normalized JPEG data URL only after the checkbox opt-in for the displayed destination. Tokens are never returned to the browser. Remote data handling/retention is the configured operator's responsibility. Availability in status means configuration is valid, not that the server or model has been health-tested. All remote responses are validated with the same schema.

Disable AI explicitly with `$env:VISION_PROVIDER='manual'`. Manual design editing, measurements, PDF generation and saved designs continue to work.

## APIs (all require authentication)

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/v1/vision/status` | Provider/model/availability and destination disclosure; no image sent |
| POST | `/api/v1/inspirations/{id}/analyze` | `{external_opt_in:false}` for local; remote also requires matching `consent_destination`; returns 202 job |
| GET | `/api/v1/vision/jobs/{id}` | Durable owner-scoped status, model provenance, result/error |
| GET | `/api/v1/inspirations/{id}/analysis` | Latest prior job or null; reopens persisted output |
| POST | `/api/v1/inspirations/{id}/analyses/{job_id}/review` | Validated corrected `attributes` plus `approved:true`; returns immutable review |

Existing POST/PATCH design accept optional `analysis_review_id`; the server checks review ownership and inspiration binding. No existing schema/data replacement.

## Automated verification

```powershell
cd D:\GitHubProjects\SilaiID
backend/.venv/Scripts/python -m pytest -q
cd frontend
npm.cmd run typecheck
npm.cmd run build
```

API tests use **explicit test doubles** and a MockTransport. They validate privacy, destination-specific consent, success/failure/manual paths, strict JSON vocabulary, immutable corrected reviews, persistence in a separate SQL session, queue bounds and preservation of the original tailoring workflow. They do not measure Qwen accuracy or count as a real model run. No training, fine-tuning or held-out Bangladeshi garment benchmark is claimed.

Actual local-inference experiment and current results are recorded below after execution, separately from tests. Visual browser QA is only possible when a browser surface is connected; API/build checks cannot establish pixel-perfect browser behavior.

## Observed execution result — 25 November 2026

- Baseline: 4 tests passed before code changes.
- Extended regression/API suite: **11 passed**. These include the four original tests and seven new analysis tests. There is one upstream Starlette/httpx deprecation warning.
- Frontend production build and TypeScript checks: passed with the analysis/review component and existing screens.
- Live HTTP through the frontend proxy: provider status, existing authenticated measurements/designs/private image and historical PDF verified. A missing local runtime correctly returns 503 and keeps manual editing available. Original SQLite records were retained; the services were restarted on ports 8000 and 3000.
- **Real Qwen inference has not run.** Local status reports missing `torch`, `transformers`, `accelerate`, and `bitsandbytes`; official model weights are incomplete. Hardware is present, but hardware detection is not inference evidence.
- Attempted the official CUDA 12.8 PyTorch wheel and Hugging Face weight downloads. Metadata/small files downloaded; full multi-GB transfers stalled at zero bytes. Bounded byte-range probes succeeded and partial resumable transfers were attempted, but runtime/weight installation is not complete. No paid service or remote GPU endpoint was provisioned, and no private photo was sent to an external AI provider.
- Diagnostic transfers were stopped rather than left consuming bandwidth indefinitely. Partial files remain only in ignored local model/temporary directories; they are not deployed, committed, or treated as a ready model. The normal installation commands above are still required to complete the runtime.
- The target is **Qwen/Qwen2.5-VL-3B-Instruct**, local 4-bit NF4. Its generation path is implemented, but CUDA/bitsandbytes/model compatibility and real garment prediction quality remain **unverified** until installation finishes and `evaluate_vision.py` is executed.

To produce actual evidence after setup:

```powershell
cd D:\GitHubProjects\SilaiID
$env:VISION_PROVIDER='local'
$env:VISION_DEVICE='cuda'
$env:VISION_QUANTIZATION='4bit'
backend/.venv/Scripts/python backend/scripts/evaluate_vision.py PATH_TO_YOUR_GARMENT_PHOTO.jpg --output tmp/real-vision-evaluation.json
```

This command fails honestly if the runtime/weights are unavailable. Only a successful real run writes `real_inference:true`; no fixture result or API mock is used. A single image is an execution check, not an accuracy evaluation. Use consented/lawfully obtained garment photographs and a separate annotated set for a meaningful held-out benchmark.
