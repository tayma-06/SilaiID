"""Readiness only: never calls SMS, subscription, charging or OTP endpoints."""
import argparse
import json
import os
import socket
import ssl
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.applink import ApplinkSmsProvider

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--network', action='store_true', help='Public DNS/TLS check only, not API authentication')
    parser.add_argument('--output', type=Path)
    args = parser.parse_args()
    report = dict(status=ApplinkSmsProvider().status(), credentials={name: bool(os.getenv(name)) for name in
                  ['APPLINK_APP_ID','APPLINK_APPLICATION_ID','APPLINK_PASSWORD','APPLINK_ALLOWED_RECIPIENTS',
                   'APPLINK_SENDER_ADDRESS','APPLINK_SOURCE_ADDRESS']},
                  subscription_notify_enabled=os.getenv('APPLINK_SUBSCRIPTION_NOTIFY_ENABLED') == 'true',
                  subscription_webhook=dict(
                      path='/api/v1/applink/webhooks/subscription',
                      credentials_configured=bool((os.getenv('APPLINK_APP_ID') or os.getenv('APPLINK_APPLICATION_ID')) and os.getenv('APPLINK_PASSWORD')),
                      allowed_ips_configured=bool(os.getenv('APPLINK_CALLBACK_ALLOWED_IPS')),
                      trusted_proxy_hops=os.getenv('APPLINK_TRUSTED_PROXY_HOPS') or '0'),
                  sms_attempted=False, live_transaction_verified=False,
                  callbacks_configured=bool(os.getenv('APPLINK_CALLBACK_TOKEN') and os.getenv('APPLINK_CALLBACK_ALLOWED_IPS')),
                  phone_verification_enabled=False, network=None)
    if args.network:
        try:
            addresses = sorted({r[4][0] for r in socket.getaddrinfo('api.applink.com.bd',443,type=socket.SOCK_STREAM)})
            with socket.create_connection(('api.applink.com.bd',443),timeout=10) as raw:
                with ssl.create_default_context().wrap_socket(raw,server_hostname='api.applink.com.bd') as connection:
                    report['network']=dict(dns=True,tls=True,protocol=connection.version(),destination_addresses=addresses)
        except (OSError, ssl.SSLError) as exc:
            report['network']=dict(dns_or_tls=False,error_type=type(exc).__name__)
    if args.output:
        args.output.parent.mkdir(parents=True,exist_ok=True)
        args.output.write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps(report,indent=2))
