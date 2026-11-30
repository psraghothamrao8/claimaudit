// ClaimAudit deterministic engine. No model output is trusted here: every number is recomputed.
// Rules follow the IRDAI Master Circular on Health Insurance Products (2024) as summarised in RULES below.

export const DEFAULT_RULES = {
  version: "2026-11-30",
  // Proportionate deduction applies only to "associated medical expenses" when the room taken costs more than the eligible limit.
  proportionate_categories: ["room", "nursing", "doctor_visit", "surgeon", "anaesthetist", "ot"],
  // Never reduced proportionately (IRDAI 2024: pharmacy, consumables, implants, medical devices, diagnostics).
  exempt_categories: ["pharmacy", "consumables", "implants", "diagnostics"],
  // Small illustrative list of items insurers treat as non-payable (non-medical).
  non_payable_keywords: ["admission kit", "registration", "attendant", "toiletr", "documentation", "file charge", "food for attendant", "telephone", "diet for attendant"],
  arithmetic_tolerance: 1 // rupees
};

const inr = n => "₹" +Math.round(n).toLocaleString("en-IN");
export { inr };

export function classifyNonPayable(desc, rules) {
  const d = desc.toLowerCase();
  return rules.non_payable_keywords.some(k => d.includes(k));
}

export function audit(bill, policy, rules = DEFAULT_RULES) {
  const items = bill.items.map((it, i) => ({ ...it, idx: i + 1, flags: [] }));
  const findings = [];

  // 1. Arithmetic: qty x rate must equal the printed amount.
  for (const it of items) {
    const expect = it.qty * it.rate;
    if (Math.abs(expect - it.amount) > rules.arithmetic_tolerance) {
      const over = it.amount - expect;
      it.flags.push("ARITH");
      findings.push({ rule: "R1-ARITHMETIC", who: "hospital", idx: it.idx, desc: it.desc, amount: over,
        text: `Line ${it.idx} ${it.desc}: ${it.qty} x ${inr(it.rate)} = ${inr(expect)}, billed ${inr(it.amount)}` });
    }
  }
  // 2. Duplicates: same description, rate and qty billed twice.
  const seen = new Map();
  for (const it of items) {
    const key = it.desc.toLowerCase().replace(/\s+/g, " ").trim() + "|" + it.rate + "|" + it.qty;
    if (seen.has(key)) {
      it.flags.push("DUP");
      findings.push({ rule: "R2-DUPLICATE", who: "hospital", idx: it.idx, desc: it.desc, amount: it.amount,
        text: `Line ${it.idx} repeats line ${seen.get(key)} (${it.desc}, ${inr(it.amount)})` });
    } else seen.set(key, it.idx);
  }
  // 3. Printed total vs sum of lines.
  const lineSum = items.reduce((s, it) => s + it.amount, 0);
  if (bill.printed_total != null && Math.abs(lineSum - bill.printed_total) > rules.arithmetic_tolerance) {
    findings.push({ rule: "R3-TOTAL", who: "hospital", amount: bill.printed_total - lineSum,
      text: `Printed total ${inr(bill.printed_total)} differs from sum of lines ${inr(lineSum)}` });
  }

  // Correct, billable amounts (after removing hospital errors) are the base for the claim.
  const fair = items.map(it => {
    let amt = it.amount;
    if (it.flags.includes("DUP")) amt = 0;
    else if (it.flags.includes("ARITH")) amt = it.qty * it.rate;
    return { ...it, fair: amt };
  });

  // 4. Non-payable items (patient pays these; flagged so nobody disputes them wrongly).
  for (const it of fair) if (classifyNonPayable(it.desc, rules)) { it.nonPayable = true; it.flags.push("NONPAY"); }

  // 5. Proportionate deduction.
  const roomLines = fair.filter(it => it.category === "room");
  const roomDays = roomLines.reduce((s, it) => s + it.qty, 0) || 1;
  const actualRoomRate = roomLines.length ? roomLines.reduce((s, it) => s + it.fair, 0) / roomDays : 0;
  const capRate = policy.sum_insured * policy.room_cap_pct / 100;
  const ratio = actualRoomRate > capRate ? capRate / actualRoomRate : 1;

  let correctPayable = 0;
  for (const it of fair) {
    if (it.nonPayable || it.fair === 0) { it.payable = 0; continue; }
    if (it.category === "room") it.payable = Math.min(it.fair, capRate * it.qty);
    else if (rules.proportionate_categories.includes(it.category)) it.payable = it.fair * ratio;
    else it.payable = it.fair;
    correctPayable += it.payable;
  }
  correctPayable = Math.min(correctPayable, policy.sum_insured);

  // 6. Compare with what the insurer actually paid.
  const shortfall = policy.insurer_paid != null ? correctPayable - policy.insurer_paid : null;
  if (shortfall != null && shortfall > rules.arithmetic_tolerance) {
    const wronglyReduced = fair.filter(it => rules.exempt_categories.includes(it.category) && !it.nonPayable)
      .reduce((s, it) => s + it.fair * (1 - ratio), 0);
    findings.push({ rule: "R5-PROPORTIONATE", who: "insurer", amount: shortfall,
      text: `Insurer paid ${inr(policy.insurer_paid)}; correct payable is ${inr(correctPayable)}. Proportionate deduction appears applied to pharmacy, consumables or diagnostics (about ${inr(wronglyReduced)} reduced), which the 2024 IRDAI circular excludes.` });
  }

  const hospitalRecover = findings.filter(f => f.who === "hospital" && f.rule !== "R3-TOTAL").reduce((s, f) => s + f.amount, 0);
  return {
    items: fair, findings, ratio, capRate, actualRoomRate, lineSum, correctPayable,
    insurerPaid: policy.insurer_paid, shortfall: Math.max(0, shortfall || 0), hospitalRecover,
    nonPayableTotal: fair.filter(it => it.nonPayable).reduce((s, it) => s + it.fair, 0),
    totalRecoverable: Math.max(0, shortfall || 0) + hospitalRecover
  };
}

