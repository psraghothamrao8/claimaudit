// Demo scenario. All people, hospitals and numbers are fictional.
export const DEMO_POLICY = {
  insurer: "Fictional General Insurance",
  sum_insured: 500000,
  room_cap_pct: 1,            // 1% of sum insured per day for a normal room
  insurer_paid: 94450         // from the insurer settlement letter in the demo
};

export const DEMO_SENSITIVE = {
  patient_name: "Meera Krishnan",
  uhid: "SLH-2026-118734",
  phone: "9845012377",
  policy_no: "FGI/HL/2026/0045981",
  diagnosis: "Acute calculous cholecystitis",
  hospital: "Sri Lakshmi Multispeciality Hospital"
};

// What a careful extraction of the bill image should return. Used to verify the model, and as a labelled fallback when no model is available.
export const DEMO_BILL = {
  printed_total: 172710,
  items: [
    { desc: "Single private AC room", category: "room", qty: 3, rate: 9000, amount: 27000 },
    { desc: "Nursing charges", category: "nursing", qty: 3, rate: 1500, amount: 5400 },
    { desc: "Consultant visit charges", category: "doctor_visit", qty: 4, rate: 1200, amount: 4800 },
    { desc: "Surgeon fee - lap cholecystectomy", category: "surgeon", qty: 1, rate: 45000, amount: 45000 },
    { desc: "Anaesthetist fee", category: "anaesthetist", qty: 1, rate: 13500, amount: 13500 },
    { desc: "Operation theatre charges", category: "ot", qty: 1, rate: 22000, amount: 22000 },
    { desc: "Pharmacy", category: "pharmacy", qty: 1, rate: 18640, amount: 18640 },
    { desc: "Surgical consumables", category: "consumables", qty: 1, rate: 9850, amount: 9850 },
    { desc: "Laboratory investigations", category: "diagnostics", qty: 1, rate: 6200, amount: 6200 },
    { desc: "USG abdomen", category: "diagnostics", qty: 1, rate: 2400, amount: 2400 },
    { desc: "Admission kit", category: "other", qty: 1, rate: 850, amount: 850 },
    { desc: "Registration charges", category: "other", qty: 1, rate: 500, amount: 500 },
    { desc: "Attendant food", category: "other", qty: 3, rate: 350, amount: 1050 },
    { desc: "USG abdomen", category: "diagnostics", qty: 1, rate: 2400, amount: 2400 },
    { desc: "Medical records / documentation", category: "other", qty: 1, rate: 300, amount: 300 },
    { desc: "Physiotherapy session", category: "other", qty: 2, rate: 800, amount: 1600 },
    { desc: "ECG", category: "diagnostics", qty: 1, rate: 450, amount: 450 },
    { desc: "Blood bank - cross match", category: "diagnostics", qty: 1, rate: 1200, amount: 1200 },
    { desc: "Dietician consultation", category: "doctor_visit", qty: 1, rate: 600, amount: 600 },
    { desc: "Oxygen charges", category: "consumables", qty: 6, rate: 250, amount: 1500 },
    { desc: "Bed-side procedure charges", category: "other", qty: 1, rate: 1500, amount: 1500 },
    { desc: "Ambulance (pick-up)", category: "other", qty: 1, rate: 2000, amount: 2000 },
    { desc: "Discharge medicines", category: "pharmacy", qty: 1, rate: 3970, amount: 3970 }
  ]
};


