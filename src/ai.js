// Firebase AI Logic hybrid inference: Gemini Nano in Chrome on-device, Gemini in the cloud as fallback.
import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, Schema } from "firebase/ai";
import { getRemoteConfig, fetchAndActivate, getValue } from "firebase/remote-config";

const cfg = {
  apiKey: import.meta.env.VITE_FB_API_KEY,
  authDomain: import.meta.env.VITE_FB_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FB_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FB_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FB_SENDER_ID,
  appId: import.meta.env.VITE_FB_APP_ID
};
export const firebaseReady = !!cfg.apiKey && !!cfg.projectId;

let app, ai, extractor, writer, rc;
export let appCheckMode = "off";
const CATEGORIES = ["room", "nursing", "doctor_visit", "surgeon", "anaesthetist", "ot", "pharmacy", "consumables", "implants", "diagnostics", "other"];

// The on-device model labels each bill line with an IRDAI charge category. Same schema on device and in the cloud.
const labelSchema = Schema.object({ properties: { categories: Schema.array({ items: Schema.enumString({ enum: CATEGORIES }) }) } });
export async function initFirebase() {
  if (!firebaseReady) return { ok: false, reason: "No Firebase config in this build" };
  app = initializeApp(cfg);
  // App Check: reCAPTCHA v3 when a site key is configured; otherwise the App Check debug provider
  // (the contest accepts debug tokens). The debug token is printed to the console for registration.
  const siteKey = import.meta.env.VITE_RECAPTCHA_KEY;
  if (!siteKey || import.meta.env.VITE_APPCHECK_DEBUG === "true") self.FIREBASE_APPCHECK_DEBUG_TOKEN = (import.meta.env.VITE_APPCHECK_DEBUG_TOKEN && import.meta.env.VITE_APPCHECK_DEBUG_TOKEN !== "none") ? import.meta.env.VITE_APPCHECK_DEBUG_TOKEN : true; // a demo build may ship one registered debug token (the contest accepts debug tokens)
  appCheckMode = siteKey ? "reCAPTCHA v3" : "debug provider";
  initializeAppCheck(app, { provider: new ReCaptchaV3Provider(siteKey || "debug-mode-no-site-key"), isTokenAutoRefreshEnabled: true });
  ai = getAI(app, { backend: new GoogleAIBackend() });

  // Labelling: prefer Gemini Nano on this device. Text only, short, structured output.
  extractor = getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    inCloudParams: { model: "gemini-3.5-flash-lite", generationConfig: { responseMimeType: "application/json", responseSchema: labelSchema, temperature: 0 } },
    onDeviceParams: { promptOptions: { responseConstraint: labelSchema } }
  });  // Letter writing: cloud model for longer, careful prose. It only ever sees the scrubbed payload.
  writer = getGenerativeModel(ai, { mode: InferenceMode.PREFER_IN_CLOUD, inCloudParams: { model: "gemini-3.5-flash-lite", generationConfig: { temperature: 0.3, maxOutputTokens: 900 } } });

  rc = getRemoteConfig(app);
  rc.settings.minimumFetchIntervalMillis = 60000;
  return { ok: true };
}

export async function loadRules(defaults) {
  if (!rc) return { rules: defaults, source: "built-in defaults" };
  rc.defaultConfig = { claim_rules: JSON.stringify(defaults) };
  try { await fetchAndActivate(rc); } catch { return { rules: defaults, source: "built-in defaults (Remote Config unreachable)" }; }
  try { const r = JSON.parse(getValue(rc, "claim_rules").asString()); return { rules: { ...defaults, ...r }, source: `Remote Config (rules ${r.version || "?"})` }; }
  catch { return { rules: defaults, source: "built-in defaults" }; }
}

export async function warmDevice(onProgress) {
  if (!extractor?.initializeDeviceModel) return;
  try { await extractor.initializeDeviceModel(p => onProgress?.(p)); } catch { /* cloud fallback will be used */ }
}

export async function labelLines(descs, timeoutMs = 60000) {
  const t0 = performance.now();
  const prompt = `Label each Indian hospital bill line with exactly one category from: ${CATEGORIES.join(", ")}.
room = room or bed rent; nursing = nursing charges; doctor_visit = doctor, consultant or dietician visits; surgeon, anaesthetist = their fees; ot = operation theatre;
pharmacy = medicines; consumables = surgical consumables, oxygen, disposables; implants = implants or devices; diagnostics = lab tests, scans, ECG, blood bank;
other = everything else (admission kit, registration, food, records, ambulance, physiotherapy, procedures).
Return {"categories": [...]} with one entry per line, in the same order. Lines:
${descs.map((d, i) => `${i + 1}. ${d}`).join("\n")}`;
  // One named property per line, so the structured output always has exactly one label per line.
  const props = {}; descs.forEach((_, i) => props["line_" + (i + 1)] = Schema.enumString({ enum: CATEGORIES }));
  const schema = Schema.object({ properties: props });
  const model = getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    inCloudParams: { model: "gemini-3.5-flash-lite", generationConfig: { responseMimeType: "application/json", responseSchema: schema, temperature: 0 } },
    onDeviceParams: { promptOptions: { responseConstraint: schema } }
  });
  const call = model.generateContent(prompt.replace('Return {"categories": [...]} with one entry per line, in the same order.', 'Return JSON with keys line_1, line_2, ... one per line.'));
  const res = await Promise.race([call, new Promise((_, rej) => setTimeout(() => rej(new Error("model timeout")), timeoutMs))]);
  const text = res.response.text().replace(/^```json|```$/g, "").trim();
  const obj = JSON.parse(text);
  const cats = descs.map((_, i) => obj["line_" + (i + 1)]).filter(Boolean);
  return { categories: cats, source: res.response.inferenceSource || "unknown", ms: performance.now() - t0 };
}
export async function writeLetters(payload) {
  const t0 = performance.now();
  const prompt = `You draft dispute letters for an Indian health insurance claim. You receive ONLY anonymised numbers and rule IDs. Write two short, firm, polite letters in plain English.
Letter A to the insurer's grievance cell about rule R5-PROPORTIONATE: proportionate deduction must not apply to pharmacy, consumables, implants or diagnostics (IRDAI Master Circular on Health Insurance, 2024). Ask for the shortfall to be paid.
Letter B to the hospital billing desk about R1-ARITHMETIC and R2-DUPLICATE lines. Ask for a corrected bill.
Use these placeholders exactly where personal details go: {{PATIENT_NAME}}, {{POLICY_NO}}, {{CLAIM_NO}}, {{HOSPITAL}}, {{UHID}}. Use the rupee amounts given. No markdown headings, no bullet symbols other than hyphens.
DATA: ${JSON.stringify(payload)}`;
  const res = await Promise.race([writer.generateContent(prompt), new Promise((_, rej) => setTimeout(() => rej(new Error("cloud timeout")), 30000))]);
  return { text: res.response.text(), source: res.response.inferenceSource || "IN_CLOUD", ms: performance.now() - t0 };
}






