// Local benchmark for the deterministic parts of ClaimAudit. Run: npm run bench
import { audit, buildCloudPayload, privacyGate, DEFAULT_RULES } from "../src/engine.js";
import { DEMO_BILL, DEMO_POLICY, DEMO_SENSITIVE } from "../src/demo.js";

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const r = rng(42);
const cats = ["room", "nursing", "doctor_visit", "surgeon", "anaesthetist", "ot", "pharmacy", "consumables", "diagnostics", "other"];

// 1. Engine speed on the demo bill.
let t0 = performance.now(); const N = 5000;
for (let i = 0; i < N; i++) audit(DEMO_BILL, DEMO_POLICY, DEFAULT_RULES);
const perAudit = (performance.now() - t0) / N;

// 2. Seeded synthetic bills with injected errors: does the engine find exactly the injected ones?
let injectedArith = 0, foundArith = 0, injectedDup = 0, foundDup = 0, falsePos = 0; const B = 2000;
for (let b = 0; b < B; b++) {
  const items = [{ desc: "Room", category: "room", qty: 1 + Math.floor(r() * 6), rate: 3000 + Math.floor(r() * 9) * 1000 }];
  items[0].amount = items[0].qty * items[0].rate;
  const n = 8 + Math.floor(r() * 20);
  for (let i = 0; i < n; i++) { const qty = 1 + Math.floor(r() * 5), rate = 100 + Math.floor(r() * 300) * 50; items.push({ desc: "Item " + i, category: cats[Math.floor(r() * cats.length)], qty, rate, amount: qty * rate }); }
  let dupIdx = -1, srcIdx = -1; if (r() < 0.5) { srcIdx = 1 + Math.floor(r() * n); items.push({ ...items[srcIdx] }); dupIdx = items.length; injectedDup++; }
  let arithIdx = r() < 0.5 ? 1 + Math.floor(r() * n) : -1; if (arithIdx === srcIdx) arithIdx = -1;
  if (arithIdx > 0) { items[arithIdx].amount += 100 * (1 + Math.floor(r() * 20)); injectedArith++; }
  const res = audit({ printed_total: null, items }, { sum_insured: 500000, room_cap_pct: 1, insurer_paid: null });
  for (const f of res.findings) {
    if (f.rule === "R1-ARITHMETIC") { if (f.idx === arithIdx + 1) foundArith++; else falsePos++; }
    if (f.rule === "R2-DUPLICATE") { if (f.idx === dupIdx) foundDup++; else falsePos++; }
  }
}

// 3. Privacy gate: inject each sensitive value into a payload and check it is always blocked; clean payloads always pass.
const base = buildCloudPayload(audit(DEMO_BILL, DEMO_POLICY), DEMO_POLICY);
let blocked = 0, trials = 0, cleanPass = 0; const missed = [];
for (const [k, v] of Object.entries(DEMO_SENSITIVE)) for (const variant of [v, v.toUpperCase(), ` ${v.split(" ")[0]} `]) {
  if (variant.trim().length < 4) continue; trials++;
  const p = structuredClone(base); p.findings[0].note = variant; if (!privacyGate(p, DEMO_SENSITIVE).ok) blocked++; else missed.push(k + ":" + variant.trim());
}
for (let i = 0; i < 100; i++) if (privacyGate(base, DEMO_SENSITIVE).ok) cleanPass++;

const demo = audit(DEMO_BILL, DEMO_POLICY);
const out = `# ClaimAudit benchmark

Run on ${new Date().toISOString().slice(0, 10)} with Node ${process.version}, seed 42. Reproduce with \`npm run bench\`.

| Measure | Result |
|---|---|
| Audit time, demo bill (23 lines), mean of ${N} runs | ${perAudit.toFixed(3)} ms |
| Synthetic bills audited | ${B} |
| Injected arithmetic errors found | ${foundArith} / ${injectedArith} |
| Injected duplicate lines found | ${foundDup} / ${injectedDup} |
| False positives (arithmetic or duplicate) | ${falsePos} |
| Privacy gate: payloads with an injected personal detail blocked | ${blocked} / ${trials} |
| Not blocked (by design: common words) | ${missed.join(", ") || "none"} |
| Privacy gate: clean payload allowed | ${cleanPass} / 100 |
| Demo bill: amount recoverable | Rs ${Math.round(demo.totalRecoverable)} (insurer Rs ${Math.round(demo.shortfall)}, hospital Rs ${Math.round(demo.hospitalRecover)}) |
| Demo payload size sent to the cloud | ${privacyGate(buildCloudPayload(demo, DEMO_POLICY), DEMO_SENSITIVE).bytes} bytes |

Model-side numbers (on-device extraction accuracy and latency) depend on the machine and are reported in the app on each run; see README.
`;
import { writeFileSync } from "fs";
writeFileSync(new URL("../BENCHMARK_RESULTS.md", import.meta.url), out);
console.log(out);

