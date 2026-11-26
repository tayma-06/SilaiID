"""Isolated, local-only try-on lifecycle. Not wired to the product or its DB."""
import argparse
import hashlib
import json
import os
import re
import secrets
import shutil
import subprocess
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_JOBS = ROOT / 'tmp/tryon-jobs'
LABEL = 'Visualization - not a fitting guarantee'


def write_json(path, value):
    temporary = path.with_suffix('.writing')
    temporary.write_text(json.dumps(value, indent=2), encoding='utf-8')
    temporary.replace(path)


def validate_output_image(path):
    """Reject corrupt or blank output; this does not measure garment fidelity."""
    from PIL import Image, ImageStat
    with Image.open(path) as image:
        image.load()
        deviation=ImageStat.Stat(image.convert('RGB')).stddev
        if max(deviation)<.5:
            raise RuntimeError('The model produced a blank/uniform image. No usable try-on was generated.')
        return deviation


class TryOnJobs:
    def __init__(self, root=DEFAULT_JOBS):
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)

    def path(self, identifier):
        if not re.fullmatch(r'[a-f0-9]{32}', identifier):
            raise ValueError('Invalid isolated job identifier.')
        path = self.root / identifier
        if path.is_symlink() or path.resolve().parent != self.root:
            raise ValueError('Job path escapes isolated storage.')
        return path

    def read(self, identifier):
        return json.loads((self.path(identifier) / 'state.json').read_text())

    def create(self, person, garment, permissions, category='one-pieces', steps=20):
        from PIL import Image, ImageOps
        if category not in ['tops', 'bottoms', 'one-pieces'] or not 20 <= steps <= 50:
            raise ValueError('Use a supported category and 20-50 sampling steps.')
        evidence = json.loads(Path(permissions).read_text(encoding='utf-8'))
        for role, image in [('person', person), ('garment', garment)]:
            record = evidence.get(role, {})
            if Path(image).stat().st_size > 10 * 1024 * 1024:
                raise ValueError('Input exceeds 10 MiB.')
            digest = hashlib.sha256(Path(image).read_bytes()).hexdigest()
            if record.get('local_processing_permitted') is not True or not record.get('basis') or record.get('sha256') != digest:
                raise ValueError('Input permission evidence/hash is missing or mismatched: ' + role)
        identifier = secrets.token_hex(16); folder = self.path(identifier); folder.mkdir()
        try:
            for role, image in [('person', person), ('garment', garment)]:
                if Path(image).stat().st_size > 10 * 1024 * 1024:
                    raise ValueError('Input exceeds 10 MiB.')
                with Image.open(image) as picture:
                    if picture.width * picture.height > 25_000_000:
                        raise ValueError('Input exceeds 25 megapixels.')
                    normalized = ImageOps.exif_transpose(picture).convert('RGB')
                    normalized.thumbnail((1600, 1600)); normalized.save(folder / (role + '.png'))
            write_json(folder / 'permissions.json', evidence)
            write_json(folder / 'state.json', dict(id=identifier, status='queued', progress=0, phase='queued',
                real_inference=False, label=LABEL, category=category, steps=steps, seed=42, external=False))
        except Exception:
            shutil.rmtree(folder)
            raise
        return identifier

    def cancel(self, identifier):
        state = self.read(identifier)
        if state['status'] in ['queued', 'running']:
            (self.path(identifier) / 'cancel.request').touch()
            if state['status'] == 'queued' and not (self.path(identifier) / 'active.lock').exists():
                state.update(status='cancelled',phase='cancelled',real_inference=False)
                write_json(self.path(identifier) / 'state.json',state)
        return state

    def delete(self, identifier):
        folder = self.path(identifier)
        self.cancel(identifier)
        deadline = time.monotonic() + 12
        while (folder / 'active.lock').exists() and time.monotonic() < deadline:
            time.sleep(.1)
        if (folder / 'active.lock').exists():
            raise RuntimeError('Controller is still active; deletion was not performed. Stop it and retry.')
        # Only a validated job directory beneath the fixed root is removed.
        shutil.rmtree(self.path(identifier))

    def run(self, identifier, python=None, command=None):
        folder = self.path(identifier); state = self.read(identifier)
        if state['status']=='cancelled':return state
        if state['status'] != 'queued':
            raise RuntimeError('A job can be attempted only once; create a new job to retry.')
        if (folder / 'cancel.request').exists():
            state.update(status='cancelled', phase='cancelled');write_json(folder / 'state.json', state);return state
        gpu_lock = self.root / 'gpu.lock'
        try:
            descriptor = os.open(gpu_lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        except FileExistsError:
            raise RuntimeError('Another isolated GPU job is active. Do not run concurrent jobs.')
        os.close(descriptor)
        process = None
        started = time.monotonic()
        try:
            (folder / 'active.lock').touch()
            if (folder / 'cancel.request').exists():
                raise RuntimeError('Cancellation requested before worker startup.')
            state.update(status='running', phase='starting_worker');write_json(folder / 'state.json', state)
            worker = command or [str(python or ROOT / 'backend/.venv-tryon/Scripts/python.exe'),
                                 str(Path(__file__).with_name('worker.py')), str(folder)]
            environment = dict(os.environ, HF_HUB_OFFLINE='1', TRANSFORMERS_OFFLINE='1', HF_HUB_DISABLE_TELEMETRY='1',
                               HF_HOME=str(ROOT / 'backend/models/tryon-cache'), PYTHONUNBUFFERED='1')
            with (folder / 'worker.log').open('w', encoding='utf-8') as log:
                process = subprocess.Popen(worker, cwd=ROOT, env=environment, stdout=log, stderr=subprocess.STDOUT)
                last_phase = None
                while process.poll() is None:
                    if (folder / 'cancel.request').exists():
                        process.terminate()
                        try: process.wait(timeout=5)
                        except subprocess.TimeoutExpired: process.kill(); process.wait(timeout=5)
                        break
                    progress = folder / 'progress.json'
                    if progress.exists():
                        try:
                            event = json.loads(progress.read_text())
                            state.update(phase=str(event['phase']), progress=min(99, max(0, int(event['progress']))))
                            write_json(folder / 'state.json', state)
                            if state['phase'] != last_phase:
                                print(identifier, state['phase'], state['progress'], flush=True);last_phase = state['phase']
                        except (ValueError, OSError, KeyError):pass
                    time.sleep(.2)
            if (folder / 'cancel.request').exists():
                state.update(status='cancelled', phase='cancelled', real_inference=False)
            elif process.returncode != 0:
                report_path = folder / 'worker-result.json'
                report = json.loads(report_path.read_text()) if report_path.exists() else {}
                state.update(status='failed', phase='failed', error=report.get('error', 'Worker exited without a result; inspect local worker.log.'), real_inference=False, report=report)
            else:
                from PIL import Image
                report = json.loads((folder / 'worker-result.json').read_text())
                result = folder / 'result.png'
                if not report.get('real_inference') or not result.is_file():
                    raise RuntimeError('Worker did not supply genuine inference evidence and an image.')
                with Image.open(result) as image:image.verify()
                validate_output_image(result)
                state.update(status='succeeded', phase='complete', progress=100, real_inference=True,
                             output_sha256=hashlib.sha256(result.read_bytes()).hexdigest(), report=report)
                preview = '<!doctype html><meta charset="utf-8"><title>Isolated try-on research</title>'
                preview += '<h1>' + LABEL + '</h1><p>Actual local model output. Research evaluation only.</p>'
                preview += '<div style="display:flex;gap:16px;flex-wrap:wrap">'
                for name in ['person', 'garment', 'result']:
                    preview += f'<figure><figcaption>{name}</figcaption><img style="max-width:30vw;max-height:80vh" src="{name}.png"></figure>'
                (folder / 'preview.html').write_text(preview + '</div>', encoding='utf-8')
        except KeyboardInterrupt:
            if process and process.poll() is None:process.terminate();process.wait(timeout=10)
            state.update(status='cancelled', phase='cancelled', real_inference=False)
        except Exception as exc:
            if process and process.poll() is None:process.kill();process.wait(timeout=10)
            state.update(status='failed', phase='failed', error=str(exc), real_inference=False)
        finally:
            if (folder / 'cancel.request').exists():
                state.update(status='cancelled', phase='cancelled', real_inference=False)
            if state['status'] != 'succeeded':
                for filename in ['result.png', 'result.partial.png', 'preview.html']:
                    (folder / filename).unlink(missing_ok=True)
            state['elapsed_seconds'] = round(time.monotonic() - started, 3)
            if folder.exists():write_json(folder / 'state.json', state)
            (folder / 'active.lock').unlink(missing_ok=True); gpu_lock.unlink(missing_ok=True)
        return state


def main():
    parser = argparse.ArgumentParser()
    commands = parser.add_subparsers(dest='action', required=True)
    create = commands.add_parser('create')
    create.add_argument('--person', required=True, type=Path);create.add_argument('--garment', required=True, type=Path)
    create.add_argument('--permissions', required=True, type=Path)
    create.add_argument('--category', choices=['tops','bottoms','one-pieces'], default='one-pieces')
    create.add_argument('--steps', type=int, default=20)
    for action in ['run', 'status', 'cancel', 'delete']:
        command = commands.add_parser(action);command.add_argument('id')
    args = parser.parse_args();jobs = TryOnJobs()
    if args.action == 'create':
        print(jobs.create(args.person, args.garment, args.permissions, args.category, args.steps))
    elif args.action == 'run':print(json.dumps(jobs.run(args.id), indent=2))
    elif args.action == 'status':print(json.dumps(jobs.read(args.id), indent=2))
    elif args.action == 'cancel':jobs.cancel(args.id);print('Cancellation requested; no result will be published.')
    elif args.action == 'delete':jobs.delete(args.id);print('Deleted isolated job inputs, output, preview and logs.')


if __name__ == '__main__':main()
