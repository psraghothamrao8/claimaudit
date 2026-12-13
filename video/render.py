import asyncio, json, subprocess, pathlib, time, threading, http.server, functools
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent
OUT = ROOT / "out"; OUT.mkdir(exist_ok=True)
S = json.load(open(ROOT / "scenes.json"))
LIVE = "https://psraghothamrao8.github.io/claimaudit/"

def serve():
    h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    h.log_message = lambda *a: None
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), h)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s

async def record(port):
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width": 1280, "height": 720}, record_video_dir=str(OUT / "raw"), record_video_size={"width": 1280, "height": 720})
        t_rec = time.time()
        pg = await ctx.new_page()
        await pg.goto(f"http://127.0.0.1:{port}/film.html"); await pg.wait_for_timeout(1500)
        t_play = time.time()
        await pg.evaluate("([S, live]) => { window.play(S, '', live); }", [S, LIVE])
        await pg.wait_for_function("window.done === true", timeout=400000, polling=500)
        await pg.wait_for_timeout(300)
        v = pg.video; await ctx.close(); path = await v.path(); await b.close()
        return path, t_play - t_rec

def run(*a): subprocess.run(list(a), check=True)

async def main():
    srv = serve()
    raw, offset = await record(srv.server_address[1])
    srv.shutdown()
    total = sum(s["ms"] for s in S) / 1000 + 1.5
    inputs, filt, t = [], [], 0.0
    for i, s in enumerate(S):
        inputs += ["-i", str(ROOT / f"{s['name']}.mp3")]
        d = int((offset + t) * 1000)
        filt.append(f"[{i}:a]adelay={d}|{d}[a{i}]")
        t += s["ms"] / 1000
    n = len(S)
    # Soft ambient bed: three low sine partials, slow tremolo, low-passed, quiet, faded.
    dur = offset + total
    bed = (f"sine=f=110:d={dur}[b1];sine=f=164.8:d={dur}[b2];sine=f=220:d={dur}[b3];"
           f"[b1][b2][b3]amix=inputs=3:normalize=0,tremolo=f=0.15:d=0.4,lowpass=f=700,volume=0.035,"
           f"afade=t=in:d=2,afade=t=out:st={max(0, dur-3)}:d=3[bed]")
    mix = "".join(f"[a{i}]" for i in range(n)) + f"amix=inputs={n}:normalize=0,volume=1.0[vo];[vo][bed]amix=inputs=2:normalize=0[aout]"
    run("ffmpeg", "-y", "-v", "error", *inputs, "-filter_complex", ";".join(filt) + ";" + bed + ";" + mix, "-map", "[aout]", "-c:a", "aac", "-b:a", "160k", str(OUT / "mix.m4a"))
    cut = max(0.0, offset - 0.15)
    run("ffmpeg", "-y", "-v", "error", "-ss", f"{cut:.2f}", "-i", str(raw), "-ss", f"{cut:.2f}", "-i", str(OUT / "mix.m4a"),
        "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-r", "30",
        "-c:a", "copy", "-shortest", "-movflags", "+faststart", str(OUT / "demo.mp4"))
    run("ffmpeg", "-y", "-v", "error", "-ss", f"{cut:.2f}", "-i", str(raw), "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "20",
        "-pix_fmt", "yuv420p", "-r", "30", str(OUT / "demo_silent.mp4"))
    print("ok", round(total, 1), "s, offset", round(offset, 2))

asyncio.run(main())
