"""Prepare a demo account on a running silaiD backend (local or deployed).

Wakes a sleeping free-tier instance, then creates (or reuses) a demo account
with an approved measurement profile and a confirmed design, ready for the
tailoring-request / Applink part of the demo. Safe to run repeatedly.

It never creates tailoring requests, sends SMS, charges, or calls inference.

Usage:
  set SEED_DEMO_PASSWORD=<8+ chars>
  python backend/scripts/seed_demo.py --base-url https://silaiid-api.onrender.com --email demo@example.com
"""
import argparse
import os
import sys
import time

import httpx

DESIGN_NAME = 'Eid kurti (demo)'


def wake(client, base, budget):
    deadline = time.monotonic() + budget
    while True:
        try:
            response = client.get(base + '/api/v1/health', timeout=30)
            if response.status_code == 200:
                return response.json()
        except httpx.HTTPError:
            pass
        if time.monotonic() > deadline:
            sys.exit(f'Backend did not become healthy within {budget}s: {base}')
        print('Waiting for backend to wake up...', flush=True)
        time.sleep(5)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--base-url', default='http://127.0.0.1:8000')
    parser.add_argument('--email', required=True)
    parser.add_argument('--name', default='Demo studio')
    parser.add_argument('--wake-seconds', type=int, default=120)
    args = parser.parse_args()
    password = os.getenv('SEED_DEMO_PASSWORD', '')
    if len(password) < 8:
        sys.exit('Set SEED_DEMO_PASSWORD (8+ characters). It is read from the environment, never from argv.')
    base = args.base_url.rstrip('/')
    with httpx.Client(follow_redirects=False) as client:
        health = wake(client, base, args.wake_seconds)
        print(f"Healthy. AI provider: {health.get('ai_provider')}; SMS provider: {health.get('sms_provider')}, "
              f"configured={health.get('sms_configured')}, enabled={health.get('sms_enabled')}")
        credentials = dict(email=args.email, password=password, name=args.name)
        response = client.post(base + '/api/v1/auth/register', json=credentials, timeout=30)
        if response.status_code == 409:
            response = client.post(base + '/api/v1/auth/login', json=credentials, timeout=30)
        response.raise_for_status()
        headers = {'Authorization': 'Bearer ' + response.json()['token']}

        profiles = client.get(base + '/api/v1/profiles', headers=headers, timeout=30).json()
        profile = profiles[0] if profiles else client.post(base + '/api/v1/profiles', headers=headers, timeout=30, json=dict(
            name='Demo measurements', unit='cm', fit='Comfortable', bust=88, waist=72, hip=96,
            shoulder=37, sleeve=45, length=105, approved=True)).raise_for_status().json()

        designs = client.get(base + '/api/v1/designs', headers=headers, timeout=30).json()
        design = next((d for d in designs if d.get('name') == DESIGN_NAME), None)
        if not design:
            design = client.post(base + '/api/v1/designs', headers=headers, timeout=30, json=dict(
                name=DESIGN_NAME, garment='Kurti', neckline='Round', sleeves='Three-quarter', silhouette='A-line',
                pattern='Embroidery', fabric='Cotton lawn', notes='Demo design for the AppQuest finale.')).raise_for_status().json()
        if not design.get('versions'):
            design = client.post(f"{base}/api/v1/designs/{design['id']}/confirm", headers=headers, timeout=30,
                                 json=dict(measurement_id=profile['id'], approved=True)).raise_for_status().json()
        print(f"Ready: sign in as {args.email}; design '{DESIGN_NAME}' is confirmed "
              f"(v{len(design['versions'])}) and can be sent to a tailor.")


if __name__ == '__main__':
    main()
