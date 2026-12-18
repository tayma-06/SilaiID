# Data and evaluation

This directory holds consented dataset templates and dated garment-analysis evidence. It does not contain scraped personal data.

## Templates

- `taxonomy.json` - starter garment attribute taxonomy.
- `annotations.csv` - annotation template.
- `permissions.csv` - permission/provenance template.

## Evaluation evidence

`evaluation/` contains the ten-image Qwen garment-inference snapshot: labels, predictions, metrics, source attribution and the React/API/PDF workflow evidence.

- `evaluation/REPORT.md` - human-readable results.
- `evaluation/report.json` - machine-readable metrics.
- `evaluation/sources.json` - image attribution, licence and SHA-256 anchors.
- `evaluation/predictions.jsonl` - raw model output and errors.

Evaluation images are intentionally gitignored under `data/evaluation/images/`. A fresh clone can verify the recorded hashes and metrics but cannot rerun inference without obtaining the images from their listed sources.

Do not add real customer photos, phone numbers or credentials here. See [the documentation index](../docs/README.md) for current AI and privacy boundaries.
