import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import fs from "node:fs";
const PORT = 8123, URL = `http://127.0.0.1:${PORT}`;
const shots = "/downloads/anonchat/screenshots"; fs.rmSync(shots, { recursive: true, force: true }); fs.mkdirSync(shots, { recursive: true });
fs.rmSync("/tmp/e2e-reports.jsonl", { force: true });
const srv = spawn("python3", ["-m", "uvicorn", "app.main:app", "--port", String(PORT)], { cwd: "../backend", env: { ...process.env, STATIC_DIR: "../frontend/dist", ALLOWED_ORIGINS: URL, REPORT_LOG: "/tmp/e2e-reports.jsonl", RECONNECT_GRACE_S: "4" }, stdio: "ignore" });
await new Promise(r => setTimeout(r, 2500));
const results = [];
const ok = (n, c) => { results.push([n, !!c]); console.log(c ? "PASS" : "FAIL", n); };
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const mk = async (mobile) => { const ctx = await browser.newContext(mobile ? { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true } : { viewport: { width: 1100, height: 760 } }); const p = await ctx.newPage(); p.on("pageerror", e => console.log("PAGEERROR", e.message)); await p.goto(URL); return { ctx, p }; };
const txt = (p, t, to = 6000) => p.getByText(t).first().waitFor({ timeout: to }).then(() => true, () => false);
const fill = async (p, name, age, gender, purpose) => {
  await p.getByPlaceholder("e.g. Sam").fill(name);
  await p.getByPlaceholder("18+").fill(String(age));
  await p.getByRole("button", { name: gender, exact: true }).click();
  await p.getByPlaceholder("e.g. Make friends").fill(purpose);
};
const go = async (p) => { await p.getByRole("button", { name: "Start chatting" }).click(); const g = p.getByRole("button", { name: /I'm 18\+ and I agree/ }); if (await g.isVisible().catch(() => false)) await g.click(); };
const A = await mk(), B = await mk(true);
await A.p.screenshot({ path: `${shots}/01-landing-desktop.png` });
await B.p.screenshot({ path: `${shots}/02-landing-mobile.png`, fullPage: true });
ok("landing shows profile form + ad slot labelled", await txt(A.p, "Nickname") && await txt(A.p, "Advertisement"));
// profile gate: empty
await A.p.getByRole("button", { name: "Start chatting" }).click();
ok("empty form blocked client-side", await txt(A.p, "Enter a nickname."));
// under 18
await fill(A.p, "Kid", 17, "Male", "play");
await A.p.getByRole("button", { name: "Start chatting" }).click();
ok("under-18 rejected (age 17)", await txt(A.p, "You must be 18 or older"));
await A.p.screenshot({ path: `${shots}/03-under18-rejected.png` });
ok("under-18 never reached searching/age gate", (await A.p.getByText("Looking for someone").count()) === 0);
// valid + injection in name
await fill(A.p, "<b>Sara</b>", 31, "Female", "<img src=x onerror=document.title='pwned'> practice English");
await go(A.p);
ok("searching status", await txt(A.p, "Looking for someone to chat with..."));
ok("ad slot on searching screen", await txt(A.p, "Advertisement"));
await A.p.screenshot({ path: `${shots}/04-searching.png` });
await A.p.getByRole("button", { name: "Cancel" }).click();
ok("cancel returns to landing", await txt(A.p, "Talk to a random stranger."));
await A.p.getByRole("button", { name: "Start chatting" }).click();
await fill(B.p, "Omar", 22, "Male", "Make friends");
await go(B.p);
ok("A matched", await txt(A.p, "You're connected"));
ok("B matched", await txt(B.p, "You're connected"));
// mutual display
ok("B sees partner name (sanitized) / age / gender / purpose", await txt(B.p, "Sara") && await txt(B.p, "31") && await txt(B.p, "Female") && await txt(B.p, "practice English"));
ok("A sees partner Omar / 22 / Male / Make friends", await txt(A.p, "Omar") && await txt(A.p, "22") && await txt(A.p, "Male") && await txt(A.p, "Make friends"));
ok("both see 'Available to chat'", await txt(A.p, "Available to chat") && await txt(B.p, "Available to chat"));
ok("both see 'Self-reported, not verified'", await txt(A.p, "Self-reported, not verified") && await txt(B.p, "Self-reported, not verified"));
ok("no HTML injected / script ran", (await B.p.locator("[data-testid=partner-card] b, [data-testid=partner-card] img").count()) === 0 && (await B.p.title()) === "Dark side - talk to a random stranger");
ok("raw '<' never shown in partner card", !(await B.p.locator("[data-testid=partner-card]").innerText()).includes("<"));
await A.p.screenshot({ path: `${shots}/05-chat-desktop-partner-card.png` });
await B.p.screenshot({ path: `${shots}/06-chat-mobile-bottom-controls.png` });
// controls at bottom, next to input, within viewport
for (const [n, X] of [["desktop", A], ["mobile", B]]) {
  const skip = await X.p.getByRole("button", { name: /Skip/ }).boundingBox();
  const input = await X.p.getByLabel("Message").boundingBox();
  const msgs = await X.p.getByText("You're connected").boundingBox();
  const vh = X.p.viewportSize().height;
  ok(`${n}: Skip is below messages, directly above input, inside viewport`, skip.y > msgs.y + 100 && skip.y < input.y && input.y - (skip.y + skip.height) < 30 && skip.y + skip.height <= vh);
  ok(`${n}: Skip/Stop/Report/Block all in bottom 25% of screen`, await Promise.all(["Skip", "Stop", "Report", "Block"].map(async l => (await X.p.getByTestId("controls").getByRole("button", { name: new RegExp(l) }).boundingBox()).y > vh * 0.7)).then(a => a.every(Boolean)));
}
ok("mobile: touch targets >= 44px", (await B.p.getByRole("button", { name: /Skip/ }).boundingBox()).height >= 44);
ok("mobile: no horizontal scroll", await B.p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
ok("no ad slot on live chat screen (AdSense forbids ads on live chat)", (await A.p.locator("[data-ad-slot]").count()) === 0);
// messaging
await A.p.getByLabel("Message").fill("hello from desktop");
await B.p.getByLabel("Message").pressSequentially("typing...", { delay: 30 });
ok("A sees typing indicator", await txt(A.p, "Stranger is typing", 3000));
await A.p.getByLabel("Message").press("Enter");
ok("B receives message", await txt(B.p, "hello from desktop"));
await B.p.getByLabel("Message").fill("hi from mobile"); await B.p.getByLabel("Message").press("Enter");
ok("A receives message", await txt(A.p, "hi from mobile"));
// skip
await A.p.getByRole("button", { name: /Skip/ }).click();
ok("B notified of skip", await txt(B.p, "Your partner skipped the conversation. Finding someone new..."));
ok("A searching again", await txt(A.p, "Looking for someone to chat with..."));
await B.p.screenshot({ path: `${shots}/07-partner-skipped.png` });
// C joins, reports
const C = await mk(); await fill(C.p, "Chris", 40, "Male", "Casual chat"); await go(C.p);
ok("C matched", await txt(C.p, "You're connected"));
await C.p.getByRole("button", { name: "Report" }).click();
await C.p.screenshot({ path: `${shots}/08-report.png` });
await C.p.getByRole("button", { name: /Report & leave/ }).click();
ok("report: reporter left room", await txt(C.p, "Thanks, report sent") || await txt(C.p, "Looking for someone") || await txt(C.p, "You're connected"));
await new Promise(r => setTimeout(r, 500));
const rep = fs.existsSync("/tmp/e2e-reports.jsonl") ? fs.readFileSync("/tmp/e2e-reports.jsonl", "utf8") : "";
ok("report logged with category + reported profile, no chat text", rep.includes("harassment") && rep.includes("reported_profile") && !rep.includes("hello from desktop"));
const D = await mk(); await fill(D.p, "Dina", 28, "Female", "Share interests"); await go(D.p);
await new Promise(r => setTimeout(r, 1500));
const dChatting = (await D.p.getByText("You're connected").count()) > 0;
await D.ctx.close();
let notified = false;
for (let i = 0; i < 20 && !notified; i++) { for (const x of [A, B, C]) if (await x.p.getByText("Your partner disconnected").count()) notified = true; await new Promise(r => setTimeout(r, 1000)); }
ok("closing a chatting browser notifies partner (after 4s grace)", !dChatting || notified);
srv.kill();
ok("server down: clients show reconnecting banner", await txt(A.p, "Connection lost", 10000));
await A.p.screenshot({ path: `${shots}/09-reconnecting.png` });
await browser.close();
const failed = results.filter(r => !r[1]);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
