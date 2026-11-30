// Local, deterministic reading of the bill photo: OCR in the browser, then a strict line parser.
// Only table rows (description, qty, rate, amount) survive; header lines with the patient's details are dropped here,
// before any model sees the text.
import { createWorker } from "tesseract.js";

let worker;
export async function ocr(blob, onProgress) {
  if (!worker) { worker = await createWorker("eng", 1, { logger: m => m.status === "recognizing text" && onProgress?.(m.progress) }); await worker.setParameters({ tessedit_pageseg_mode: "4", preserve_interword_spaces: "1" }); }
  const { data } = await worker.recognize(blob);
  return data.text;
}

const num = s => +String(s).replace(/[,\s]/g, "").replace(/[Oo]/g, "0");
const ROW = /^\s*(\d{1,3})\s+(.+?)\s+(\d{1,3})\s+([\d,]+\.\d{2})\s+([\d,]+\.\d{2})\s*$/;
const TOTAL = /grand\s*total\D*([\d,]+\.\d{2})/i;

export function parseRows(text) {
  const items = []; let printed_total = null, dropped = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/[|]/g, " ").replace(/\s{2,}/g, " ").trim();
    if (!line) continue;
    const t = line.match(TOTAL); if (t) { printed_total = num(t[1]); continue; }
    const m = line.match(ROW);
    if (m) items.push({ desc: m[2].trim(), qty: num(m[3]), rate: num(m[4]), amount: num(m[5]) });
    else dropped++;
  }
  return { items, printed_total, dropped };
}

// Keyword fallback used only when no model is available.
const KW = [["room", /room|bed charge|ward/i], ["nursing", /nursing/i], ["surgeon", /surgeon/i], ["anaesthetist", /anaesth|anesth/i],
  ["ot", /operation theatre|\bot\b|theatre/i], ["pharmacy", /pharmacy|medicine|drug/i], ["consumables", /consumable|oxygen|disposable/i],
  ["implants", /implant|stent|mesh/i], ["diagnostics", /lab|investigation|usg|ultrasound|x-?ray|ct |mri|ecg|blood bank|cross match|scan/i],
  ["doctor_visit", /visit|consult|dietician/i]];
export function keywordCategory(desc) { for (const [c, re] of KW) if (re.test(desc)) return c; return "other"; }


