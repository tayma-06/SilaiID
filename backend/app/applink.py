"""Server-only AppLink SMS contract. No retries, OTP calls, or implicit sending.

Contract: https://dev.applink.com.bd/docs/sms (reviewed 2026-11-25).
HTTP 200 is not success; S1000 means gateway acceptance, never delivery.
"""
import os
import re
from dataclasses import dataclass
from typing import Protocol

import httpx

SMS_URL = 'https://api.applink.com.bd/sms/send'
PHONE = r'\+8801[3-9]\d{8}'


def normalize_address(value):
    if not isinstance(value, str):
        return None
    value = value.removeprefix('tel:')
    if value.startswith('880'):
        value = '+' + value
    return value if re.fullmatch(PHONE, value) else None


@dataclass(frozen=True)
class SmsResult:
    status: str
    code: str | None = None
    request_id: str | None = None
    message_id: str | None = None


class SmsProvider(Protocol):
    def status(self) -> dict: ...
    def can_send_to(self, phone: str) -> bool: ...
    def send(self, phone: str, message: str) -> SmsResult: ...


class ApplinkSmsProvider:
    def __init__(self, transport=None):
        self.transport = transport
        self.application_id = os.getenv('APPLINK_APPLICATION_ID', '')
        self.password = os.getenv('APPLINK_PASSWORD', '')
        self.source = os.getenv('APPLINK_SOURCE_ADDRESS', '')
        self.recipients = {number.strip() for number in os.getenv('APPLINK_ALLOWED_RECIPIENTS', '').split(',')
                           if normalize_address(number.strip()) == number.strip()}

    def status(self):
        missing = [name for name, value in [('APPLINK_APPLICATION_ID', self.application_id),
                   ('APPLINK_PASSWORD', self.password), ('APPLINK_ALLOWED_RECIPIENTS', self.recipients)] if not value]
        enabled = os.getenv('APPLINK_SMS_ENABLED') == 'true'
        return dict(provider='applink', configured=not missing, enabled=enabled,
                    can_send=enabled and not missing, missing=missing,
                    reason='Live SMS requires operator approval and APPLINK_SMS_ENABLED=true.' if not enabled
                    else ('Server credentials are missing.' if missing else 'Configured; provisioning and delivery remain unverified.'),
                    endpoint=SMS_URL, live_verified=False)

    def can_send_to(self, phone):
        return self.status()['can_send'] and phone in self.recipients

    def send(self, phone, message):
        if not self.can_send_to(phone):
            raise PermissionError('Live SMS is disabled or unconfigured.')
        if normalize_address(phone) != phone or not message.isascii() or not 1 <= len(message) <= 160:
            raise ValueError('Invalid single-recipient SMS.')
        payload = dict(version='1.0', applicationId=self.application_id, password=self.password,
                       message=message, destinationAddresses=['tel:' + phone], deliveryStatusRequest='1', encoding='0')
        if self.source:
            payload['sourceAddress'] = self.source
        try:
            # Fixed HTTPS destination, verified TLS, no redirects/proxies/retries.
            with httpx.Client(transport=self.transport, timeout=httpx.Timeout(20, connect=10),
                              trust_env=False, follow_redirects=False) as client:
                response = client.post(SMS_URL, json=payload, headers={'Content-Type': 'application/json;charset=utf-8'})
                response.raise_for_status()
                body = response.json()
            if not isinstance(body, dict):
                return SmsResult('unknown')
            code = body.get('statusCode')
            if isinstance(code, str) and re.fullmatch(r'E\d{4}', code):
                return SmsResult('rejected', code=code)
            destinations = body.get('destinationResponses')
            if code != 'S1000' or not isinstance(destinations, list) or len(destinations) != 1:
                return SmsResult('unknown')
            destination = destinations[0]
            if not isinstance(destination, dict) or normalize_address(destination.get('address')) != phone:
                return SmsResult('unknown')
            destination_code = destination.get('statusCode')
            if isinstance(destination_code, str) and re.fullmatch(r'E\d{4}', destination_code):
                return SmsResult('rejected', code=destination_code)
            request_id, message_id = body.get('requestId'), destination.get('messageId')
            valid_id = lambda value: isinstance(value, str) and bool(re.fullmatch(r'[A-Za-z0-9_.:-]{1,128}', value))
            if destination_code != 'S1000' or not valid_id(request_id) or not valid_id(message_id):
                return SmsResult('unknown')
            return SmsResult('accepted', 'S1000', request_id, message_id)
        except (httpx.HTTPError, ValueError, TypeError):
            # Timeout/malformed response can occur AFTER acceptance. Never auto-resend.
            # Do not expose exceptions, request credentials or raw gateway messages.
            return SmsResult('unknown')


def get_sms_provider() -> SmsProvider:
    return ApplinkSmsProvider()
