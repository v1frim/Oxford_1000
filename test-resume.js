// test-resume.js — 💾 похід переживає оновлення сторінки: лічильники, час, стрічка, XP-базу відновлено, похід на паузі,
// після «Продовжити» гра йде далі; після фіналу/закриття знімок зникає; зіпсований знімок — старт з меню без помилок.
const fs = require("fs"), path = require("path");
const PAGE = "file://" + path.join(__dirname, "index.html");
function chromium(){ for (const t of [process.env.PW_CORE,"playwright-core"].filter(Boolean)) { try { return require(t).chromium; } catch(e){} }
  console.log("⚠️  npm i playwright-core"); process.exit(2); }
function exe(){ const d=fs.readdirSync("/opt/pw-browsers").find(x=>/^chromium-\d/.test(x));
  if(!d){console.log("⚠️  немає Chromium");process.exit(2);} return "/opt/pw-browsers/"+d+"/chrome-linux/chrome"; }
(async () => {
  const b = await chromium().launch({ executablePath: process.env.PW_CHROME || exe(), args: ["--no-sandbox"] });
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  const errs = []; p.on("pageerror", e => errs.push(e.message));
  let bad = 0; const ok = (n, c, x) => { if (!c) bad++; console.log((c ? "✅ " : "❌ ") + n + (c ? "" : " — " + JSON.stringify(x))); };
  await p.goto(PAGE); await p.waitForTimeout(900);
  await p.evaluate(() => questStart()); await p.waitForTimeout(1500);
  const before = await p.evaluate(() => { Q.won = 7; Q.miss = 2; Q.answers = 11; Q.counted = true; Q.xp0 = loadXp() - 60; Q.tm.road = (Q.tm.road || 0) + 125000;
    Q.feed.unshift({ w: "tired", say: "tired", items: [{ v: 5, l: "спроба" }] }); qSaveSession(); return { el: qElapsedMs(), feed: Q.feed.length }; });
  await p.reload(); await p.waitForTimeout(1500);
  const r = await p.evaluate(() => Q && { won: Q.won, miss: Q.miss, answers: Q.answers, counted: Q.counted, xp: loadXp() - Q.xp0, el: qElapsedMs(), held: !!Q.hold,
    resumed: questOverlay.classList.contains("q-resumed"), note: getComputedStyle(document.querySelector(".q-resumed-note")).display,
    feed: Q.feed.length, feedTxt: document.getElementById("q-feed").innerText, vis: !questOverlay.classList.contains("hidden") });
  ok("після оновлення похід відкрито сам", r && r.vis, r);
  ok("лічильники відновлено (перемоги, втечі, відповіді, зарахований похід)", r && r.won === 7 && r.miss === 2 && r.answers === 11 && r.counted, r);
  ok("+XP за похід той самий (база xp0)", r && r.xp === 60, r);
  ok("час походу продовжується, а не з нуля", r && r.el >= before.el - 1000 && r.el >= 125000, [before.el, r && r.el]);
  ok("стрічка XP відновлена", r && r.feed >= 1 && /tired/.test(r.feedTxt), r);
  ok("похід на паузі з підписом «відновлено»", r && r.held && r.resumed && r.note === "block", r);
  await p.evaluate(() => qResume()); await p.waitForTimeout(700);
  const r2 = await p.evaluate(() => ({ held: !!Q.hold, resumed: questOverlay.classList.contains("q-resumed") }));
  ok("«Продовжити» знімає паузу й підпис", !r2.held && !r2.resumed, r2);
  await p.evaluate(() => questClose(false)); await p.waitForTimeout(300);
  ok("після закриття походу знімок стерто", await p.evaluate(() => localStorage.getItem("oxford_quest_resume_v1") === null), null);
  await p.reload(); await p.waitForTimeout(1200);
  ok("без знімка — звичайне меню", await p.evaluate(() => !Q && questOverlay.classList.contains("hidden")), null);
  await p.evaluate(() => localStorage.setItem("oxford_quest_resume_v1", "{зіпсовано"));
  await p.reload(); await p.waitForTimeout(1200);
  ok("зіпсований знімок — меню, знімок прибрано", await p.evaluate(() => !Q && localStorage.getItem("oxford_quest_resume_v1") === null), null);
  ok("без помилок сторінки", !errs.length, errs);
  await b.close();
  console.log(bad ? "❌ ПРОВАЛЕНО: " + bad : "✅ відновлення походу — усе гаразд"); process.exit(bad ? 1 : 0);
})();
