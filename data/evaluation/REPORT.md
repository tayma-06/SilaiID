# Real garment inference: ten-image evaluation

Model: `ggml-org/Qwen2.5-VL-3B-Instruct-GGUF:Q4_K_M`. Provider: `local-server`.
Valid outputs: 10/10. Total measured inference time: 59.141 seconds.

| Field | Correct / total | Exact accuracy |
|---|---:|---:|
| garment_category | 5/10 | 50% |
| neckline | 3/10 | 30% |
| sleeve_length | 4/10 | 40% |
| silhouette | 5/10 | 50% |
| kurti_kameez_equivalent | 7/10 | 70% |

## Limits

- Convenience sample, not representative of Bangladesh clothing or production use.
- Assistant visual labels; no independent human adjudication.
- Nine photographs and one line illustration; two related photo-shoot images.
- Some category/neckline/silhouette labels are subjective; per-image notes retained.
- Schema-constrained generation controls output format, not visual correctness.
- Failures count as wrong in exact-match metrics. No training or prompt tuning on these labels.

Image attribution and licenses: [sources.json](sources.json). Pre-inference visual labels: [labels.json](labels.json). Raw per-image model output and errors: [predictions.jsonl](predictions.jsonl).

Labels SHA-256 before inference: `dc0232828bc13349c68fce552fbf501f927a0e80d98205b7127798c022c1df31`.
