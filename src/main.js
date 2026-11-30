import { audit, buildCloudPayload, privacyGate, DEFAULT_RULES, inr } from "./engine.js";
import { DEMO_BILL, DEMO_POLICY, DEMO_SENSITIVE } from "./demo.js";
import { initFirebase, loadRules, warmDevice, labelLines, writeLetters, firebaseReady, appCheckMode } from "./ai.js";
import { ocr, parseRows, keywordCategory } from "./ocr.js";

const $ = id => document.getElementById(id);
const right = $("right");
let RULES = DEFAULT_RULES, current = null, sensitive = {}, isDemo = false;

function pill(id, text, cls) { const p = $(id); p.textContent = text; p.className = "pill" + (cls ? " " + cls : ""); }

async function boot() {
  const hasNano = typeof self.LanguageModel !== "undefined";
  let avail = "unavailable";
  if (hasNano) { try { avail = await self.LanguageModel.availability(); } catch {} }
  pill("pillDevice", hasNano ? `Gemini Nano: ${avail}` : "Gemini Nano: not in this browser (cloud fallback)", hasNano && avail === "available" ? "on" : "");
  const fb = await initFirebase();
  if (fb.ok) {
    pill("pillCheck", "App Check: " + appCheckMode, "on");
    const r = await loadRules(DEFAULT_RULES); RULES = r.rules; pill("pillRules", r.source, r.source.startsWith("Remote") ? "on" : "");
  } else pill("pillCheck", "Firebase: not configured", "");
}

function readPolicy() {
  return { sum_insured: +$("si").value || 0, room_cap_pct: +$("cap").value || 0, insurer_paid: $("paid").value ? +$("paid").value : null };
}

async function runExtraction(blob) {
  right.innerHTML = `<div class="step"><span class="n">1</span><h3>Reading the bill</h3><span class="meta" id="xmeta">starting</span></div><div class="empty" id="xwait">Reading the photo on this device...</div>`;
  const meta = t => { const m = $("xmeta"); if (m) m.textContent = t; };
  let note = "", source = "KEYWORDS", ms = 0;
  // 1. OCR and strict row parsing, in the browser. Patient header lines are dropped here.
  const t0 = performance.now();
  let parsed = { items: [], printed_total: null, dropped: 0 };
  try { const text = await ocr(blob, p => meta(`OCR on device ${Math.round(p * 100)}%`)); parsed = parseRows(text); }
  catch (e) { note += "OCR failed. "; }
  const ocrMs = performance.now() - t0;
  // 2. Gemini Nano labels each line with an IRDAI charge category (cloud Gemini if the device has no model).
  // Deterministic keyword rules label the obvious lines; only the lines they cannot place go to the model.
  parsed.items.forEach(it => { it.category = keywordCategory(it.desc); it.by = "rule"; });
  const unsure = parsed.items.filter(it => it.category === "other");
  if (firebaseReady && unsure.length) {
    try {
      meta(`Gemini Nano labelling ${unsure.length} unclear lines`);
      const r = await labelLines(unsure.map(i => i.desc), 90000);
      if (r.categories.length === unsure.length) { unsure.forEach((it, i) => { it.category = r.categories[i]; it.by = "model"; }); source = String(r.source).toUpperCase(); ms = r.ms; }
      else note += `Model returned ${r.categories.length} labels for ${unsure.length} lines; keyword rules kept. `;
    } catch (e) { note += "Model unavailable (" + (e.message || e).toString().slice(0, 60) + "); keyword rules kept. "; }
  }
  let bill = { printed_total: parsed.printed_total, items: parsed.items };
  if (!bill.items.length) {
    if (isDemo) { bill = structuredClone(DEMO_BILL); source = "DEMO_FALLBACK"; note += "OCR found no rows; showing the verified demo extraction."; }
    else note += "No bill rows found. Type the lines in below.";
  }
  return { bill, source, ms, ocrMs, dropped: parsed.dropped, note };
}
function accuracy(bill) {
  if (!isDemo) return null;
  let hit = 0;
  for (const ref of DEMO_BILL.items) if (bill.items.some(it => Math.abs(it.amount - ref.amount) < 1 && Math.abs(it.rate - ref.rate) < 1 && it.qty === ref.qty)) hit++;
  return { hit, total: DEMO_BILL.items.length };
}

