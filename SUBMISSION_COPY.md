# ClaimAudit: Devpost submission copy

## Tagline
Your hospital bill is read on your own device. ClaimAudit finds what your insurer and hospital owe you, and only anonymised numbers ever reach the cloud.

## Inspiration
In India, a family that takes a slightly better hospital room can lose a large part of a health insurance claim. The room-rent rule lets insurers reduce "associated" charges in proportion when the room costs more than the policy limit. Since the 2024 IRDAI master circular, that reduction must not be applied to pharmacy, consumables, implants, medical devices or diagnostics, but settlement letters still apply it to the whole bill. Hospital bills add their own errors. Checking this by hand means reading a dense bill full of personal and medical details, which most people will not paste into a chatbot, and should not.

## What it does
1. Take a photo of the hospital bill. Gemini Nano, running in Chrome through Firebase AI Logic, turns it into line items as structured JSON. The photo never leaves the device.
2. A deterministic engine recomputes the bill: quantity times rate, duplicate lines, printed total, and the IRDAI proportionate deduction applied only where it is allowed. It compares the correct payable amount with what the insurer paid.
3. A Privacy Ledger shows the exact JSON that would leave the browser (427 bytes in the demo), and a code-enforced gate blocks the call if any name, hospital ID, phone, policy number, diagnosis or hospital name is inside.
4. Cloud Gemini drafts two dispute letters, one to the insurer and one to the hospital billing desk, from those anonymised numbers and rule IDs. The model writes placeholders; the real names and numbers are filled in locally.

On the demo bill, ClaimAudit finds Rs 23,382 to claim back: Rs 20,082 wrongly deducted by the insurer, and Rs 3,300 of hospital billing errors.

## How we built it
- Firebase AI Logic hybrid inference, Web SDK. Extraction model: `InferenceMode.PREFER_ON_DEVICE` with image input and a `responseConstraint` schema on device and `responseSchema` in the cloud, so the same call returns the same JSON on either path. Letter model: `InferenceMode.PREFER_IN_CLOUD`. The app reads `response.inferenceSource` and shows ON_DEVICE or IN_CLOUD with measured latency for every call.
- Firebase App Check with reCAPTCHA v3 guards every model call (debug token for local runs).
- Firebase Remote Config holds the rule table (which categories are proportionate or exempt, the non-payable list, the rule version), so rules can change without a redeploy.
- Firebase Hosting serves the app.
- The audit engine and privacy gate are plain JavaScript with no model in the loop, tested by a seeded benchmark: 2,000 synthetic bills, 976/976 injected arithmetic errors and 993/993 duplicates found, 0 false positives.

## Challenges
- Getting identical JSON from Gemini Nano and cloud Gemini: the schema is declared once and passed both as `responseConstraint` and `responseSchema`.
- Deciding what the cloud may see. The answer was to build the cloud payload only from engine output, never from bill text, and to check it in code before the call.

## Accomplishments
- A hybrid split where each side does what it is best at: the private, high-volume reading on device; the long-form writing in the cloud on 427 anonymised bytes.
- The money decision is exact, auditable and works with every model switched off.

## What we learned
On-device models change what users are willing to show an AI. A hospital bill is the clearest case.

## What's next
Policy-wording sub-limits and co-pay, the full IRDAI non-payable list, Hindi, Kannada and Tamil letters, and a pilot with patient-help desks at hospitals.

## Built with
firebase-ai-logic, gemini-nano, gemini, firebase-app-check, firebase-remote-config, firebase-hosting, javascript, vite, chrome

## Built during the submission period
All code was written on 30 November 2026 for this contest. No earlier code is reused.

