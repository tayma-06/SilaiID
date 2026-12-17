"""Offline operator action after independent phone-ownership verification.

Never calls AppLink or activates service. Supply an internal verification ticket
as evidence, not a credential. Run against the intended database explicitly.
"""
import argparse
import hashlib
import json
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--owner', required=True)
    parser.add_argument('--phone', required=True)
    parser.add_argument('--evidence', required=True)
    args = parser.parse_args()
    if not os.getenv('DATABASE_URL'):
        parser.error('Set DATABASE_URL explicitly; no implicit production target.')
    from app.applink import normalize_address
    if normalize_address(args.phone) != args.phone or len(args.evidence.strip()) < 8:
        parser.error('Use canonical +880 phone format and a verification ticket of at least 8 characters.')
    from app.main import Record, engine
    from app.subscription_preferences import BINDING
    from app.tailoring_api import now
    from sqlmodel import Session, select
    owner = args.owner.lower().strip()
    key = hashlib.sha256(('subscription_binding\0' + args.phone).encode()).hexdigest()
    with Session(engine) as session:
        if not session.exec(select(Record).where(Record.kind == 'user', Record.owner == owner)).first():
            parser.error('Account does not exist.')
        old = session.get(Record, key)
        if old:
            parser.error('Phone already bound. Review existing verification before changing it.')
        if session.exec(select(Record).where(Record.kind == BINDING, Record.owner == owner)).first():
            parser.error('Account already bound. Review existing verification before changing it.')
        session.add(Record(id=key, owner=owner, kind=BINDING, payload=json.dumps(dict(
            phone=args.phone, evidence=args.evidence.strip(), verified_at=now()))))
        session.commit()
    print('Verified binding saved locally. No subscription activated or provider contacted.')


if __name__ == '__main__':
    main()
