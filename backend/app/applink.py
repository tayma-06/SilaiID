"""Server-only AppLink contracts (SMS, USSD, CaaS, subscription notify). No retries or implicit sending.

Contracts: https://dev.applink.com.bd/docs/sms, /docs/ussd, /docs/caas,
/docs/subscription (SMS reviewed 2026-11-25; USSD, CaaS and subscription 2026-12-12).
HTTP 200 is not success; S1000 means gateway acceptance, never delivery.
The subscription notifier reports an existing status only: it never calls
/subscription/send, so it cannot register, activate, charge or bill a subscriber.
"""
import ipaddress
import math
import os
import re
import secrets
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Protocol

import httpx
from fastapi import HTTPException

from .config import enabled as flag_enabled

API = 'https://api.applink.com.bd'
DEFAULT_BASE_URL = API
SMS_URL = API + '/sms/send'
USSD_URL = API + '/ussd/send'
CAAS_DEBIT_URL = API + '/caas/direct/debit'
CAAS_VERIFY_URL = API + '/caas/otp/verify'
SUBSCRIPTION_NOTIFY_URL = API + '/subscription/notify'
PHONE = r'\+8801[3-9]\d{8}'
# Multipart SMS can be billed per part. Cap what a single approved request may cost.
MAX_SMS_PARTS = 3
SUBSCRIPTION_STATUSES = frozenset({'REGISTERED', 'UNREGISTERED'})
SUBSCRIPTION_FREQUENCIES = frozenset({'daily', 'weekly', 'monthly', 'yearly'})
SUBSCRIPTION_STATES = frozenset({'INITIAL', 'REG_PENDING', 'TRIAL', 'REGISTERED', 'UNREGISTERED', 'TEMPORARY_BLOCKED'})
ACTIVE_SUBSCRIPTION_STATES = frozenset({'TRIAL', 'REGISTERED', 'TEMPORARY_BLOCKED'})


def configured(name, legacy=None):
    """Prefer the current variable name, falling back to a documented alias."""
    return os.getenv(name) or (os.getenv(legacy, '') if legacy else '')


def app_base_url():
    return (os.getenv('APPLINK_BASE_URL') or DEFAULT_BASE_URL).rstrip('/')


def sms_parts(message):
    """GSM-7 is 160 chars (153 per concatenated part); UCS-2 (Bangla) is 70 (67)."""
    # GSM extension characters consume two septets; non-GSM text uses UTF-16
    # code units (an emoji consumes two), not Python character count.
    gsm = set("@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà")
    extension = set('^{}\\[~]|€\f')
    if all(char in gsm or char in extension for char in message):
        count = sum(2 if char in extension else 1 for char in message)
        single, multi = 160, 153
    else:
        count = len(message.encode('utf-16-be')) // 2
        single, multi = 70, 67
    return 1 if count <= single else math.ceil(count / multi)


def unicode_enabled():
    # AppLink does not document Unicode SMS. Enable only after AppLink confirms it.
    return os.getenv('APPLINK_SMS_UNICODE') == 'true'


def _post(transport, url, payload):
    """One HTTPS POST: fixed destination, verified TLS, no redirects/proxies/retries."""
    with httpx.Client(transport=transport, timeout=httpx.Timeout(20, connect=10),
                      trust_env=False, follow_redirects=False) as client:
        response = client.post(url, json=payload, headers={'Content-Type': 'application/json;charset=utf-8'})
        response.raise_for_status()
        body = response.json()
    return body if isinstance(body, dict) else None


def callback_peer(request):
    # Behind a hosting proxy (e.g. Render) the socket peer is the proxy. With
    # APPLINK_TRUSTED_PROXY_HOPS=N, take the Nth X-Forwarded-For entry from the
    # right: entries appended by our own proxies. Left entries are client-
    # controlled and never trusted. Default 0 uses the socket peer.
    try:
        hops = max(0, int(os.getenv('APPLINK_TRUSTED_PROXY_HOPS', '0')))
    except ValueError:
        hops = 0
    if not hops:
        return request.client.host
    chain = [part.strip() for part in request.headers.get('X-Forwarded-For', '').split(',') if part.strip()]
    return chain[-hops] if len(chain) >= hops else None


