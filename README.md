# ClaimAudit

Indian health insurance claims are often settled short. A common reason is the room-rent rule: if the patient takes a room above the policy limit, the insurer may reduce associated charges in proportion. Since 2024 the IRDAI master circular says this reduction must not touch pharmacy, consumables, implants, medical devices or diagnostics, yet settlement letters still apply it across the bill. Hospital bills add their own errors: quantities that do not multiply out, lines billed twice.

ClaimAudit reads a photo of the hospital bill, recomputes what the insurer should have paid and what the hospital overcharged, and drafts both dispute letters. The bill image and every personal detail stay in the browser.

**Live demo:** see the Devpost entry for the hosted URL. Press `Load Live Demo Scenario`; no sign-in and no key.

## How hybrid inference is used

| Step | Where it runs | Why there |
|---|---|---|
| Read the bill photo into line items | Gemini Nano in Chrome through Firebase AI Logic (`InferenceMode.PREFER_ON_DEVICE`, image input, `responseConstraint` JSON schema). Falls back to cloud Gemini only if the device has no model | The photo shows the patient's name, hospital ID, phone, policy number and diagnosis. On-device, none of it leaves the laptop |
| Audit the bill | Plain JavaScript, no model | Money decisions must be exact and repeatable |
| Privacy gate | Plain JavaScript, before any network call | Blocks the call if any personal string is in the outgoing JSON |
| Draft the two letters | Cloud Gemini through Firebase AI Logic (`InferenceMode.PREFER_IN_CLOUD`) | Longer, careful prose; it only receives anonymised numbers and rule IDs, about 430 bytes |
| Fill in names, policy and claim numbers | In the browser | The model writes placeholders; real details are inserted locally |

The app shows which path served each call (`response.inferenceSource`: `ON_DEVICE` or `IN_CLOUD`) and the measured latency.

Firebase products: **Firebase AI Logic** (hybrid inference), **App Check** (reCAPTCHA v3; debug token for local runs), **Remote Config** (the rule table: proportionate and exempt categories, non-payable list, version), **Hosting**.

## The deterministic engine (`src/engine.js`)

- **R1 arithmetic:** quantity times rate against the printed amount, per line.
- **R2 duplicates:** same item, rate and quantity billed twice.
- **R3 total:** printed total against the sum of lines.
- **R5 proportionate deduction:** room limit = sum insured x room-cap percentage per day. If the room taken costs more, room, nursing, doctor visits, surgeon, anaesthetist and OT charges are paid in proportion; pharmacy, consumables, implants and diagnostics are paid in full. Non-payable items (admission kit, registration, attendant food, records) are excluded and not disputed.
- **Privacy gate:** checks the outgoing JSON for every personal value and its distinctive words, plus phone and email patterns.

Turn every model off and the audit, the numbers and a template letter still work.

## Benchmark

From `npm run bench` (seeded, reproducible), full table in [BENCHMARK_RESULTS.md](BENCHMARK_RESULTS.md):

- 2,000 synthetic bills with injected errors: 976 of 976 arithmetic errors and 993 of 993 duplicate lines found, 0 false positives.
- Audit of the 23-line demo bill: about 0.06 ms.
- Privacy gate: 16 of 17 injected personal details blocked; the one passed is the common word "Acute" from the diagnosis, which is on a stop list by design. Clean payload allowed 100 of 100 times.
- Demo bill: Rs 23,382 recoverable (Rs 20,082 from the insurer, Rs 3,300 from the hospital), with a 427-byte cloud payload.

## Run locally

```bash
npm install
cp .env.example .env.local   # fill in your Firebase web app config and reCAPTCHA v3 key
npm run dev
```

On-device inference needs desktop Chrome 139 or later with `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` enabled. Without it, extraction falls back to cloud Gemini.

**App Check debug token:** set `VITE_APPCHECK_DEBUG=true` in `.env.local`, open the app, copy the debug token printed in the browser console, and add it in Firebase console > App Check > Apps > Manage debug tokens. Never ship a build with debug mode on.

## Known limitations

- The rule table covers the room-rent proportionate deduction, arithmetic and duplicates. It does not yet read policy wordings, sub-limits, co-pay or disease-wise caps.
- The non-payable list is a short sample of the IRDAI list, not the full list.
- On-device extraction accuracy depends on photo quality; every extracted number is editable and the audit reruns instantly.
- The demo bill, hospital, patient and insurer are fictional.
- ClaimAudit gives a calculation and a draft letter, not legal or financial advice.

## Built during the contest

Everything in this repository was written during the #BuildHybridAI 2026 submission period, on 30 November 2026. No earlier code is reused.

## Licence

Apache-2.0