function render(ex) {
  const policy = readPolicy();
  const t0 = performance.now();
  const r = audit(ex.bill, policy, RULES);
  const auditMs = performance.now() - t0;
  current = { ex, r, policy };
  const acc = accuracy(ex.bill);
  const srcLabel = `OCR on this device ${Math.round(ex.ocrMs || 0)} ms; unclear lines labelled by ` + ({ ON_DEVICE: "Gemini Nano on this device", IN_CLOUD: "cloud Gemini (no on-device model)", KEYWORDS: "keyword rules (no model)", DEMO_FALLBACK: "verified demo data" }[ex.source] || ex.source);
  if (ex.source === "ON_DEVICE") pill("pillDevice", "Extraction: ON-DEVICE", "on"); else if (ex.source === "IN_CLOUD") pill("pillDevice", "Extraction: CLOUD fallback", "cloud");

  const rows = r.items.map(it => {
    const flags = it.flags.map(f => `<span class="flag ${f}">${{ ARITH: "MATH", DUP: "DUPLICATE", NONPAY: "NON-PAYABLE" }[f]}</span>`).join("");
    const prop = RULES.proportionate_categories.includes(it.category) && r.ratio < 1 && !it.nonPayable && it.category !== "room" ? `<span class="flag PROP">x${r.ratio.toFixed(2)}</span>` : "";
    return `<tr class="${it.flags.join(" ")}"><td>${it.idx}</td><td>${it.desc}${flags}${prop}</td><td>${it.category.replace("_", " ")}${it.by === "model" ? ' <span class="flag NANO">NANO</span>' : ""}</td><td class="num"><input data-i="${it.idx - 1}" data-k="qty" value="${it.qty}"></td><td class="num"><input data-i="${it.idx - 1}" data-k="rate" value="${it.rate}"></td><td class="num"><input data-i="${it.idx - 1}" data-k="amount" value="${it.amount}"></td><td class="num">${inr(it.payable)}</td></tr>`;
  }).join("");

  const findings = r.findings.map(f => `<div class="finding ${f.who}"><b>${f.rule}</b>${f.text}</div>`).join("") || `<div class="finding" style="border-left-color:var(--ok)">No errors found.</div>`;

  right.innerHTML = `
  <div class="step"><span class="n">1</span><h3>Bill read</h3><span class="meta">${srcLabel}${ex.ms ? ` ${Math.round(ex.ms)} ms` : ""}${acc ? `, ${acc.hit}/${acc.total} lines exact` : ""}</span></div>
  ${ex.note ? `<div class="note">${ex.note}</div>` : ""}
  <table><thead><tr><th>#</th><th>Item</th><th>Category</th><th class="num">Qty</th><th class="num">Rate</th><th class="num">Billed</th><th class="num">Payable</th></tr></thead><tbody>${rows}</tbody></table>
  <div class="note">Edit any number and the audit reruns instantly. Room limit ${inr(r.capRate)}/day, room taken ${inr(r.actualRoomRate)}/day, so associated charges are paid at ${(r.ratio * 100).toFixed(1)}%.</div>

  <div class="step"><span class="n">2</span><h3>Audit</h3><span class="meta">deterministic rules ${RULES.version}, ${auditMs.toFixed(1)} ms, no model</span></div>
  <div class="big">
    <div class="card"><div class="v acc">${inr(r.totalRecoverable)}</div><div class="l">you can ask to get back</div></div>
    <div class="card"><div class="v">${inr(r.shortfall)}</div><div class="l">from the insurer: correct payable ${inr(r.correctPayable)}, paid ${inr(r.insurerPaid || 0)}</div></div>
    <div class="card"><div class="v">${inr(r.hospitalRecover)}</div><div class="l">from the hospital: billing errors</div></div>
  </div>
  ${findings}
  <div class="note">${inr(r.nonPayableTotal)} of non-medical items (admission kit, registration, attendant food, records) are correctly yours to pay, so ClaimAudit does not dispute them.</div>

  <div class="step"><span class="n">3</span><h3>Privacy ledger</h3><span class="meta" id="gateMeta"></span></div>
  <div class="ledger"><div><h2>Exactly what would leave this device</h2><pre id="payload"></pre></div><div class="card checks" id="checks"></div></div>

  <div class="step"><span class="n">4</span><h3>Dispute letters</h3><span class="meta" id="lmeta">cloud model drafts, personal details filled in locally</span></div>
  <div class="row"><button id="draft">Draft both letters</button><span class="note" id="draftNote"></span></div>
  <div id="letters"></div>`;

  right.querySelectorAll("td input").forEach(inp => inp.addEventListener("change", e => {
    const { i, k } = e.target.dataset; current.ex.bill.items[+i][k] = +e.target.value; render(current.ex);
  }));
  ledger(r);
  $("draft").onclick = () => draft(r);
}

