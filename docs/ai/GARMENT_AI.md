# Garment AI — setup, boundaries and verification

## Architecture

`app/vision.py` defines validated `GarmentAttributes`, a replaceable `VisionProvider` protocol, `HostedVisionProvider`, `RemoteQwenVisionProvider`, `LocalQwenVisionProvider`, and `ManualVisionProvider`. The hosted adapter uses a managed multimodal API with the uploaded garment image. The local adapter calls the real `Qwen2_5_VLForConditionalGeneration.generate` with the uploaded garment image and a structured extraction prompt. Model code is not downloaded/executed with `trust_remote_code`; only official weights/processor files are read locally.

`app/vision_api.py` integrates owner-scoped jobs/reviews with the existing record table. The queue admits at most two tasks, local model inference is serialized, and jobs transition queued → running → succeeded / failed / unavailable. Background work runs in the backend process; it is not a durable distributed worker. A restart marks pending tasks failed and allows a new request. One Uvicorn worker is intended for the local prototype.

The upload endpoint never invokes AI or sends images externally. Local inference never downloads weights from inside an image request. Remote requests use a fixed administrator-configured endpoint, no redirects or inherited proxy credentials, and require the user's per-image opt-in matching the shown destination. Failed or invalid output leaves the private inspiration and manual editor available. No model output automatically creates or changes a design. When the model returns only one color, a central-region color check can add one clearly labelled "Possible second color" plus an uncertainty note for split or color-blocked garments.

The upload screen shows the original image, provider status, explicit Analyze action, progress/errors, all required editable garment fields, approximate color names/swatches, decoration, and uncertainty. Split and color-blocked garments can return several visible colors; the reviewer chooses which one becomes the design color. **Use reviewed suggestions** persists a separate approved review before applying supported fields to the existing editor. A later **Save draft** persists the design's review reference. Unknown/unsupported values are shown in review and do not overwrite manual editor defaults; users must check those editor choices. Fabric and measurements are not inferred. All visible suggestions must still be checked before tailoring.

## Live hosted AI

Set `VISION_PROVIDER=hosted` on the backend and provide one private key. `hosted` picks the first available key in this order (as checked on 13 December 2026):

1. `GROQ_API_KEY` — `https://api.groq.com/openai/v1/chat/completions` with `qwen/qwen3.8-27b`. Groq's [vision guide](https://console.groq.com/docs/vision) confirms text + image input, base64 data URLs and JSON mode; this is the fast default when a Groq key exists.
2. `XAI_API_KEY` or `GROK_API_KEY` — `https://api.grok.com/v1/responses` with `grok-4.7`. xAI's [image-understanding guide](https://docs.x.ai/docs/guides/image-understanding) uses the Responses API with `input_image` / `input_text`; `GROK_API_KEY` is treated as an alias.
3. `GEMINI_API_KEY` or `VISION_API_KEY` — `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions` with `gemini-3.5-flash-lite`. Render also sets `VISION_REMOTE_MODEL=gemini-3.5-flash-lite` for this documented deployment.
4. `OPENAI_API_KEY` — `https://api.openai.com/v1/chat/completions` with `gpt-4o-mini`.

Set `VISION_PROVIDER` to `groq`, `grok`/`xai`, `gemini`, or `openai` to force one. `VISION_REMOTE_MODEL` is applied only when the selected vendor is Gemini, so Render's `gemini-3.5-flash-lite` value cannot pair a Gemini model ID with a Groq/xAI/OpenAI endpoint. Keys stay server-side only; `/api/v1/vision/status` exposes `vendor`, model and destination but never the key.

`VISION_PROVIDER=auto` selects the hosted provider when any hosted key exists and otherwise falls back to the loopback GPU server. In Render, the Blueprint sets `hosted` and asks for provider keys through `sync: false`. As before, the browser shows the exact destination and requires per-image `external_opt_in` plus matching `consent_destination`; no automatic image sharing. The hosted request timeout is 60 seconds; invalid output still fails into manual editing.

## Working local setup — Windows PowerShell

Use the verified Vulkan runtime and exact three-terminal commands in [REAL_INFERENCE_REPORT.md](REAL_INFERENCE_REPORT.md#run-locally). Set `VISION_PROVIDER=local-server`. This route loads the completed GGUF model and matching vision projector on Vulkan1; it does not need PyTorch.

### Commercially usable model option (7B, Apache-2.0)

The verified default is Qwen2.5-VL **3B**, which is under the non-commercial Qwen Research License. As checked on 12 December 2026, the Hugging Face model cards for [Qwen2.5-VL-7B-Instruct](https://huggingface.co/Qwen/Qwen2.5-VL-7B-Instruct) and its [ggml-org GGUF](https://huggingface.co/ggml-org/Qwen2.5-VL-7B-Instruct-GGUF) list **apache-2.0**, so 7B is the swap for commercial use. Read the LICENSE file in the repository you download before relying on it; this is not legal advice.

The 7B Q4_K_M file is about 4.7 GB plus the projector. It should fit an 8 GB GPU at the current 8192 context but has **not been run or evaluated here**. Re-run the 10-image evaluation before claiming accuracy.

```powershell
# Download (multi-GB; needs explicit approval). Place both files in backend/models/qwen-gguf/
huggingface-cli download ggml-org/Qwen2.5-VL-7B-Instruct-GGUF Qwen2.5-VL-7B-Instruct-Q4_K_M.gguf mmproj-Qwen2.5-VL-7B-Instruct-Q8_0.gguf --local-dir backend/models/qwen-gguf
# Terminal 1
& .\backend\scripts\start_local_vision.ps1 -Model 7B
# Terminal 2 (backend) — must match the launcher's model size
$env:VISION_PROVIDER='local-server'; $env:VISION_LOCAL_MODEL='7B'
```

## Alternative PyTorch setup (not verified here)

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

Real Qwen inference now **has run**, using llama.cpp b12719 Vulkan on the RTX 5050 rather than the incomplete PyTorch installation. Both GGUF files passed SHA-256 verification without redownloading. The local-server provider uses the existing VisionProvider abstraction, validates schema-constrained output and rejects non-loopback destinations.

See [the complete execution report](REAL_INFERENCE_REPORT.md) for raw smoke evidence, GPU/timing measurements, licensing restrictions, the successful real React/API/PDF workflow and remaining limitations. Backend tests: 12 passed. TypeScript and production build passed. Opt-in live frontend integration: 1 passed. The generated PDF was rendered and visually inspected; native frontend visual inspection remains blocked by the absence of a connected browser.

The [ten-image evaluation](../../data/evaluation/REPORT.md) produced ten valid outputs, but exact accuracies were only 50% category, 30% neckline, 40% sleeve length and 50% silhouette. Do not treat schema validation as visual accuracy. These are assistant visual labels, not independently adjudicated human ground truth. No training or tuning was performed.

The earlier unsuccessful download phase is historical: PyTorch and the original safetensors remain incomplete, but are no longer required for the working local-server route. No CUDA build compatibility failure was observed. Private records and partial downloads were preserved; no external AI provider was used.
