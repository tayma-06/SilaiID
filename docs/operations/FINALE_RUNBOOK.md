# AppQuest 2.0 finale runbook

For the team presenting silaiD. Covers the production-ready deadline (16 December 2026), the live demo and jury questions. Keep claims inside the evidence classes in [APPQUEST_READINESS.md](../archive/APPQUEST_READINESS.md): a mocked test is not a live transaction.

## 1. Before 16 December: production-ready Applink app

| # | Step | Who / where | Done when |
|---|---|---|---|
| 1 | Both approval emails answered (SP account, app) | Team Lead → support@applink.com.bd, +880 1959 97 93 76 | Approval reply received |
| 2 | Render Blueprint applied (Singapore) | Render dashboard | `/api/v1/health` returns `ok` |
| 3 | Render outbound IPs added to the app's **Allowed Host Address(es)** | Render → Connect → Outbound; Applink portal | Saved in portal |
| 4 | Secrets set on Render: `APPLINK_APP_ID`, `APPLINK_PASSWORD`, `APPLINK_ALLOWED_RECIPIENTS` (legacy `APPLINK_APPLICATION_ID` still accepted) | Render env | health shows `sms_configured: true` |
| 5 | Vercel deployed with `API_URL` | Vercel | App loads, sign-in works |
| 6 | One approved live SMS (section 4) | Team, consenting test phone | Evidence row filled |
| 7 | App submitted for approval on Applink, using live APIs | Applink portal | Submission confirmation |
| 8 | Optional: inbound keyword, USSD code, CaaS provisioned | Ask Applink support | Flags enabled only after a test passes |

Ask Applink support in one email: Unicode/Bangla SMS support and billing per part; an inbound SMS keyword; a USSD service code; CaaS enablement, the status codes it returns, and whether subscriber numbers are masked for this app type. See the remaining limits in [APPLINK_INTEGRATION.md](../applink/APPLINK_INTEGRATION.md#deployment-and-known-limits).

## 2. Morning of the demo

The free Render instance sleeps after ~15 minutes idle and the first request can take ~50 seconds. Uploads in `/tmp` reset on restart.

```powershell
$env:SEED_DEMO_PASSWORD='<demo password>'
backend\.venv\Scripts\python backend\scripts\seed_demo.py --base-url https://<service>.onrender.com --email <demo email>
```

This wakes the backend, prints SMS readiness from `/api/v1/health`, and leaves a confirmed "Eid kurti (demo)" design ready to send. Re-run it 5 minutes before going on stage. For finale week consider Render Starter (no sleep) plus a persistent disk.

Bring: the consenting tailor test phone (charged, on screen via a document camera or screen mirror), and the screenshots from section 4 as a fallback. The cloud backend runs hosted AI when `GROQ_API_KEY`, `XAI_API_KEY`/`GROK_API_KEY`, `GEMINI_API_KEY` or `OPENAI_API_KEY` is set; the local Qwen server is only needed for the offline GPU demo. Before the demo, confirm `https://silaiid-api.onrender.com/api/v1/health` reports `ai_provider=hosted`; if it reports `manual`, the hosted key is missing on Render.

## 3. Demo script (story first)

Lead with the problem the jury can picture: a customer in Dhaka has an inspiration photo; the neighbourhood tailor has a basic phone. Everything else supports that loop.

1. **Inspiration → design (30 s).** Upload a garment photo; show recognised attributes and that the user corrects them (AI is a suggestion, not a decision).
2. **SilaiID (15 s).** Approved measurement version attached to the design; download the tailor PDF.
3. **Applink send (45 s).** Create the tailoring request, choose English or বাংলা if enabled, show the exact SMS preview and part count, approve, send. Show `S1000` on screen — and the SMS arriving on the tailor's phone.
4. **Tailor replies (30 s).** From the tailor phone: reply `<KEYWORD> ACCEPT <ref>` by SMS, or dial the USSD code and press 1 → 1. The request card updates by itself ("accepted via USSD"). Then mark ready.
5. **Payment, if CaaS is live (30 s).** Pay BDT price from mobile balance, enter the OTP, then send. No card or bank account needed.
6. **And more (15 s).** Beauty Studio, Personal Color, Complete My Look — one screen each, labelled as on-device previews / styling board.

For the ≤2-minute video, keep steps 1, 3 and 4.

Never present: mocked SMS as live, a styling board as a generated image, try-on output as a fit guarantee.

## 4. Live transaction evidence (fill in during the test)

Record each layer separately; gateway acceptance is not delivery.

| Field | Value |
|---|---|
| Date/time (BST) | |
| Approved by (name), recipient consent recorded | |
| Backend URL and commit | |
| Tailoring request reference | |
| Gateway `statusCode` / `requestId` / `messageId` | |
| Delivery report received? status | |
| Handset receipt (photo of SMS, time) | |
| Tailor reply channel and result | |
| Message parts / cost confirmed by Applink | |
| `APPLINK_SMS_ENABLED` set back to false after test? | |

Then update `docs/applink/applink-verification.json` (`live_applink_transaction_verified`, `sms_sent`) with the sanitized values — never the password, full phone numbers, or tokens.

## 5. Jury questions to prepare

- **Is this production-ready?** The tailoring workflow, Applink SMS adapter and deployment are. Garment AI uses Qwen2.5-VL-3B (research license); the Apache-2.0 7B model is a drop-in swap via `start_local_vision.ps1 -Model 7B` and `VISION_LOCAL_MODEL=7B` (see [GARMENT_AI.md](../ai/GARMENT_AI.md)), pending re-evaluation. Virtual try-on stays research-only because its human parser is non-commercial.
- **Why Applink and not just WhatsApp?** Tailors may have feature phones; SMS and USSD work on any handset with no data, and CaaS charges mobile balance without a card or bank account.
- **Revenue?** A small per-brief charge through CaaS (configurable, e.g. BDT 5) paid by the customer; tailors use it free. Present real cost per SMS part from Applink, not estimates.
- **Privacy?** The SMS carries only the approved garment summary and a reference — no name, measurements, photos or links. Payments never store the OTP. Phones are allowlisted during testing.
- **What did AI tools do?** Disclose per the rules: AI-assisted coding and the open-source models/libraries listed in the README.
- **Accuracy?** 10-image evaluation: category 5/10, neckline 3/10 — which is why every attribute is user-confirmed. Don't overstate.
