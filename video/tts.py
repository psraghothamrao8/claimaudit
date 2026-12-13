import asyncio, json, subprocess, pathlib, sys
import edge_tts
ROOT = pathlib.Path(__file__).resolve().parent
VOICE = sys.argv[1] if len(sys.argv) > 1 else "en-US-AndrewNeural"
LINES = [
 ("hook", "Ninety-four thousand, four hundred and fifty rupees. That is what the insurer paid, on a bill of one lakh seventy-two thousand. The room was over the policy limit, so they cut almost everything."),
 ("rule", "But since 2024, India's insurance regulator says that cut can only touch room, nursing, doctor and theatre charges. Never pharmacy, consumables, implants or diagnostics. Checking it means reading a bill full of names, IDs and a diagnosis. Most people will not paste that into a chatbot."),
 ("title", "ClaimAudit checks it for you. And the bill never leaves your device."),
 ("load", "One click loads a real-looking hospital bill, and the insurer's settlement."),
 ("nano", "The photo is read right here in the browser. Then Gemini Nano, running on device through Firebase AI Logic, sorts the unclear lines into the regulator's categories. Nothing is uploaded."),
 ("flags", "A deterministic engine checks every line. It catches a nursing charge that does not multiply out, and an ultrasound billed twice."),
 ("money", "Then it applies the regulator's rule exactly. Twenty thousand rupees the insurer should not have deducted, plus three thousand three hundred in hospital errors. Twenty-three thousand, three hundred and eighty-two rupees to claim back."),
 ("ledger", "Before anything goes to the cloud, the privacy ledger shows exactly what would leave: four hundred and twenty-seven bytes of numbers and rule IDs. Code blocks the call if a name, an ID, a phone number or a diagnosis is inside."),
 ("letters", "Cloud Gemini drafts two dispute letters from those numbers alone. The patient's name and policy number are filled in locally, in the browser."),
 ("arch", "So each side does what it is best at. The private reading happens on device. The careful writing happens in the cloud, on anonymised data. App Check guards every call, and Remote Config holds the rules."),
 ("nums", "And the engine is tested. Two thousand seeded bills. Every injected error found, with zero false positives."),
 ("outro", "ClaimAudit. Your bill stays with you. Your money comes back."),
]
async def main():
    out = []
    for name, text in LINES:
        f = ROOT / f"{name}.mp3"
        await edge_tts.Communicate(text, VOICE, rate="+2%").save(str(f))
        d = float(subprocess.check_output(["ffprobe","-v","error","-show_entries","format=duration","-of","csv=p=0",str(f)]).decode().strip())
        out.append({"name": name, "text": text, "ms": int(d*1000) + 500, "dur": d})
    json.dump(out, open(ROOT/"scenes.json","w"), indent=1)
    print(round(sum(s["ms"] for s in out)/1000, 1), "seconds")
asyncio.run(main())

