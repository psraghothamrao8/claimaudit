import { chromium } from "playwright"; import { spawn } from "child_process";
const srv = { kill(){} };
await new Promise(r => setTimeout(r, 2500));
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1366, height: 900 } });
pg.on("console", m => { if (m.type() === "error") console.log("ERR", m.text()); });
await pg.goto("http://localhost:4317/"); await pg.click("#demo"); await pg.waitForTimeout(1500);
await pg.screenshot({ path: "shot1.png", fullPage: true }); await pg.click("#draft"); await pg.waitForTimeout(800);
await pg.screenshot({ path: "shot2.png", fullPage: true }); await b.close(); srv.kill(); process.exit(0);