function ledger(r) {
  const payload = buildCloudPayload(r, current.policy);
  const gate = privacyGate(payload, sensitive);
  $("payload").textContent = JSON.stringify(payload, null, 2);
  $("gateMeta").textContent = `${gate.bytes} bytes, ${gate.ok ? "gate passed" : "BLOCKED"}`;
  const labels = { patient_name: "Patient name", uhid: "Hospital ID (UHID)", phone: "Phone number", policy_no: "Policy number", diagnosis: "Diagnosis", hospital: "Hospital name" };
  $("checks").innerHTML = `<h2>Checked in code before any network call</h2>` + Object.keys(labels).map(k =>
    `<div class="${gate.leaks.includes(k) ? "no" : "ok"}">${gate.leaks.includes(k) ? "FOUND" : "absent"}: ${labels[k]}</div>`).join("") +
    `<div class="${gate.leaks.some(l => l.endsWith("pattern")) ? "no" : "ok"}">${gate.leaks.some(l => l.endsWith("pattern")) ? "FOUND" : "absent"}: phone or email patterns</div><div class="ok">Bill image: never uploaded</div>`;
  current.payload = payload; current.gate = gate;
}

function rehydrate(text) {
  const map = { PATIENT_NAME: sensitive.patient_name, POLICY_NO: sensitive.policy_no, CLAIM_NO: sensitive.claim_no || "CLM-____", HOSPITAL: sensitive.hospital, UHID: sensitive.uhid };
  const esc = s => s.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  return esc(text).replace(/\{\{(\w+)\}\}/g, (m, k) => map[k] ? `<mark>${esc(map[k])}</mark>` : m);
}

function templateLetters(p) {
  const ins = p.findings.find(f => f.rule === "R5-PROPORTIONATE");
  const hosp = p.findings.filter(f => f.against === "provider");
  return `To the Grievance Officer, health claims\nPolicy {{POLICY_NO}}, claim {{CLAIM_NO}}, patient {{PATIENT_NAME}}\n\nThe settlement of Rs ${p.insurer_paid} applies proportionate deduction to pharmacy, consumables and diagnostics. Under the IRDAI Master Circular on Health Insurance (2024) these are excluded from proportionate deduction. The correct payable is Rs ${p.correct_payable}. Please pay the shortfall of Rs ${ins ? ins.amount : 0}.\n\n---\n\nTo the Billing Desk, {{HOSPITAL}}\nUHID {{UHID}}, patient {{PATIENT_NAME}}\n\n${hosp.map(f => `- Line ${f.line}: ${f.rule === "R1-ARITHMETIC" ? "quantity times rate does not match the amount" : "billed twice"}, Rs ${f.amount}`).join("\n")}\nPlease issue a corrected bill.`;
}

async function draft(r) {
  if (!current.gate.ok) { $("draftNote").textContent = "Blocked: the privacy gate found personal data in the payload."; return; }
  $("draftNote").textContent = "sending " + current.gate.bytes + " bytes...";
  let text, meta;
  try {
    if (!firebaseReady) throw new Error("Firebase not configured");
    const out = await writeLetters(current.payload);
    text = out.text; meta = `${String(out.source).toUpperCase() === "ON_DEVICE" ? "Gemini Nano on this device" : "cloud Gemini"}, ${Math.round(out.ms)} ms`;
  } catch (e) { text = templateLetters(current.payload); meta = "built-in template (model unavailable)"; }
  $("draftNote").textContent = meta + ". Highlighted details were filled in on this device.";
  $("letters").innerHTML = `<div class="letter">${rehydrate(text)}</div>`;
}

async function loadDemo() {
  isDemo = true; sensitive = { ...DEMO_SENSITIVE, claim_no: "CLM-26-778102" };
  $("si").value = DEMO_POLICY.sum_insured; $("cap").value = DEMO_POLICY.room_cap_pct; $("paid").value = DEMO_POLICY.insurer_paid;
  const blob = await (await fetch(import.meta.env.BASE_URL + "demo-bill.png")).blob();
  $("billImg").src = URL.createObjectURL(blob); $("billImg").style.display = "block";
  $("billCap").textContent = "Demo bill. Patient, hospital and amounts are fictional.";
  render(await runExtraction(blob));
}

async function loadFile(f) {
  isDemo = false; sensitive = {};
  $("billImg").src = URL.createObjectURL(f); $("billImg").style.display = "block"; $("billCap").textContent = f.name;
  render(await runExtraction(f));
}

$("demo").onclick = loadDemo;
$("file").onchange = e => e.target.files[0] && loadFile(e.target.files[0]);
["si", "cap", "paid"].forEach(id => $(id).addEventListener("change", () => current && render(current.ex)));
window.ClaimAudit = { loadDemo, labelLines, warmDevice };
boot();






