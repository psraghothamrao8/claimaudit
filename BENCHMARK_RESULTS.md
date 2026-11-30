# ClaimAudit benchmark

Run on 2026-11-30 with Node v24.18.0, seed 42. Reproduce with `npm run bench`.

| Measure | Result |
|---|---|
| Audit time, demo bill (23 lines), mean of 5000 runs | 0.056 ms |
| Synthetic bills audited | 2000 |
| Injected arithmetic errors found | 976 / 976 |
| Injected duplicate lines found | 993 / 993 |
| False positives (arithmetic or duplicate) | 0 |
| Privacy gate: payloads with an injected personal detail blocked | 16 / 17 |
| Not blocked (by design: common words) | diagnosis:Acute |
| Privacy gate: clean payload allowed | 100 / 100 |
| Demo bill: amount recoverable | Rs 23382 (insurer Rs 20082, hospital Rs 3300) |
| Demo payload size sent to the cloud | 427 bytes |

Model-side numbers (on-device extraction accuracy and latency) depend on the machine and are reported in the app on each run; see README.