def callback_allowed(request):
    # AppLink docs specify no HMAC signature. Require both a source-IP allowlist
    # and a long shared secret. AppLink cannot add headers, so the secret may be
    # embedded in the registered callback URL as ?token=...
    secret = os.getenv('APPLINK_CALLBACK_TOKEN', '')
    networks = os.getenv('APPLINK_CALLBACK_ALLOWED_IPS', '').split(',')
    try:
        peer = ipaddress.ip_address(callback_peer(request))
        permitted = any(peer in ipaddress.ip_network(n.strip()) for n in networks if n.strip())
    except (ValueError, AttributeError, TypeError):
        peer, permitted = None, False
    supplied = request.headers.get('X-Applink-Callback-Token') or request.query_params.get('token', '')
    if len(secret) < 32 or not permitted or not secrets.compare_digest(secret.encode(), supplied.encode()):
        # Log the peer (never the token) so operators can confirm AppLink's source IP.
        print(f'AppLink callback rejected: peer={peer} ip_permitted={permitted}', flush=True)
        raise HTTPException(403, 'Callback ingress is not authorized.')


def allowlist(name):
    return {n.strip() for n in os.getenv(name, '').split(',') if normalize_address(n.strip()) == n.strip()}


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


@dataclass(frozen=True)
class SubscriptionResult:
    status: str
    code: str | None = None


class SmsProvider(Protocol):
    def status(self) -> dict: ...
    def can_send_to(self, phone: str) -> bool: ...
    def send(self, phone: str, message: str) -> SmsResult: ...


class SubscriptionNotifier(Protocol):
    def status(self) -> dict: ...
    def notify(self, phone: str, state: str, frequency: str = 'monthly') -> SubscriptionResult: ...


class ApplinkSmsProvider:
    def __init__(self, transport=None):
        self.transport = transport
        self.base_url = app_base_url()
        self.sms_url = self.base_url + '/sms/send'
        self.application_id = configured('APPLINK_APP_ID', 'APPLINK_APPLICATION_ID')
        self.password = os.getenv('APPLINK_PASSWORD', '')
        self.source = configured('APPLINK_SENDER_ADDRESS', 'APPLINK_SOURCE_ADDRESS')
        self.recipients = allowlist('APPLINK_ALLOWED_RECIPIENTS')

    def status(self):
        missing = [name for name, value in [('APPLINK_APP_ID', self.application_id),
                   ('APPLINK_PASSWORD', self.password), ('APPLINK_ALLOWED_RECIPIENTS', self.recipients)] if not value]
        enabled = flag_enabled('APPLINK_SMS_ENABLED', auto_with_credentials=True)
        return dict(provider='applink', configured=not missing, enabled=enabled,
                    can_send=enabled and not missing, missing=missing,
                    reason='Live SMS requires operator approval and APPLINK_SMS_ENABLED=true.' if not enabled
                    else ('Server credentials are missing.' if missing else 'Configured; provisioning and delivery remain unverified.'),
                    endpoint=self.sms_url, live_verified=False, unicode_enabled=unicode_enabled(),
                    max_parts=MAX_SMS_PARTS)

    def can_send_to(self, phone):
        return self.status()['can_send'] and phone in self.recipients

    def send(self, phone, message):
        if not self.can_send_to(phone):
            raise PermissionError('Live SMS is disabled or unconfigured.')
        if (normalize_address(phone) != phone or not message or sms_parts(message) > MAX_SMS_PARTS
                or (not message.isascii() and not unicode_enabled())):
            raise ValueError('Invalid single-recipient SMS.')
        payload = dict(version='1.0', applicationId=self.application_id, password=self.password,
                       message=message, destinationAddresses=['tel:' + phone], deliveryStatusRequest='1', encoding='0')
        if self.source:
            payload['sourceAddress'] = self.source
        try:
            body = _post(self.transport, self.sms_url, payload)
            if body is None:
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


