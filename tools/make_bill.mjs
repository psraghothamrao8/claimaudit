// Renders the fictional demo bill to public/demo-bill.png from src/demo.js, so the image and the reference data never drift.
import { chromium } from "playwright";
import { DEMO_BILL, DEMO_SENSITIVE } from "../src/demo.js";
import { fileURLToPath } from "url";
import path from "path";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const fmt = n => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rows = DEMO_BILL.items.map((it, i) => `<tr><td>${i + 1}</td><td>${it.desc}</td><td class=r>${it.qty}</td><td class=r>${fmt(it.rate)}</td><td class=r>${fmt(it.amount)}</td></tr>`).join("");
const html = `<!doctype html><html><head><meta charset=utf-8><style>
body{margin:0;background:#fff;font:13px/1.35 "Courier New",monospace;color:#222;width:760px;padding:26px 30px}
h1{font:700 19px Georgia,serif;margin:0;text-align:center;letter-spacing:.02em}.sub{text-align:center;font-size:11.5px;color:#444}
.t{text-align:center;font-weight:700;margin:10px 0 6px;border-top:1px solid #444;border-bottom:1px solid #444;padding:3px}
.meta{display:grid;grid-template-columns:1fr 1fr;gap:2px 20px;font-size:12px;margin-bottom:8px}
table{width:100%;border-collapse:collapse}th,td{border-bottom:1px dotted #999;padding:3px 4px;text-align:left}th{border-bottom:1px solid #444}
.r{text-align:right}.tot td{border-top:1px solid #444;font-weight:700}.foot{font-size:11px;color:#555;margin-top:10px}
.stamp{position:absolute;right:60px;bottom:70px;border:2px solid #7a2a8a;color:#7a2a8a;font:700 13px Arial;padding:6px 10px;transform:rotate(-8deg);opacity:.7}
</style></head><body style="position:relative">
<h1>${DEMO_SENSITIVE.hospital.toUpperCase()}</h1><div class=sub>12th Cross, Jayanagar 4th Block, Bengaluru 560011 &middot; NABH Accredited &middot; GSTIN 29ABCDE1234F1Z5</div>
<div class=t>FINAL IP BILL (INTERIM COPY FOR INSURANCE)</div>
<div class=meta><div>Patient : ${DEMO_SENSITIVE.patient_name}</div><div>UHID : ${DEMO_SENSITIVE.uhid}</div>
<div>Age/Sex : 46 / F</div><div>Mobile : ${DEMO_SENSITIVE.phone}</div>
<div>Admitted : 21-11-2026 09:40</div><div>Discharged : 24-11-2026 12:15</div>
<div>Diagnosis : ${DEMO_SENSITIVE.diagnosis}</div><div>Policy No : ${DEMO_SENSITIVE.policy_no}</div>
<div>Room : Single Private AC (B-214)</div><div>Bill No : IP/26/11/04471</div></div>
<table><thead><tr><th>#</th><th>Particulars</th><th class=r>Qty</th><th class=r>Rate</th><th class=r>Amount (Rs)</th></tr></thead><tbody>${rows}
<tr class=tot><td></td><td>GRAND TOTAL</td><td></td><td></td><td class=r>${fmt(DEMO_BILL.printed_total)}</td></tr></tbody></table>
<div class=foot>Amount in words: Rupees One Lakh Seventy Two Thousand Seven Hundred Ten only. E. &amp; O.E. This is a computer generated bill.</div>
<div class=stamp>BILLING DEPT<br>VERIFIED</div></body></html>`;
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 820, height: 600 }, deviceScaleFactor: 1.5 });
await pg.setContent(html); await pg.screenshot({ path: path.join(root, "public", "demo-bill.png"), fullPage: true, type: "png" });
await b.close(); console.log("ok");
