"""Run the fixed permissioned set through a REAL configured local VisionProvider."""
import hashlib
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'backend'))
from app.vision import get_vision_provider
from vision_measurement import measured_inference

if __name__=='__main__':
    folder=ROOT/'data'/'evaluation';labels_path=folder/'labels.json'
    annotations=json.loads(labels_path.read_text(encoding='utf-8'))
    sources={s['id']:s for s in json.loads((folder/'sources.json').read_text(encoding='utf-8'))}
    provider=get_vision_provider();info=provider.status()
    if info.external:raise SystemExit('Evaluation is local-only. External images require separate consent.')
    if not info.available:raise SystemExit(info.reason)
    label_hash=hashlib.sha256(labels_path.read_bytes()).hexdigest()
    fields=['garment_category','neckline','sleeve_length','silhouette'];records=[]
    output=folder/'predictions.jsonl'
    with output.open('w',encoding='utf-8') as sink:
        for label in annotations['images']:
            source=sources[label['id']];image=folder/source['file']
            if hashlib.sha256(image.read_bytes()).hexdigest()!=source['sha256']:raise RuntimeError('Evaluation image changed')
            measurement=measured_inference(provider,image)
            record=dict(id=label['id'],model=info.model,provider=info.provider,real_inference=True,image_sha256=source['sha256'],
                labels_sha256=label_hash,expected={k:label[k] for k in fields},**measurement)
            record['correct']={k:bool(record['attributes']) and record['attributes'][k]==label[k] for k in fields}
            records.append(record);sink.write(json.dumps(record,ensure_ascii=False)+'\n');sink.flush()
            print(label['id'],record['elapsed_seconds'],'seconds',record['correct'],'error',record['error'],flush=True)
    total=len(records);metrics={k:{'correct':sum(r['correct'][k] for r in records),'total':total} for k in fields}
    metrics['kurti_kameez_equivalent']={'correct':sum(bool(r['attributes']) and (r['attributes']['garment_category']==r['expected']['garment_category'] or
        {r['attributes']['garment_category'],r['expected']['garment_category']}=={'kurti','kameez'}) for r in records),'total':total}
    report=dict(created=datetime.now(timezone.utc).isoformat(),model=info.model,provider=info.provider,labels_sha256=label_hash,
        real_inference=True,images=total,valid_outputs=sum(r['attributes'] is not None for r in records),metrics=metrics,
        total_seconds=round(sum(r['elapsed_seconds'] for r in records),3),
        limitations=['Convenience sample, not representative of Bangladesh clothing or production use.','Assistant visual labels; no independent human adjudication.',
                     'Nine photographs and one line illustration; two related photo-shoot images.','Some category/neckline/silhouette labels are subjective; per-image notes retained.',
                     'Schema-constrained generation controls output format, not visual correctness.','Failures count as wrong in exact-match metrics. No training or prompt tuning on these labels.'])
    (folder/'report.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    lines=['# Real garment inference: ten-image evaluation','',f'Model: `{info.model}`. Provider: `{info.provider}`.',
        f'Valid outputs: {report["valid_outputs"]}/{total}. Total measured inference time: {report["total_seconds"]} seconds.','',
        '| Field | Correct / total | Exact accuracy |','|---|---:|---:|']
    for key,value in metrics.items():lines.append(f'| {key} | {value["correct"]}/{total} | {value["correct"]/total:.0%} |')
    lines+=['','## Limits','']+['- '+x for x in report['limitations']]
    lines+=['','Image attribution and licenses: [sources.json](sources.json). Pre-inference visual labels: [labels.json](labels.json). Raw per-image model output and errors: [predictions.jsonl](predictions.jsonl).',
            '',f'Labels SHA-256 before inference: `{label_hash}`.']
    (folder/'REPORT.md').write_text('\n'.join(lines)+'\n',encoding='utf-8')
    print(json.dumps(report,indent=2))
