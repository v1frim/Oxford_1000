// UI-тест «📜 Завдання дня» + «⚙ Регулятори походу» в меню (05.12.2026, крок 1 — у поточному стилі): рядки завдань,
// відмінки, ✓, оновлення після «+»/«−», північ (таймер відкритої вкладки), модалка регуляторів (−/+/повзунок, збереження,
// «↺ стандартні», прогноз), клавіші в модалці, плашка «📜 Завдання дня» у «Загальній статистиці», 0 помилок консолі.
// Профіль — реалістичний (≈6 тижнів гри), час зафіксовано, пояс — Київ.
// Запуск: PW_CORE=$(dirname $(node -e 'console.log(require.resolve("playwright"))')) node test-daily-ui.js
const fs = require("fs"), path = require("path");
const PAGE = "file://" + path.join(__dirname, "index.html");
function chromium(){ for (const t of [process.env.PW_CORE,"playwright-core"].filter(Boolean)) { try { return require(t).chromium; } catch(e){} }
  console.log("⚠️  npm i playwright-core"); process.exit(2); }
function exe(){ const d=fs.readdirSync("/opt/pw-browsers").find(x=>/^chromium-\d/.test(x));
  if(!d){console.log("⚠️  немає Chromium");process.exit(2);} return "/opt/pw-browsers/"+d+"/chrome-linux/chrome"; }

// Реалістичний профіль — виконується в сторінці (функції гри доступні). Завдання: денне ✓ (12/10 фраз),
// тижневе «Знаю» 6/10 (з 03.12), місячне Duolingo 11/20 (з 28.11).
function seedProfile() {
  const T = todayKey(), D = k => dtAddDays(T, -k);
  localStorage.clear();
  const keys = uniqueWordKeys(), m = {};
  for (let i = 0; i < 1700; i++) m[keys[i]] = i < 1100 ? { s: 3, c: 3, w: 0, n: 0, d: D(10), r: 0 } : { s: 1, c: 1, w: 1, n: 0, d: D(2), r: 0 };
  localStorage.setItem(MASTERY_KEY, JSON.stringify(m));
  const hist = {}, days = {}, duo = {}, gpt = {}, ex = {}, tr = {}, lh = {}, glog = [], qlog = [];
  for (let i = 42; i >= 1; i--) {
    const d = D(i);
    hist[d] = { k: 1100 - i * 10, l: 600 - i * 2, t: WORDS.length };
    if (i % 9 === 4) continue;   // пропущені дні
    days[d] = { correct: 40 + (i * 7) % 23, wrong: 12 + i % 7, skipped: 2, games: i % 3 ? 1 : 0, quests: 1, questPts: 2 };
    duo[d] = 1 + (i % 2);
    if (i % 3 === 0) gpt[d] = 2 + i % 3;
    ex[d] = { r: 8 + (i * 5) % 13, k: 2 };
    if (i <= 3) tr[d] = { k: Array.from({ length: 4 - i }, (_, j) => keys[j + i * 10]), l: [] };
    const ts = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10), 19).getTime();
    const ms = Array.from({ length: 38 + (i * 11) % 19 }, (_, j) => { const c = ["new", "learn", "learn", "learn", "known"][j % 5];
      return { w: keys[j], dir: c === "known" ? "en-def" : "ua-en", ok: (j * 7 + i) % 10 < (c === "new" ? 5 : c === "learn" ? 7 : 9), st: c }; });
    qlog.push({ ts, monsters: ms, phr: 4 + i % 5 });
    const won = ms.filter(x => x.ok).length;
    glog.push({ score: won, wrong: ms.length - won, skipped: 0, mode: "auto", ts, wordCount: 5741, tag: "quest" });
  }
  for (let i = 1; i <= 38; i++) lh[i] = D(40 - i);
  days[T] = { correct: 31, wrong: 9, skipped: 0, games: 0, quests: 1, questPts: 2 };
  duo[T] = 1; ex[T] = { r: 12, k: 1 }; tr[T] = { k: [keys[5]], l: [] };
  localStorage.setItem(MASTERY_HISTORY_KEY, JSON.stringify(hist));
  localStorage.setItem(LB_DAYS_KEY, JSON.stringify(days));
  saveDuoSessions(duo); localStorage.setItem(GPT_KEY, JSON.stringify(gpt)); saveExprXpLog(ex);
  localStorage.setItem(MASTERY_TRANS_KEY, JSON.stringify(tr)); localStorage.setItem(LH_KEY, JSON.stringify(lh));
  localStorage.setItem(QUEST_LOG_KEY, JSON.stringify(qlog)); localStorage.setItem(GAMES_LOG_KEY, JSON.stringify(glog));
  localStorage.setItem(XP_KEY, "49746");
  const W0 = D(2), M0 = D(7);
  localStorage.setItem(DT.KEY, JSON.stringify({ v: 2, day: T, prevD: "gpt", hist: [], tot: { d: 31, w: 4, m: 1 }, dn: {},
    slots: { d: { t: "phr", n: 10, from: T, to: T, b0: 0, done: T }, w: { t: "know", n: 10, from: W0, to: dtAddDays(W0, 6), b0: 0, done: null },
      m: { t: "duo", n: 20, from: M0, to: dtAddDays(M0, 29), b0: 0, done: null } } }));
}

