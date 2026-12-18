# Milestone 1: real local inference verification

Verified 25 November 2026. No new product studios, schema migrations, private-photo transfers to external providers, paid services or GitHub pushes were performed.

## Environment and recovered installation

- Windows 11, Python 3.12.10, Node 24.15.0; NVIDIA RTX 5050 Laptop, driver 595.95, 8151 MiB VRAM (7910 MiB free before loading).
- PyTorch is absent. The earlier blocker was incomplete large downloads, not an observed CUDA incompatibility. The incomplete CUDA wheel and original weights were preserved; no repeated PyTorch installation was attempted.
- Working route: llama.cpp **b12719**, commit `22b99122e`, Windows x64 Vulkan. Both language model and vision projector run on **Vulkan1: NVIDIA GeForce RTX 5050 Laptop**; Vulkan0 is integrated AMD.
- GGUF repository: `ggml-org/Qwen2.5-VL-3B-Instruct-GGUF`, revision `5037fcf163dd95d1e41d1974465f0898ed108ca2`. Q4_K_M language model with matching Q8_0 vision projector, actually loaded together.
- Model: 1,929,901,056 bytes; SHA-256 `d02fe9b69ad8cadbbd228e387667af66612c44bed29ffc8eb1e7caf9ac486c12`.
- Projector: 844,757,728 bytes; SHA-256 `980c9b2f78c04e6cff93d277ada09e768394f112d75db3b4e9dea8a69f9fb904`.
- Both complete files were hash-verified again without downloading. Resumable parts remain local and ignored by Git.
- Runtime ZIP observed SHA-256: `063ddd2a5daf02652ae5938068b56a8a5124a11a0a41f700bd7c09b624173e55`; this is an observed digest, not an independently authenticated upstream checksum.

