# Applink setup for silaiD

Researched 25 November 2026 against official documentation and the public tutorial screenshots. The screenshots include older UI dates, so current portal labels/requirements can differ. The user confirmed the field in question is **Allowed Host Address(es)**.

## The field does not mean a purchased domain

AppLink authenticates the public **outbound IP of the server making API calls**, in addition to its application credentials. Put the approved backend egress address there, following the portal's accepted format. Do not enter localhost, 127.0.0.1, private LAN addresses, the AppLink API's destination IP, or an invented domain.

A website address identifies a site. A receive/report URL lets AppLink reach callbacks. An outbound IP identifies the machine/network calling AppLink. These are separate requirements. A domain by itself does not supply an approved outbound IP. [Official authentication](https://dev.applink.com.bd/docs/authentication).

For a one-off local demo, ask support whether they will provision your current public egress IP and update it when it changes. Dynamic/shared/CGNAT addresses can be unsuitable for stable provisioning. This is a question for AppLink, not a confirmed entitlement. Obtain the address from the actual sending environment; no public-IP lookup or IP provisioning has been performed here.

For a stable installation, choose a backend host with supported outbound addresses, then provision those addresses. Render, for example, documents shared regional egress ranges; if AppLink cannot allowlist the range, an exclusive static egress arrangement is needed. Do not buy hosting before confirming their accepted IP format and budget. [Render egress documentation](https://render.com/docs/outbound-ip-addresses).

Observed for this Render service (via Render's outbound-IP discovery): the egress ranges `74.220.52.0/24` and `74.220.60.0/24`. A single address such as `74.220.52.0` does not cover the full range; submit the CIDRs in the portal's Allowed Host Address(es). These ranges still require AppLink's approval. The callback source IPs remain unconfirmed and must come from AppLink, not from Render egress.

A Cloudflare Quick Tunnel provides a temporary public URL without a purchased domain, but does not make your laptop's outbound IP static. Its URL changes between sessions and it is for development. It is not an approved production/provisioning solution by itself. No tunnel was opened. [Cloudflare documentation](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).

## What to prepare in the portal

The official [account guide](https://dev.applink.com.bd/docs/create-account) shows profile and reconciliation stages: contact/organisation details and address, contact person, and beneficiary/bank information. Some identity/business fields are shown without required markers; do not invent information or assume they are all mandatory. Ask support about individual/student-team requirements. Enter any personal, identity and financial information directly in the official portal, not in this repository or chat.

The [API-app provisioning guide](https://dev.applink.com.bd/docs/provisioning) shows these groups:

| Portal item | silaiD preparation |
|---|---|
| Application name/description | Use the draft below; availability/approval is not assumed |
| Allowed Host Address(es) | Actual backend public egress IP(s), approved by AppLink. For this Render service the observed ranges are 74.220.52.0/24 and 74.220.60.0/24 |
| Whitelisted numbers | Consenting test numbers permitted by AppLink; also configure our local recipient allowlist |
| API selection | SMS only for this milestone; do not select Subscription, CaaS or USSD unnecessarily |
| Mobile Terminated SMS | Outbound SMS capability; request approval |
| Default sender / sender aliases | Use only the sender assigned/approved by AppLink; never copy tutorial examples |
| Delivery reports | Enable and provision the public HTTPS report callback |
| Mobile Originated SMS | Optional tailor replies; requires inbound service, receiving URL, shortcode/keyword routing |
| Traffic limits | Ask for a small test quota, not the large example limits in screenshots |
| Subscription Required / charging | Request non-subscription transactional/test provisioning; confirm charged party, tariff and any test allowance before sending |
| Advanced settings | Discuss content governance and masking with support; do not enable advertisements or silently turn on billable services |

The tutorial demonstrates multiple APIs together and contains subscription/charging defaults. Those are examples, not instructions to enable them. If non-subscription SMS cannot be selected, stop and ask support; do not work around it by activating OTP/subscriptions. Number masking, if required, also needs an adapter change: the current application validates E.164 phone addresses and must not be treated as supporting opaque masked subscriber IDs.

If the portal already shows **Subscription API → Subscriber Notification**, register `https://silaiid-api.onrender.com/api/v1/applink/webhooks/subscription`. The webhook only mirrors status/frequency changes AppLink reports. It does not itself call `/subscription/send`; activation and cancellation happen only through the separate consented lifecycle endpoints. The outbound `/subscription/notify` reporter is also separate. See [APPLINK_INTEGRATION.md](APPLINK_INTEGRATION.md).

**Application name draft:** silaiD

**Description draft:** silaiD helps customers create and approve a garment design and measurement card. With explicit customer consent, its backend sends a short tailoring-request reference and garment summary to a consenting tailor using Applink SMS. Delivery receipts update request status. If inbound SMS is provisioned, the tailor can accept or decline using the request reference. Private photographs, body measurements and personal notes are excluded from SMS. This prototype does not charge users through CaaS; subscription activation/cancellation is available only through explicit consented lifecycle actions.

## Hosting scope and the existing GPU

The current working application is local: Next.js on 3000, FastAPI/SQLite on 8000, llama.cpp/Vulkan on 8010. Applink sending originates from FastAPI. Keep all three loopback-bound while developing.

A hosted Next.js frontend alone cannot reach your laptop's 127.0.0.1 backend. Moving FastAPI to an ordinary CPU host also does not move the RTX 5050 or model runtime there. Retain the proven local AI demo while sorting out SMS provisioning. Public deployment needs an explicit plan for authentication, storage, HTTPS, callback ingress and the AI connection. No private images should be moved to a hosted GPU without destination-specific consent.

No official requirement for a **purchased custom domain** was found in the inspected forms. Whether a hosting-provider subdomain is accepted for approval must be confirmed with support. Do not submit placeholder callback URLs as working endpoints.

## AppQuest timing and support route

The official [AppQuest 2.0 page](https://dev.applink.com.bd/appquest2.0) gives 30 November 2026, 11:59 PM Bangladesh time for submissions. The deployed URL is optional/encouraged. It calls for working Applink integration and a demo; finalists must use live APIs and be production-ready by 16 December. It describes sandbox access during building and an approval fast-track through support. No sandbox URL or credentials were provided here, so no sandbox transaction is claimed. Confirm any current changes with the organisers.

The following is a draft only. **It has not been sent.** Send from the Team Lead's registered email to the official support address, `support@applink.com.bd`, as directed by the competition page.

> Subject: AppQuest 2.0 — silaiD SMS-only provisioning and allowed host IP
>
> Hello Applink team,
>
> We are [team name], building silaiD for AppQuest 2.0. Our developer account is registered under [registered email/username]. The local application and garment AI work; we are preparing a consent-based tailoring-request SMS demo.
>
> Please help us provision an SMS-only API application. Can you confirm the accepted format for Allowed Host Address(es), whether a temporary local public IP or a hosting provider's outbound CIDR ranges can be used, and how to obtain sandbox/test access while approval is pending?
>
> We need one consenting test recipient, an approved sender, delivery reports, and optionally inbound replies with a shortcode/keyword. Please confirm the tariff, charged party, non-subscription transactional SMS availability, and any test allowance. We do not approve subscription activation or subscriber billing yet. AppQuest requires a working Applink API in a short demo video and production readiness with live APIs by 16 December, so please advise the fastest sanctioned sandbox/test route.
>
> Please confirm whether a hosted subdomain is acceptable, which individual/student-team profile and bank/identity fields are mandatory, and the required callback source-IP/authentication arrangement and retry behavior. We would appreciate the AppQuest approval fast-track.
>
> Project summary: customer approves design and SMS sharing; backend sends only a request reference and garment summary; verified receipts/replies update status. Photos, measurements and private notes are excluded from SMS.
>
> Thank you,
> [Team Lead name]

Do not put the API password in this email. Once approved, the application ID comes from the platform and the API password/key is delivered to the registered email. Configure them only on the server.