// The only thing that may ever leave the browser. Built from engine output, never from raw text.
export function buildCloudPayload(result, policy) {
  return {
    room_cap_per_day: Math.round(result.capRate),
    room_charged_per_day: Math.round(result.actualRoomRate),
    proportion_ratio: +result.ratio.toFixed(4),
    insurer_paid: Math.round(result.insurerPaid || 0),
    correct_payable: Math.round(result.correctPayable),
    findings: result.findings.map(f => ({ rule: f.rule, against: f.who === "hospital" ? "provider" : "insurer", amount: Math.round(f.amount), line: f.idx ?? null,
      item_category: f.idx ? result.items[f.idx - 1].category : null }))
  };
}

// Code-enforced privacy gate: refuse to send if any sensitive string appears anywhere in the payload.
export function privacyGate(payload, sensitive) {
  const text = JSON.stringify(payload).toLowerCase();
  const leaks = [];
  for (const [label, value] of Object.entries(sensitive)) {
    if (!value) continue;
    const STOP = ["hospital","multispeciality","general","insurance","acute","charges","clinic"];
    const parts = String(value).toLowerCase().split(/[\s,/-]+/).filter(p => p.length >= 4 && !STOP.includes(p));
    for (const p of [String(value).toLowerCase(), ...parts]) if (text.includes(p)) { leaks.push(label); break; }
  }
  // Generic patterns: phone numbers, emails, long ID numbers.
  if (/\b[6-9]\d{9}\b/.test(text)) leaks.push("phone-pattern");
  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/.test(text)) leaks.push("email-pattern");
  return { ok: leaks.length === 0, leaks, bytes: new TextEncoder().encode(JSON.stringify(payload)).length };
}