Runtime is [MIT licensed](https://raw.githubusercontent.com/ggml-org/llama.cpp/b12719/LICENSE). The [GGUF conversion](https://huggingface.co/ggml-org/Qwen2.5-VL-3B-Instruct-GGUF) metadata says Apache-2.0, but the upstream 3B checkpoint has a [Qwen Research License](https://huggingface.co/Qwen/Qwen2.5-VL-3B-Instruct/raw/main/LICENSE) restricting commercial use. Conservatively retain upstream restrictions; obtain permission or replace the model before commercial deployment.

## Actual prediction and timing

[Raw smoke output and validated JSON](../../data/evaluation/smoke-test.json) record real image inference, not a fixture. Image `commons-08.jpg` is permissioned and attributed in [sources.json](../../data/evaluation/sources.json).

Actual smoke prediction: **kurti, A-line, round neckline, three-quarter sleeves, straight sleeve style, red, solid, embroidery/plain**. The model flagged neckline, sleeve length/style, pattern, colors and decoration as uncertain. The manual image label has a collar and an obscured silhouette: this prediction needs correction. Subsequent real requests differed on silhouette; suggestions are not guaranteed deterministic across request/image normalization paths.

- Server startup to ready: about **23.9 seconds**; model/projector loading about **20.4 seconds**, from runtime logs.
- First smoke wall time: **67.781 seconds**. Runtime reported prompt processing 62.528 seconds and generation 4.533 seconds, 325 generated tokens (71.48 tokens/s).
- Peak observed whole-device VRAM: **3184 MiB**, utilization **100%**. These are sampled NVIDIA device observations, including loaded weights and other GPU processes, not an exclusive allocation measurement.
- Warm ten-image evaluation: **59.141 seconds total**, 4.625–11.954 seconds per image. Prompt caching was disabled; model residency and shader warmup affect timing.
- Settings: 8192 context, one slot, 512 maximum image tokens, temperature zero, schema-constrained output. These controls validate format, not visual correctness; grounding is not claimed.

## Application workflow

The opt-in React integration test passed using actual HTTP through the Next frontend proxy and the running GPU model. It registered an account, saved approved measurements, uploaded a licensed photograph, queued analysis, retrieved suggestions, changed round neckline to **Square**, approved the review, applied it, saved the design, confirmed a version, and downloaded the PDF.

Original predictions were retained separately from the approved correction. Real design `4ebc8c0a4faa1bb426f5c5b8`, job `b67af6a464aa0c3ebc919d9b`, review `eac3c627a3e7e083d96982ec` were persisted in the existing SQLite database. [Retained workflow evidence](../../data/evaluation/workflow-evidence.json) includes a separate SQLite connection and successful authenticated retrieval after restarting the backend; the original prediction and corrected review remained distinct. Additional local evidence: `tmp/real-ui-evidence.json`. PDF: `tmp/real-ui-card.pdf`, one page, 2697 bytes. Its rendered page was visually inspected: Square neckline, three-quarter sleeves, straight silhouette, bust 90 cm, waist 75 cm and hip 100 cm appear correctly without clipping.

This was **React/jsdom integration**, not a native browser visual test. Download and object-URL mechanics were simulated; HTTP, predictions, reviews, database and PDF bytes were real. No connected browser surface was available. Open the localhost page for final visual acceptance.

## Evaluation and tests

[Ten-image report](../../data/evaluation/REPORT.md), [frozen labels](../../data/evaluation/labels.json), and [raw per-image predictions](../../data/evaluation/predictions.jsonl) retain errors and uncertainty. Labels were visually assigned before inference; SHA-256 `dc0232828bc13349c68fce552fbf501f927a0e80d98205b7127798c022c1df31`.

| Field | Exact matches |
|---|---:|
| Garment category | 5/10 |
| Neckline | 3/10 |
| Sleeve length | 4/10 |
| Silhouette | 5/10 |
| Category with kurti/kameez grouped | 7/10 |

All ten outputs validated; no inference errors. This convenience set contains nine photographs and one illustration, two related photo-shoot images, subjective labels and no independent human adjudication. It is not a representative benchmark. No training or prompt tuning on these labels was performed. Accuracy is inadequate for unattended tailoring; corrections and approval remain necessary.

- Backend pytest: **12 passed**, one upstream Starlette/httpx deprecation warning.
- TypeScript: **passed**.
- Production Next build: **passed**.
- Opt-in live React/Vitest integration: **1 passed**, no mocked predictions. Vitest uses ESM configuration; its FormData bridge converts jsdom auth forms to real HTTP multipart requests.

Real GPU execution and the application path are verified. Native browser visual acceptance, independent evaluation labels, stronger garment accuracy, and commercial model permission remain unresolved. No claim of production readiness or completion of later milestones is made.

## Run locally

Three PowerShell terminals, each starting from `D:\GitHubProjects\SilaiID`:

```powershell
& .\backend\scripts\start_local_vision.ps1
```

```powershell
cd backend
$env:VISION_PROVIDER='local-server'
.\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```powershell
cd frontend
npm.cmd run dev
# Or: npm.cmd run build; npm.cmd run start
```

Open **http://127.0.0.1:3000**. API docs: http://127.0.0.1:8000/docs. SQLite initializes automatically; retain `backend/silaiid.db`. Copy `.env.example` to root `.env` or `backend/.env` to auto-load settings. For this GPU demo explicitly set `VISION_PROVIDER=local-server`; unset now means `auto` (hosted key if present, otherwise loopback server).

Register through **Sign in / Create my workspace**. Save approved measurements in **My SilaiID**; then **Design Studio → upload → Analyze garment → correct → approve → Use reviewed suggestions → customize → Save draft → Review my design → Confirm design & measurements → Download tailoring card**.

```powershell
# From repository root; all services running for the live test:
backend/.venv/Scripts/python -m pytest -q backend/tests
$env:VISION_PROVIDER='local-server'
backend/.venv/Scripts/python backend/scripts/evaluate_garments.py
cd frontend
npm.cmd run typecheck
$env:RUN_REAL_VISION_TESTS='1'
npm.cmd run test:real
npm.cmd run build
```

The live test creates a new test account/design; without the opt-in variable it is skipped. Do not count a skipped test as real verification. The downloader only needs running on a fresh or incomplete installation; completed model files in this checkout are ready.