class ApplinkSubscriptionNotifier:
    """Reports an existing subscription state to AppLink.

    This calls only /subscription/notify. It never calls /subscription/send, so it
    cannot register, activate, charge or bill a subscriber.
    """

    def __init__(self, transport=None):
        self.transport = transport
        self.base_url = app_base_url()
        self.url = self.base_url + '/subscription/notify'
        self.application_id = configured('APPLINK_APP_ID', 'APPLINK_APPLICATION_ID')
        self.password = os.getenv('APPLINK_PASSWORD', '')

    def status(self):
        missing = [name for name, value in [('APPLINK_APP_ID', self.application_id),
                   ('APPLINK_PASSWORD', self.password)] if not value]
        enabled = flag_enabled('APPLINK_SUBSCRIPTION_NOTIFY_ENABLED', auto_with_credentials=True)
        return dict(provider='applink', configured=not missing, enabled=enabled,
                    can_notify=enabled and not missing, missing=missing,
                    reason='Subscription notifications require APPLINK_SUBSCRIPTION_NOTIFY_ENABLED=true.' if not enabled
                    else ('Server credentials are missing.' if missing else 'Configured; delivery remains unverified.'),
                    endpoint=self.url, live_verified=False, activates_subscription=False)

    def notify(self, phone, state, frequency='monthly'):
        if not self.status()['can_notify']:
            raise PermissionError('Subscription notifications are disabled or unconfigured.')
        if normalize_address(phone) != phone:
            raise ValueError('Invalid subscriber phone.')
        if state not in SUBSCRIPTION_STATUSES or frequency not in SUBSCRIPTION_FREQUENCIES:
            raise ValueError('Invalid subscription notification.')
        payload = dict(version='1.0', applicationId=self.application_id, password=self.password,
                       subscriberId='tel:' + phone.removeprefix('+'), frequency=frequency, status=state,
                       timeStamp=datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S'))
        try:
            body = _post(self.transport, self.url, payload)
            if body is None:
                return SubscriptionResult('unknown')
            code = body.get('statusCode')
            if code == 'S1000':
                return SubscriptionResult('accepted', code)
            if isinstance(code, str) and re.fullmatch(r'E\d{4}', code):
                return SubscriptionResult('rejected', code)
            return SubscriptionResult('unknown')
        except (httpx.HTTPError, ValueError, TypeError):
            # Do not expose exceptions, credentials or raw gateway messages.
            return SubscriptionResult('unknown')


def get_sms_provider() -> SmsProvider:
    return ApplinkSmsProvider()


def _code(body):
    code = body.get('statusCode') if isinstance(body, dict) else None
    return code if isinstance(code, str) and re.fullmatch(r'[SPE]\d{4}', code) else None


class ApplinkUssdProvider:
    """Outbound half of a USSD session. The gateway pushes subscriber input to us."""

    def __init__(self, transport=None):
        self.transport = transport
        self.application_id = configured('APPLINK_APP_ID', 'APPLINK_APPLICATION_ID')
        self.password = os.getenv('APPLINK_PASSWORD', '')

    def enabled(self):
        return os.getenv('APPLINK_USSD_ENABLED') == 'true' and bool(self.application_id and self.password)

    def send(self, session_id, phone, message, final):
        """Returns the gateway status code, or None when the outcome is unknown."""
        if not self.enabled() or normalize_address(phone) != phone or not message.isascii():
            raise PermissionError('USSD is disabled or the reply is invalid.')
        payload = dict(version='1.0', applicationId=self.application_id, password=self.password,
                       message=message[:160], sessionId=session_id,
                       ussdOperation='mt-fin' if final else 'mt-cont',
                       destinationAddress='tel:' + phone, encoding='440')
        try:
            return _code(_post(self.transport, app_base_url() + '/ussd/send', payload))
        except (httpx.HTTPError, ValueError, TypeError):
            return None


def get_ussd_provider():
    return ApplinkUssdProvider()


@dataclass(frozen=True)
class ChargeResult:
    status: str  # otp_sent | paid | rejected | unknown
    code: str | None = None
    reference: str | None = None
    internal_id: str | None = None


class ApplinkCaasProvider:
    """Charging as a Service: direct debit with subscriber OTP confirmation.

    AppLink publishes no CaaS status-code table. Only S (success), P (pending)
    and E (error) prefixes are interpreted; anything else is `unknown` and is
    never retried automatically.
    """

    def __init__(self, transport=None):
        self.transport = transport
        self.application_id = configured('APPLINK_APP_ID', 'APPLINK_APPLICATION_ID')
        self.password = os.getenv('APPLINK_PASSWORD', '')
        self.payers = allowlist('APPLINK_CAAS_ALLOWED_PAYERS')

    def price(self):
        raw = os.getenv('APPLINK_CAAS_PRICE_BDT', '').strip()
        return raw if re.fullmatch(r'\d{1,3}\.\d{2}', raw) and float(raw) > 0 else None

    def status(self):
        enabled = os.getenv('APPLINK_CAAS_ENABLED') == 'true'
        configured = bool(self.application_id and self.password and self.payers and self.price())
        return dict(enabled=enabled, configured=configured, can_charge=enabled and configured,
                    price=self.price(), currency='BDT',
                    brief_payments_enabled=enabled and os.getenv('APPLINK_CAAS_BRIEF_ENABLED') == 'true',
                    premium_ai_available=False, live_verified=False,
                    reason='Premium AI billing awaits an approved product, tariff and provisioning.')

    def can_charge(self, phone):
        return self.status()['can_charge'] and phone in self.payers

    @staticmethod
    def subscriber(phone):
        return 'tel:' + phone.removeprefix('+')

    def debit(self, phone, external_id, amount):
        if not self.can_charge(phone) or amount != self.price():
            raise PermissionError('Charging is disabled, unconfigured, or this payer is not approved.')
        payload = dict(applicationId=self.application_id, password=self.password, externalTrxId=external_id,
                       amount=amount, paymentInstrumentName=os.getenv('APPLINK_CAAS_INSTRUMENT', 'Mobile Account'),
                       subscriberId=self.subscriber(phone), Currency='BDT')
        try:
            body = _post(self.transport, app_base_url() + '/caas/direct/debit', payload)
        except (httpx.HTTPError, ValueError, TypeError):
            return ChargeResult('unknown')
        code = _code(body)
        if code is None:
            return ChargeResult('unknown')
        if code.startswith('E'):
            return ChargeResult('rejected', code)
        reference = body.get('requestCorrelator')
        internal = body.get('internalTrxId')
        valid = lambda v: isinstance(v, str) and bool(re.fullmatch(r'[A-Za-z0-9_.:-]{1,128}', v))
        if code == 'P1003' and valid(reference):
            return ChargeResult('otp_sent', code, reference, internal if valid(internal) else None)
        return ChargeResult('unknown', code)

    def verify(self, phone, reference, otp):
        if not self.can_charge(phone):
            raise PermissionError('Charging is disabled or this payer is not approved.')
        payload = dict(applicationId=self.application_id, password=self.password, referenceNo=reference,
                       otp=otp, sourceAddress=self.subscriber(phone))
        try:
            code = _code(_post(self.transport, app_base_url() + '/caas/otp/verify', payload))
        except (httpx.HTTPError, ValueError, TypeError):
            return ChargeResult('unknown')
        if code == 'S1000':
            return ChargeResult('paid', code)
        if code and code.startswith('E'):
            return ChargeResult('rejected', code)
        return ChargeResult('unknown', code)


def get_caas_provider():
    return ApplinkCaasProvider()


def get_subscription_notifier() -> SubscriptionNotifier:
    return ApplinkSubscriptionNotifier()


@dataclass(frozen=True)
class SubscriptionActionResult:
    status: str
    code: str | None = None
    subscription_status: str | None = None


@dataclass(frozen=True)
class ChargingInfoResult:
    status: str
    code: str | None = None
    subscribers: tuple = ()


class ApplinkSubscriptionManager:
    """Lifecycle client for /subscription/send, charging info and base size.

    Every call is one explicit, consent-gated POST. AppLink owns recurring
    charging once a subscriber is registered; this client only starts or stops
    that state and reads the charging record back.
    """

    ACTIONS = {'activate': '1', 'cancel': '0'}

    def __init__(self, transport=None):
        self.transport = transport
        self.application_id = configured('APPLINK_APP_ID', 'APPLINK_APPLICATION_ID')
        self.password = os.getenv('APPLINK_PASSWORD', '')
        self.subscribers = (allowlist('APPLINK_SUBSCRIPTION_ALLOWED_SUBSCRIBERS')
                            or allowlist('APPLINK_ALLOWED_RECIPIENTS'))

    def status(self):
        missing = [name for name, value in [('APPLINK_APP_ID', self.application_id),
                   ('APPLINK_PASSWORD', self.password)] if not value]
        is_enabled = flag_enabled('APPLINK_SUBSCRIPTION_ENABLED', auto_with_credentials=True)
        return dict(provider='applink', configured=not missing, enabled=is_enabled,
                    can_manage=is_enabled and not missing, missing=missing,
                    reason='Subscription lifecycle requires APPLINK_SUBSCRIPTION_ENABLED or configured credentials.' if not is_enabled
                    else ('Server credentials are missing.' if missing else 'Configured; provisioning and billing remain unverified.'),
                    endpoints=dict(change=app_base_url() + '/subscription/send',
                                   charging_info=app_base_url() + '/subscription/getSubscriberChargingInfo',
                                   base_size=app_base_url() + '/subscription/query-base'),
                    allowed_subscribers=len(self.subscribers), requires_verified_binding=True,
                    recurring_charged_by_operator=True, live_verified=False)

    def can_manage_subscriber(self, phone):
        return (self.status()['can_manage'] and normalize_address(phone) == phone
                and (not self.subscribers or phone in self.subscribers))

    def _credentials(self):
        return dict(version='1.0', applicationId=self.application_id, password=self.password)

    def change(self, phone, action):
        if action not in self.ACTIONS:
            raise ValueError('Unsupported subscription action.')
        if not self.can_manage_subscriber(phone):
            raise PermissionError('Subscription lifecycle is disabled or this subscriber is not approved.')
        payload = dict(self._credentials(), subscriberId='tel:' + phone.removeprefix('+'),
                       action=self.ACTIONS[action])
        try:
            body = _post(self.transport, app_base_url() + '/subscription/send', payload)
        except (httpx.HTTPError, ValueError, TypeError):
            return SubscriptionActionResult('unknown')
        if body is None:
            return SubscriptionActionResult('unknown')
        code = body.get('statusCode')
        if isinstance(code, str) and re.fullmatch(r'E\d{4}', code):
            return SubscriptionActionResult('rejected', code)
        if code != 'S1000':
            return SubscriptionActionResult('unknown', code if isinstance(code, str) else None)
        state = body.get('subscriptionStatus')
        return SubscriptionActionResult(action, code, state if state in SUBSCRIPTION_STATES else None)

    def charging_info(self, phones):
        if not self.status()['can_manage']:
            raise PermissionError('Subscription lifecycle is disabled or unconfigured.')
        numbers = list(phones)
        if not numbers or len(numbers) > 10:
            raise ValueError('Provide between one and ten subscribers.')
        subscriber_ids = []
        for phone in numbers:
            if normalize_address(phone) != phone:
                raise ValueError('Invalid subscriber phone.')
            if self.subscribers and phone not in self.subscribers:
                raise PermissionError('This subscriber is not approved.')
            subscriber_ids.append('tel:' + phone.removeprefix('+'))
        payload = dict(self._credentials(), subscriberIds=subscriber_ids)
        try:
            body = _post(self.transport, app_base_url() + '/subscription/getSubscriberChargingInfo', payload)
        except (httpx.HTTPError, ValueError, TypeError):
            return ChargingInfoResult('unknown')
        if body is None:
            return ChargingInfoResult('unknown')
        code = body.get('statusCode')
        if isinstance(code, str) and re.fullmatch(r'E\d{4}', code):
            return ChargingInfoResult('rejected', code)
        if code != 'S1000':
            return ChargingInfoResult('unknown', code if isinstance(code, str) else None)
        rows = body.get('destinationResponses')
        subscribers = []
        for item in rows if isinstance(rows, list) else []:
            if not isinstance(item, dict):
                continue
            phone = normalize_address(item.get('subscriberId'))
            if not phone:
                continue
            state = item.get('subscriptionStatus')
            subscribers.append(dict(phone=phone,
                                    subscription_status=state if state in SUBSCRIPTION_STATES else None,
                                    last_charged_date=item.get('lastChargedDate') if isinstance(item.get('lastChargedDate'), str) else None,
                                    last_charged_amount=item.get('lastChargedAmount') if isinstance(item.get('lastChargedAmount'), str) else None,
                                    number_type=item.get('numberType') if isinstance(item.get('numberType'), str) else None,
                                    code=item.get('statusCode') if isinstance(item.get('statusCode'), str) else None))
        return ChargingInfoResult('accepted', code, tuple(subscribers))

    def base_size(self):
        if not self.status()['can_manage']:
            raise PermissionError('Subscription lifecycle is disabled or unconfigured.')
        try:
            body = _post(self.transport, app_base_url() + '/subscription/query-base', self._credentials())
        except (httpx.HTTPError, ValueError, TypeError):
            return dict(status='unknown')
        if body is None:
            return dict(status='unknown')
        code = body.get('statusCode')
        if isinstance(code, str) and re.fullmatch(r'E\d{4}', code):
            return dict(status='rejected', code=code)
        size = body.get('baseSize')
        if code != 'S1000' or not isinstance(size, str) or not size.isdigit():
            return dict(status='unknown', code=code if isinstance(code, str) else None)
        return dict(status='accepted', code=code, base_size=int(size))


def get_subscription_manager():
    return ApplinkSubscriptionManager()
