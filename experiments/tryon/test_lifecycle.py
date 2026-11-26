"""Lifecycle contract tests, not evidence of model execution or image quality."""
import hashlib
import json
import sys
import threading
import time
from pathlib import Path

import pytest
from PIL import Image

from poc import TryOnJobs


def test_blank_image_is_rejected_without_claiming_quality(tmp_path):
    from poc import validate_output_image
    image=tmp_path/'blank.png';Image.new('RGB',(64,64),'black').save(image)
    with pytest.raises(RuntimeError,match='blank/uniform'):validate_output_image(image)
    picture=Image.new('RGB',(64,64),'black');picture.paste('white',(32,0,64,64));picture.save(image)
    assert max(validate_output_image(image))>1 # Not a garment-quality assertion.


@pytest.fixture
def context(tmp_path):
    person=tmp_path/'person.png';garment=tmp_path/'garment.png'
    Image.new('RGB',(40,60),'blue').save(person);Image.new('RGB',(40,60),'red').save(garment)
    permissions=tmp_path/'permissions.json'
    permissions.write_text(json.dumps({role:dict(local_processing_permitted=True,basis='Synthetic test fixture, not an inference sample',
        sha256=hashlib.sha256(path.read_bytes()).hexdigest()) for role,path in [('person',person),('garment',garment)]}))
    return TryOnJobs(tmp_path/'jobs'),person,garment,permissions


def test_permissions_and_path_containment(context):
    jobs,person,garment,permissions=context
    with pytest.raises(ValueError):jobs.path('../outside')
    p=json.loads(permissions.read_text());p['person']['local_processing_permitted']='false';permissions.write_text(json.dumps(p))
    with pytest.raises(ValueError):jobs.create(person,garment,permissions)
    p['person']['local_processing_permitted']=True;p['person']['sha256']='wrong';permissions.write_text(json.dumps(p))
    with pytest.raises(ValueError):jobs.create(person,garment,permissions)


def test_queued_cancel_and_deletion_preserve_original_inputs(context):
    jobs,person,garment,permissions=context;identifier=jobs.create(person,garment,permissions)
    jobs.cancel(identifier);state=jobs.run(identifier)
    assert state['status']=='cancelled' and not state['real_inference']
    jobs.delete(identifier)
    assert not jobs.path(identifier).exists() and person.exists() and garment.exists()


def test_worker_failure_never_creates_a_generated_preview(context):
    jobs,person,garment,permissions=context;identifier=jobs.create(person,garment,permissions)
    state=jobs.run(identifier,command=[sys.executable,'-c','raise SystemExit(2)'])
    assert state['status']=='failed' and not state['real_inference']
    assert not (jobs.path(identifier)/'preview.html').exists()


def test_missing_result_is_not_success_even_if_worker_exits_zero(context):
    jobs,person,garment,permissions=context;identifier=jobs.create(person,garment,permissions)
    state=jobs.run(identifier,command=[sys.executable,'-c','pass'])
    assert state['status']=='failed' and not state['real_inference']


def test_running_cancellation_prevents_late_output_and_cleans_up(context):
    jobs,person,garment,permissions=context;identifier=jobs.create(person,garment,permissions)
    # Explicit sleeping process double: never a mocked successful model image.
    worker=[sys.executable,'-c','import time; time.sleep(30)']
    results=[]
    thread=threading.Thread(target=lambda:results.append(jobs.run(identifier,command=worker)));thread.start()
    deadline=time.monotonic()+5
    while not (jobs.path(identifier)/'active.lock').exists() and time.monotonic()<deadline:time.sleep(.05)
    jobs.cancel(identifier);thread.join(timeout=8)
    assert not thread.is_alive() and results[0]['status']=='cancelled'
    assert not (jobs.path(identifier)/'result.png').exists()
    assert not (jobs.root/'gpu.lock').exists()
    jobs.delete(identifier);assert not jobs.path(identifier).exists()
