import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
const srv = spawn("python3", ["-m", "uvicorn", "app.main:app", "--port", "8124"], { cwd: "../backend", env: { ...process.env, STATIC_DIR: "../frontend/dist", ALLOWED_ORIGINS: "http://127.0.0.1:8124" }, stdio: "ignore" });
await new Promise(r => setTimeout(r, 2500));
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const mk = async (m) => { const c = await b.newContext(m ? { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true } : {}); const p = await c.newPage(); p.on("pageerror", e => console.log("ERR", m, e.message)); p.on("console", x => x.type()==="error" && console.log("CON", m, x.text())); await p.goto("http://127.0.0.1:8124"); return p; };
const A = await mk(false), B = await mk(true);
for (const p of [A, B]) { await p.getByRole("button", { name: "Start chatting" }).click(); await p.getByRole("button", { name: /I'm 18\+/ }).click(); }
await new Promise(r => setTimeout(r, 2500));
await A.getByLabel("Message").fill("hello");await new Promise(r => setTimeout(r, 500));console.log("A after fill", await A.evaluate(()=>document.body.innerText.slice(0,60)));
console.log("input count",await B.getByLabel("Message").count(), await B.getByLabel("Message").isVisible()); await B.screenshot({path:"/tmp/b.png"}); console.log(await B.evaluate(() => document.body.innerText.slice(0,200)));
srv.kill(); await b.close();