(async () => {
  const b = await chromium().launch({ executablePath: process.env.PW_CHROME || exe(), args:["--no-sandbox"] });
  const errs = [];
  const watch = (p, tag) => {
    p.on("pageerror", e => errs.push(tag + e.message));
    p.on("console", m => { if (m.type() === "error" && !/ERR_TUNNEL|ERR_PROXY|Failed to load resource/.test(m.text())) errs.push(tag + m.text()); });
  };
  const ok = [], bad = []; const t = (n, c, x = "") => (c ? ok : bad).push(n + (x ? " — " + x : ""));
  const J = x => JSON.stringify(x);
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, timezoneId: "Europe/Kyiv" });
  const p = await ctx.newPage(); watch(p, "");
  await p.clock.setFixedTime(new Date("2026-12-05T15:00:00+02:00"));
  await p.goto(PAGE + "?tod=night"); await p.waitForTimeout(500);
  await p.evaluate(seedProfile); await p.reload(); await p.waitForTimeout(1200);

  // ── 1. панель «📜 Завдання дня» ──
  const rows = () => p.evaluate(() => ({
    head: document.querySelector("#dt-panel .panel-lab").textContent.replace(/\s+/g, " ").trim(),
    hidden: document.getElementById("dt-panel").classList.contains("hidden"),
    r: [...document.querySelectorAll("#dt-rows .dt-row")].map(e => ({ slot: e.dataset.slot, ok: e.classList.contains("ok"),
      t: e.querySelector(".dt-t").textContent, left: e.querySelector(".dt-left").textContent, stamp: e.querySelector(".dt-stamp").innerText,
      bar: e.querySelector(".dt-bar i").style.width, h: Math.round(e.getBoundingClientRect().height), over: e.scrollWidth > e.clientWidth + 1 }))
  }));
  const r0 = await rows();
  t("панель видна, у ній 3 рядки: денне / тижневе / місячне", !r0.hidden && J(r0.r.map(x => x.slot)) === '["d","w","m"]', J(r0));
  t("заголовок: «📜 Завдання дня · 1/3 виконано»", r0.head === "📜 Завдання дня · 1/3 виконано", r0.head);
  t("штампи: СЬОГОДНІ / ТИЖНЕВЕ / МІСЯЧНЕ", J(r0.r.map(x => x.stamp)) === '["СЬОГОДНІ","ТИЖНЕВЕ","МІСЯЧНЕ"]', J(r0.r.map(x => x.stamp)));
  t("денне ✓: «(12/10) Пройди 10 фраз», «✓ виконано», смужка 100 %", r0.r[0].ok && r0.r[0].t === "(12/10) Пройди 10 фраз" && r0.r[0].left === "✓ виконано" && r0.r[0].bar === "100%", J(r0.r[0]));
  t("тижневе: «(6/10) Переведи 10 слів у «Знаю»», «ще 4 дн.», 60 %", !r0.r[1].ok && r0.r[1].t === "(6/10) Переведи 10 слів у «Знаю»" && r0.r[1].left === "ще 4 дн." && r0.r[1].bar === "60%", J(r0.r[1]));
  t("місячне: «(11/20) 20 уроків Duolingo», «ще 22 дн.»", !r0.r[2].ok && r0.r[2].t === "(11/20) 20 уроків Duolingo" && r0.r[2].left === "ще 22 дн.", J(r0.r[2]));
  t("1920: рядки в один поверх (≤ 32 px), без переповнення", r0.r.every(x => x.h <= 32 && !x.over), J(r0.r.map(x => [x.h, x.over])));
  const pos = await p.evaluate(() => { const y = s => document.querySelector(s).getBoundingClientRect().top;
    return { xp: y("#xp-section"), dt: y("#dt-panel"), quest: y("#quest-btn"), regs: y("#qt-open"), daily: y("#daily-row") }; });
  t("місце в меню: герой → завдання → Похід → ⚙ регулятори → «Щодня»", pos.xp < pos.dt && pos.dt < pos.quest && pos.quest < pos.regs && pos.regs < pos.daily, J(pos));

  // ── 2. відмінки ──
  const pl = await p.evaluate(() => [["duo", 1], ["duo", 2], ["duo", 5], ["duo", 21], ["duo", 22], ["duo", 11], ["duo", 12], ["phr", 1], ["phr", 3], ["phr", 25],
    ["new", 1], ["new", 4], ["new", 15], ["know", 1], ["know", 2], ["kc", 4], ["kc", 20], ["gpt", 1], ["gpt", 3], ["gpt", 8], ["lh", 2]].map(([k, n]) => dtName(k, n)));
  t("відмінки: 1 урок · 2 уроки · 5 уроків · 21 урок · 22 уроки · 11/12 уроків", J(pl.slice(0, 7)) === J(["1 урок Duolingo", "2 уроки Duolingo", "5 уроків Duolingo", "21 урок Duolingo", "22 уроки Duolingo", "11 уроків Duolingo", "12 уроків Duolingo"]), J(pl.slice(0, 7)));
  t("відмінки: фразу/фрази/фраз · нове слово/нові слова/нових слів", J(pl.slice(7, 13)) === J(["Пройди 1 фразу", "Пройди 3 фрази", "Пройди 25 фраз", "1 нове слово у «Вивчаю»", "4 нові слова у «Вивчаю»", "15 нових слів у «Вивчаю»"]), J(pl.slice(7, 13)));
  t("відмінки: слово/слова · перевірки/перевірок · запит/запити/запитів · 2 уроки LingoHut", J(pl.slice(13)) === J(["Переведи 1 слово у «Знаю»", "Переведи 2 слова у «Знаю»", "Пройди 4 перевірки «Знаю»", "Пройди 20 перевірок «Знаю»", "1 запит GPT", "3 запити GPT", "8 запитів GPT", "2 уроки LingoHut"]), J(pl.slice(13)));
  const plr = await p.evaluate(() => { const keep = localStorage.getItem(DT.KEY), st = DT.state(); st.slots.w.n = 2; st.slots.w.t = "gpt";
    localStorage.setItem(DT.KEY, JSON.stringify(st)); renderDailyTasks(); const x = document.querySelector('.dt-row[data-slot="w"] .dt-t').textContent;
    localStorage.setItem(DT.KEY, keep); renderDailyTasks(); return x; });
  t("рядок у меню бере відмінок: «2 запити GPT»", /\) 2 запити GPT$/.test(plr), plr);

  // ── 3. живе оновлення: «+»/«−» → рядок і ✓ без перезавантаження ──
  await p.evaluate(() => addDuoSession());
  const r1 = await rows();
  t("«+ Duolingo» → місячне (12/20) одразу", r1.r[2].t === "(12/20) 20 уроків Duolingo", r1.r[2].t);
  await p.evaluate(() => { const l = loadExprXpLog(); l[todayKey()] = { r: 9, k: 1 }; saveExprXpLog(l); renderThermo(); });
  const r2 = await rows(), s2 = await p.evaluate(() => document.querySelector("#lb-totals .lb-dt").innerText.replace(/\s+/g, " "));
  t("фраз стало 9 → денне вже не ✓, «⌛ до 23:59», заголовок 0/3", !r2.r[0].ok && r2.r[0].left === "⌛ до 23:59" && /0\/3 виконано/.test(r2.head), J([r2.head, r2.r[0]]));
  t("«Загальна статистика» слідом (dtchange): денних 31, усього 36", /31 денних/.test(s2) && /36 усього/.test(s2), s2);
  await p.evaluate(() => { const l = loadExprXpLog(); l[todayKey()] = { r: 12, k: 1 }; saveExprXpLog(l); renderThermo(); });
  const r3 = await rows();
  t("знову 12 фраз → ✓, 1/3", r3.r[0].ok && /1\/3 виконано/.test(r3.head), r3.head);

  // ── 4. «Загальна статистика» → 📜 ──
  const st = await p.evaluate(() => { const e = document.querySelector("#lb-totals .lb-dt"); const s = DT.stats();
    return { s, nums: [...e.querySelectorAll(".lb-trio-c b")].map(x => +x.textContent), caps: [...e.querySelectorAll(".lb-trio-c small")].map(x => x.textContent),
      lg: e.querySelector(".lb-dt-lg").textContent, rows: document.querySelectorAll("#lb-totals .lb-stat-row").length,
      after: e.previousElementSibling && e.previousElementSibling.textContent }; });
  t("плашка «📜 Завдання дня»: 32 · 4 · 1 · 37 = DT.stats()", J(st.nums) === J([st.s.d, st.s.w, st.s.m, st.s.total]) && J(st.nums) === "[32,4,1,37]", J(st));
  t("підписи: денних · тижневих · місячних · усього; легенда «📜 Завдання дня»", J(st.caps) === '["денних","тижневих","місячних","усього"]' && st.lg === "📜 Завдання дня", J([st.caps, st.lg]));
  t("плашка — після «Точність · 300 слів», статистика не обірвана", /Точність · 300 слів/.test(st.after) && st.rows >= 17, J([st.after, st.rows]));

  // ── 5. регулятори: смужка-вхід і модалка ──
  const sum0 = await p.evaluate(() => document.getElementById("qt-sum").textContent);
  t("смужка «⚙ Регулятори походу · стандартні ▸»", sum0 === "стандартні ▸", sum0);
  await p.click("#qt-open"); await p.waitForTimeout(300);
  const mo = await p.evaluate(() => ({ vis: !document.getElementById("qt-modal").classList.contains("hidden"),
    cards: [...document.querySelectorAll("#qt-grid .qt-c")].map(c => c.dataset.k + "=" + c.querySelector(".qt-c-v").textContent),
    per: [...document.querySelectorAll("#qt-grid .qt-c-f b")].map(x => x.textContent), pred: document.getElementById("qt-pred").innerText.replace(/\s+/g, " "),
    sub: document.querySelector("#qt-modal .sh-sub").textContent, focus: document.activeElement && document.activeElement.id }));
  t("модалка відкрилась: 6 регуляторів зі стандартними значеннями", mo.vis && J(mo.cards) === J(["phrase=15 %", "newN=4 на 30", "kMax=до 8", "extraMul=×1", "duo=3 %", "lh=1,8 %"]), J(mo.cards));
  t("«≈ за похід» на кожному регуляторі", mo.per.length === 6 && mo.per.every(x => /^≈ \d+(,\d)? за похід$/.test(x)), J(mo.per));
  t("підпис «діють із наступного походу», фокус на «Готово»", mo.sub === "діють із наступного походу" && mo.focus === "qt-done", J([mo.sub, mo.focus]));
  t("прогноз: «≈ X % (±Y)», нові / «Вивчаю» / «Знаю» / екстра, примітка про медіану 10 походів",
    /Прогноз точності ≈ \d+ %\(±\d+\)/i.test(mo.pred) && /нові \d+ %/.test(mo.pred) && /«Вивчаю» \d+ %/.test(mo.pred) && /«Знаю» \d+ %/.test(mo.pred)
    && /екстра \(як нові\)/.test(mo.pred) && /≈ за похід — з медіани останніх 10 походів/.test(mo.pred), mo.pred);
  const pct = () => p.evaluate(() => +document.querySelector("#qt-pred .qt-pred-big").textContent.match(/\d+/)[0]);
  const pc4 = await pct();
  await p.click('.qt-c[data-k="phrase"] button[data-d="1"]'); await p.waitForTimeout(80);
  await p.fill('.qt-c[data-k="newN"] input', "8"); await p.waitForTimeout(150);
  await p.click('.qt-c[data-k="lh"] button[data-d="-1"]'); await p.waitForTimeout(150);
  const ch = await p.evaluate(() => ({ q: QT.get(), raw: JSON.parse(localStorage.getItem(QT.KEY) || "null"),
    v: [...document.querySelectorAll("#qt-grid .qt-c-v")].map(x => x.textContent), sum: document.getElementById("qt-sum").textContent }));
  const pc8 = await pct();
  t("+ фрази → 16 %, повзунок нових → 8, − LingoHut → 1,7 % (QT і сховище)", ch.q.phrase === 0.16 && ch.q.newN === 8 && ch.q.lh === 0.017 && ch.raw && ch.raw.newN === 8,
    J(ch.q));
  t("значення в картках оновились", ch.v[0] === "16 %" && ch.v[1] === "8 на 30" && ch.v[5] === "1,7 %", J(ch.v));
  t("більше нових → прогноз точності нижчий", pc8 < pc4, pc4 + " → " + pc8);
  t("смужка в меню показує змінене", /💬 16 %/.test(ch.sum) && /● 8 на 30/.test(ch.sum) && /📚 1,7 %/.test(ch.sum), ch.sum);

  // клавіші в модалці: Enter не стартує похід, Tab не гортає лідерборд, Shift — період; Esc закриває
  const kb = await p.evaluate(() => ({ tab: lbActiveTab, per: lbPeriod }));
  await p.keyboard.press("Tab"); await p.waitForTimeout(80);
  const kb1 = await p.evaluate(() => ({ tab: lbActiveTab, per: lbPeriod }));
  await p.keyboard.press("Shift"); await p.waitForTimeout(80);
  const kb2 = await p.evaluate(() => ({ tab: lbActiveTab, per: lbPeriod, open: !document.getElementById("qt-modal").classList.contains("hidden") }));
  t("Tab у модалці не гортає вкладки лідерборда, Shift — періоди", kb1.tab === kb.tab && kb2.tab === kb.tab && kb2.per === kb.per && kb2.open, J([kb, kb1, kb2]));
  await p.evaluate(() => document.getElementById("qt-done").blur());
  await p.keyboard.press("Enter"); await p.waitForTimeout(250);
  const en = await p.evaluate(() => ({ open: !document.getElementById("qt-modal").classList.contains("hidden"), quest: typeof Q !== "undefined" && !!Q,
    ov: !document.getElementById("quest-overlay").classList.contains("hidden") }));
  t("Enter у модалці = «Готово»: модалка закрилась, похід НЕ стартував", !en.open && !en.quest && !en.ov, J(en));
  await p.reload(); await p.waitForTimeout(1000);
  const per = await p.evaluate(() => ({ q: QT.get(), sum: document.getElementById("qt-sum").textContent, on: document.getElementById("qt-sum").classList.contains("on") }));
  t("після перезавантаження налаштування на місці (і в смужці)", per.q.phrase === 0.16 && per.q.newN === 8 && per.q.lh === 0.017 && per.on, J(per));
  await p.click("#qt-open"); await p.waitForTimeout(250);
  await p.click("#qt-reset"); await p.waitForTimeout(250);
  const rs = await p.evaluate(() => ({ q: QT.get(), raw: localStorage.getItem(QT.KEY), v: [...document.querySelectorAll("#qt-grid .qt-c-v")].map(x => x.textContent),
    r: [...document.querySelectorAll("#qt-grid input")].map(x => x.value) }));
  t("«↺ стандартні»: QT = стандартні, ключ прибрано, картки й повзунки скинуто",
    J(rs.q) === J({ phrase: 0.15, newN: 4, kMax: 8, extraMul: 1, duo: 0.03, lh: 0.018 }) && rs.raw === null && rs.v[0] === "15 %" && J(rs.r) === '["15","4","8","1","3","1.8"]', J(rs));
  await p.keyboard.press("Escape"); await p.waitForTimeout(150);
  const esc = await p.evaluate(() => ({ open: !document.getElementById("qt-modal").classList.contains("hidden"), sum: document.getElementById("qt-sum").textContent }));
  t("Esc закриває; смужка знову «стандартні»", !esc.open && esc.sum === "стандартні ▸", J(esc));
  await p.close();

  // ── 6. вкладка, відкрита через північ: таймер сам переводить завдання на новий день ──
  const p2 = await ctx.newPage(); watch(p2, "північ: ");
  await p2.clock.install({ time: new Date("2026-12-05T23:58:00+02:00") });
  await p2.goto(PAGE + "?tod=night"); await p2.clock.runFor(500);
  await p2.evaluate(seedProfile); await p2.reload(); await p2.clock.runFor(3000);
  const n0 = await p2.evaluate(() => [...document.querySelectorAll("#dt-rows .dt-row")].map(e => e.dataset.slot + (e.classList.contains("ok") ? "✓" : "") + " " + e.querySelector(".dt-left").textContent));
  await p2.clock.runFor(5 * 60 * 1000);   // 00:03 наступного дня — без reload / visibilitychange / кліків
  const n1 = await p2.evaluate(() => ({ day: DT.state().day, r: [...document.querySelectorAll("#dt-rows .dt-row")].map(e => e.dataset.slot + (e.classList.contains("ok") ? "✓" : "") + " " + e.querySelector(".dt-left").textContent),
    head: document.querySelector("#dt-panel .panel-lab").textContent, stat: document.querySelector("#lb-totals .lb-dt").innerText.replace(/\s+/g, " ") }));
  t("23:58: денне ✓, тижневе «ще 4 дн.», місячне «ще 22 дн.»", J(n0) === J(["d✓ ✓ виконано", "w ще 4 дн.", "m ще 22 дн."]), J(n0));
  t("00:03 без дій користувача: новий день, нове денне (не ✓), тижневе «ще 3 дн.», місячне «ще 21 дн.»",
    n1.day === "2026-12-06" && /^d ⌛ до 23:59$/.test(n1.r[0]) && n1.r[1] === "w ще 3 дн." && n1.r[2] === "m ще 21 дн." && /0\/3 виконано/.test(n1.head), J(n1));
  t("учорашнє денне ✓ — у статистиці раз (32 денних, 37 усього)", /32 денних/.test(n1.stat) && /37 усього/.test(n1.stat), n1.stat);
  await p2.close();

  // ── 7. 1366×768 і телефон: без обрізання й горизонтального гортання ──
  for (const [w, h] of [[1366, 768], [390, 844]]) {
    const c3 = await b.newContext({ viewport: { width: w, height: h }, timezoneId: "Europe/Kyiv" });
    const p3 = await c3.newPage(); watch(p3, w + ": ");
    await p3.clock.setFixedTime(new Date("2026-12-05T15:00:00+02:00"));
    await p3.goto(PAGE + "?tod=night"); await p3.waitForTimeout(400);
    await p3.evaluate(seedProfile); await p3.reload(); await p3.waitForTimeout(1100);
    const g = await p3.evaluate(() => { const card = document.querySelector(".card").getBoundingClientRect(), tot = document.getElementById("lb-totals");
      return { hScroll: document.documentElement.scrollWidth > innerWidth, cardBottom: Math.round(card.bottom), vh: innerHeight, docH: document.documentElement.scrollHeight,
        totTop: Math.round(tot.getBoundingClientRect().top), totFits: tot.scrollHeight <= tot.clientHeight + 1,
        rowsOver: [...document.querySelectorAll("#dt-rows .dt-row")].filter(e => e.scrollWidth > e.clientWidth + 1).length }; });
    await p3.click("#qt-open"); await p3.waitForTimeout(300);
    const mg = await p3.evaluate(() => { const r = document.querySelector(".qt-panel").getBoundingClientRect(), grid = document.getElementById("qt-grid");
      return { inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, gridOver: grid.scrollWidth > grid.clientWidth + 1,
        cols: getComputedStyle(grid).gridTemplateColumns.split(" ").length }; });
    if (w === 1366) {
      t("1366×768: картка й «Загальна статистика» вміщаються без гортання сторінки", !g.hScroll && g.docH <= g.vh && g.cardBottom <= g.vh && g.totTop >= 0 && g.totFits && !g.rowsOver, J(g));
      t("1366×768: модалка регуляторів у вікні, 3 колонки, без переповнення", mg.inView && !mg.gridOver && mg.cols === 3, J(mg));
    } else {
      t("телефон: без горизонтального гортання, рядки завдань не обрізані", !g.hScroll && !g.rowsOver, J(g));
      t("телефон: модалка в одну колонку, у вікні", mg.inView && !mg.gridOver && mg.cols === 1, J(mg));
    }
    await c3.close();
  }

  console.log(bad.length ? "❌ ПРОВАЛЕНО:\n  " + bad.join("\n  ") : "✅ " + ok.length + " перевірок пройдено");
  console.log(errs.length ? "❌ помилки консолі:\n  " + errs.join("\n  ") : "✅ 0 помилок консолі");
  await b.close();
  process.exit(bad.length || errs.length ? 1 : 0);
})();
