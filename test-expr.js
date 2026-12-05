// Тест розділу «Вирази і сленг» (сесія 47): XP за картки, пункти «Плани» (12 карток =
// 1 пункт), два напрямки з окремими статусами, виключення «Вивчено» з колоди,
// вкладки статусів із лічильниками, значок 💬 у «Прогресі по днях».
// Запуск: npm i playwright-core && node test-expr.js
const fs = require("fs"), path = require("path");
const PAGE = "file://" + path.join(__dirname, "index.html");
function chromium(){ for (const t of [process.env.PW_CORE,"playwright-core"].filter(Boolean)) { try { return require(t).chromium; } catch(e){} }
  console.log("⚠️  npm i playwright-core"); process.exit(2); }
function exe(){ const d=fs.readdirSync("/opt/pw-browsers").find(x=>/^chromium-\d/.test(x));
  if(!d){console.log("⚠️  немає Chromium");process.exit(2);} return "/opt/pw-browsers/"+d+"/chrome-linux/chrome"; }

(async () => {
  const b = await chromium().launch({ executablePath: process.env.PW_CHROME || exe(), args:["--no-sandbox"] });
  const p = await b.newPage({ viewport:{width:1500,height:1000} }); const errs=[];
  p.on("pageerror", e=>errs.push(e.message));
  p.on("console", m=>{ if (m.type()==="error") errs.push(m.text()); });
  await p.goto(PAGE); await p.evaluate(()=>localStorage.clear()); await p.reload(); await p.waitForTimeout(1200);
  const ok=[],bad=[]; const t=(n,c,x="")=>(c?ok:bad).push(n+(x?" — "+x:""));

  // ── 1. Ставки й сховища оголошені до міграцій (TDZ-пастка проекту) ──────────
  const consts = await p.evaluate(() => ({
    card: EXPR_CARD_XP, know: EXPR_KNOW_XP, key: EXPR_XP_KEY,
    kEn: EXPR_STATUS_KEY, kUa: EXPR_STATUS_KEY_UA,
    v17: localStorage.getItem("oxford_xp_formula_v17"),
    backup: BACKUP_KEYS.includes("oxford_expr_xp_v1") && BACKUP_KEYS.includes("oxford_expr_status_ua_v1")
  }));
  t("картка = +1 XP", consts.card === 1, String(consts.card));
  t("«Знаю» = +3 XP", consts.know === 3, String(consts.know));
  t("окремі ключі статусів для двох напрямків", consts.kEn === "oxford_expr_status_v1" && consts.kUa === "oxford_expr_status_ua_v1");
  t("міграція formula_v17 відпрацювала (не впала в TDZ)", consts.v17 === "1", String(consts.v17));
  t("нові ключі в BACKUP_KEYS", consts.backup);

  // ── 2. Модалка відкривається, є обидва ряди вкладок ─────────────────────────
  // крок 2 редизайну: «💬 Вирази» — у шухляді «🧰 Усі режими» (закрита за замовчуванням) → спершу відкрити її
  if (!(await p.isVisible("#expr-btn"))) { await p.click("#more-toggle"); await p.waitForTimeout(150); }
  await p.click("#expr-btn"); await p.waitForTimeout(250);
  t("модалка виразів відкрилась", await p.isVisible("#expr-overlay"));
  t("три вкладки категорій", (await p.$$(".expr-tab")).length === 3);
  // ⚠️ 29.11.2026: замість напрямків + статусів — п'ять ЕТАПІВ фрази (EXPR_STAGES)
  t("п'ять етапів фрази", (await p.$$(".expr-stab")).length === 5);
  const stLabels = await p.$$eval(".expr-stab", es => es.map(e => e.dataset.status));
  t("порядок етапів: нові → вчу → перевірка 1 → перевірка 2 → вивчено", stLabels.join("|") === "new|learn|chk1|chk2|done", stLabels.join("|"));

  // ── 3. Лічильники статусів = розкладка банку по поточному напрямку ──────────
  const c0 = await p.$$eval(".expr-stab", es => es.map(e => Number((e.textContent.match(/\((\d+)\)/)||[])[1])));
  const bankSize = await p.evaluate(() => EXPR_BANK.length);
  t("сума лічильників етапів = розмір банку", c0.reduce((a,x)=>a+x,0) === bankSize, c0.join("+")+" vs "+bankSize);
  t("на старті все в «Нові»", c0[0] === bankSize && c0.slice(1).every(x => x === 0), c0.join("/"));

  // ── 4. Показ картки дає +1 XP і пише подію в лог по днях ────────────────────
  const xp0 = await p.evaluate(() => loadXp());
  await p.click(".expr-practice-btn"); await p.waitForTimeout(200);
  t("тренування стартувало", await p.isVisible(".exf-card"));
  // en беремо зі стану колоди, а не з тексту: у .exf-en домішана кнопка 🔊
  const frontEn = await p.evaluate(() => exprDeck[exprPos].en);
  await p.click('[data-act="reveal"]'); await p.waitForTimeout(150);
  const afterReveal = await p.evaluate(() => ({ xp: loadXp(), log: loadExprXpLog()[gptToday()] || {} }));
  t("показ картки дав +1 XP", afterReveal.xp === xp0 + 1, xp0 + " → " + afterReveal.xp);
  t("подія показу записана в лог по днях", afterReveal.log.r === 1, JSON.stringify(afterReveal.log));
  t("переклад відкрився", await p.isVisible(".exf-ua"));

  // повторний reveal того ж стану не має нараховувати вдруге
  await p.evaluate(() => exprReveal());
  t("повторний reveal не фармить XP", (await p.evaluate(() => loadXp())) === xp0 + 1);

  // ── 5. «Знаю» дає +3 і лише за перехід ─────────────────────────────────────
  await p.click('[data-act="rate"][data-rate="learned"]'); await p.waitForTimeout(150);
  const afterKnow = await p.evaluate(() => ({ xp: loadXp(), log: loadExprXpLog()[gptToday()] || {} }));
  t("«Знаю» дало +3 XP", afterKnow.xp === xp0 + 4, String(afterKnow.xp - xp0));
  t("подія «знаю» записана окремо", afterKnow.log.k === 1, JSON.stringify(afterKnow.log));

  // ── 6. Статус ліг у сховище САМЕ того напрямку ──────────────────────────────
  const split = await p.evaluate(en => ({
    en2ua: JSON.parse(localStorage.getItem("oxford_expr_status_v1") || "{}")[en],
    ua2en: JSON.parse(localStorage.getItem("oxford_expr_status_ua_v1") || "{}")[en]
  }), frontEn);
  t("«вивчено» записалось у US→UA", split.en2ua === "learned", String(split.en2ua));
  t("UA→US лишився незайманим", split.ua2en === undefined, String(split.ua2en));

  // ── 7. Вивчена картка не потрапляє в колоду ЦЬОГО напрямку, але є в іншому ──
  const decks = await p.evaluate(en => {
    exprDir = "en2ua"; exprFilter = "all"; exprStatusFilter = "";
    const a = exprPracticeList().some(x => x.en === en);
    exprStatusFilter = "chk1";   // 29.11: колода етапу «Перевірка 1» — UA→US
    const b = exprPracticeList().some(x => x.en === en);
    exprStatusFilter = "";
    return { inEn: a, inUa: b };
  }, frontEn);
  t("вивчена картка зникла з колоди US→UA", decks.inEn === false);
  // ⚠️ 29.11.2026: UA→US = лише перевірки «Знаю»: щойно вивчена в US→UA — там (перевірка 1, чекає 100-200 фраз)
  t("та сама картка — в колоді UA→US як перевірка «Знаю»", decks.inUa === true && await p.evaluate(en => exprIsCheck(en, "ua2en") && exprCheckK(en) === 1, frontEn));
  const chk = await p.evaluate(en => {
    const snap = ["oxford_expr_due_v1", "oxford_expr_status_v1", "oxford_expr_status_ua_v1"].map(k => [k, localStorage.getItem(k)]);
    const restore = () => snap.forEach(([k, v]) => v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v));
    const D = loadExprDue(), at1 = D.chk.ua2en[en].at - D.n;
    const pick = () => exprQuestPick(new Set());
    const notYet = pick().c.en !== en;
    D.n = D.chk.ua2en[en].at; saveExprDue(D);                       // настало 100-200 фраз
    const p1 = pick();
    exprRateStatus(en, "learned", "ua2en");                         // перевірка 1 ✓
    const D2 = loadExprDue(), k2 = D2.chk.ua2en[en], at2 = k2.at - D2.n;
    D2.n = k2.at; saveExprDue(D2);
    const p2 = pick();
    exprRateStatus(en, "learned", "ua2en");                         // перевірка 2 ✓ → назавжди
    const done = { a: getExprStatus(en, "en2ua"), b: getExprStatus(en, "ua2en"), chk: !!loadExprDue().chk.ua2en[en] };
    restore();
    D.n = D.chk.ua2en[en].at; saveExprDue(D);
    exprRateStatus(en, "learning", "ua2en");                        // перевірка ✗ → випала зі «Знаю»
    const D3 = loadExprDue(), fail = { a: getExprStatus(en, "en2ua"), b: getExprStatus(en, "ua2en"), chk: !!D3.chk.ua2en[en], rep: D3.en2ua[en] - D3.n };
    restore();
    return { at1, notYet, p1: [p1.c.en === en, p1.dir, p1.kind, p1.k], at2, p2: [p2.c.en === en, p2.k], done, fail, p: [exprDueP(0), exprDueP(20), exprDueP(1000)] };
  }, frontEn);
  t("перевірка 1 — через 100-200 фраз, раніше не трапляється", chk.at1 >= 100 && chk.at1 <= 200 && chk.notYet, String(chk.at1));
  t("настала — похід дає її першою, UA→US, 1/2", chk.p1.join() === "true,ua2en,check,1", chk.p1.join());
  t("перевірка 2 — через 1000-1500 фраз, 2/2", chk.at2 >= 1000 && chk.at2 <= 1500 && chk.p2.join() === "true,2", chk.at2 + " " + chk.p2.join());
  t("після 2 перевірок — вивчено в обох, більше не трапляється", chk.done.a === "learned" && chk.done.b === "learned" && !chk.done.chk, JSON.stringify(chk.done));
  t("«ще вчу» на перевірці → випала зі «Знаю», повтор у US→UA за 30-70 фраз", chk.fail.a === "learning" && chk.fail.b === "queue" && !chk.fail.chk && chk.fail.rep >= 30 && chk.fail.rep <= 70, JSON.stringify(chk.fail));
  t("частка повторів росте з кількістю «вчу» (0 / 50% / стеля 85%)", chk.p[0] === 0 && chk.p[1] === 0.5 && chk.p[2] === 0.85, chk.p.join("/"));

  // ── 8. Список: лічильники оновились, кнопка «Тренувати» рахує без вивчених ──
  await p.click('[data-act="list"]'); await p.waitForTimeout(200);
  const c1 = await p.$$eval(".expr-stab", es => es.map(e => Number((e.textContent.match(/\((\d+)\)/)||[])[1])));
  t("лічильник «Перевірка 1» = 1 (після «Знаю»)", c1[2] === 1 && c1[4] === 0, c1.join("/"));
  t("лічильник «Нові» зменшився", c1[0] === bankSize - 1, c1.join("/"));
  const practiceN = Number((await p.$eval(".expr-practice-btn", e => e.textContent)).match(/\((\d+)\)/)[1]);
  t("кнопка тренування не рахує вивчені", practiceN === bankSize - 1, String(practiceN));

  // ── 9. Етап «Перевірка 1»: у списку лише вона, колода — UA→US ────────────────
  await p.click('[data-act="status"][data-status="chk1"]'); await p.waitForTimeout(200);
  const c2 = await p.evaluate(() => ({ cards: document.querySelectorAll(".expr-card").length, n: exprPracticeList().length, when: (document.querySelector(".ex-when") || {}).textContent || "" }));
  t("фільтр «Перевірка 1»: 1 картка, колода з 1, видно «через N фраз»", c2.cards === 1 && c2.n === 1 && /^через \d+ фраз/.test(c2.when), JSON.stringify(c2));

  // ── 10. UA→US: спереду український текст, 🔊 тільки після розкриття ─────────
  await p.click(".expr-practice-btn"); await p.waitForTimeout(200);
  const ua = await p.evaluate(() => ({
    front: document.querySelector(".exf-ua-front") !== null,
    speak: document.querySelector(".exf-speak") !== null,
    txt: document.querySelector(".exf-en").textContent.trim()
  }));
  t("UA→US показує український бік", ua.front, ua.txt);
  t("до розкриття немає 🔊 (не видає відповідь)", ua.speak === false);
  await p.click('[data-act="reveal"]'); await p.waitForTimeout(150);
  const ua2 = await p.evaluate(() => ({
    back: document.querySelector(".exf-en-back") !== null,
    speak: document.querySelector(".exf-speak") !== null
  }));
  t("після розкриття видно англійський бік", ua2.back);
  t("після розкриття 🔊 з'явився", ua2.speak);

  // ── 11. Фільтр статусу перемикається і скидається повторним кліком ──────────
  await p.click('[data-act="list"]'); await p.waitForTimeout(200);
  await p.click('[data-act="status"][data-status="chk1"]'); await p.waitForTimeout(200);   // скинути фільтр п. 9
  await p.click('[data-act="status"][data-status="new"]'); await p.waitForTimeout(200);
  t("фільтр статусу увімкнувся", await p.evaluate(() => exprStatusFilter) === "new");
  await p.click('[data-act="status"][data-status="new"]'); await p.waitForTimeout(200);
  t("повторний клік скидає фільтр", await p.evaluate(() => exprStatusFilter) === "");

  // ── 12. Кнопка-цикл у списку статус міняє, але XP НЕ дає ────────────────────
  const beforeCycle = await p.evaluate(() => loadXp());
  const cycled = await p.evaluate(() => {
    const el = document.querySelector('[data-act="cycle"]');
    const id = el.dataset.id, was = exprStage(id);
    el.click();
    return { was, now: exprStage(id) };
  });
  await p.waitForTimeout(150);
  t("клік по статусу в списку міняє статус", cycled.now !== cycled.was, cycled.was + "→" + cycled.now);
  t("статус зі списку XP не нараховує", (await p.evaluate(() => loadXp())) === beforeCycle);

  // ── 13. Формула XP бачить нове джерело і без нього не падає ─────────────────
  const formula = await p.evaluate(() => {
    const d = "2026-01-05";
    const log = { [d]: { r: 5, k: 2 } };
    const withExpr = computeDayStatsXp(d, {}, [], {}, {}, {}, {}, {}, {}, {}, {}, null, log);
    const without  = computeDayStatsXp(d, {}, [], {}, {}, {}, {}, {}, {}, {}, {});   // старі виклики міграцій
    return { withExpr, without };
  });
  t("computeDayStatsXp рахує 5×1 + 2×3 = 11", formula.withExpr === 11, String(formula.withExpr));
  t("без параметра — стара поведінка (0)", formula.without === 0, String(formula.without));

  // ── 14. У банку більше немає простих слів, прибраних із пісенного сленгу ────
  const plain = await p.evaluate(() => {
    const gone = ["careless","reckless","complacent","genuine","commit","stall","handout",
                  "wristband","intoxicated","defenseless","standout","beginner","outwork"];
    return gone.filter(w => EXPR_BANK.some(x => x.en.toLowerCase() === w));
  });
  t("прості слова прибрані з «Виразів»", plain.length === 0, plain.join(", "));

  // ── 15. Пункти «Плани»: 12 пройдених карток = 1 пункт, із перенесенням залишку ──
  const pts = await p.evaluate(() => {
    const every = EXPR_POINT_EVERY;
    const mk = o => exprPointsByDate(o);
    return {
      every,
      none:  mk({ "2026-01-01": { r: 11, k: 0 } })["2026-01-01"],
      one:   mk({ "2026-01-01": { r: 12, k: 0 } })["2026-01-01"],
      two:   mk({ "2026-01-01": { r: 25, k: 0 } })["2026-01-01"],
      // перенесення: 7 + 7 = 14 → пункт випадає ДРУГОГО дня, не першого
      carry: mk({ "2026-01-01": { r: 7, k: 0 }, "2026-01-02": { r: 7, k: 0 } }),
      // «знаю» саме по собі пунктів НЕ дає — рахуємо лише пройдені картки (r)
      knowOnly: mk({ "2026-01-01": { r: 0, k: 20 } })["2026-01-01"],
      n14: mk({ "2026-11-01": { r: 14, k: 0 } })["2026-11-01"],
      n15: mk({ "2026-11-01": { r: 15, k: 0 } })["2026-11-01"],
      // перехід: 10 карток 27.10 (крок 12, залишок 10) + 5 карток 28.10 = 15 → пункт 28-го за новим кроком
      switch: mk({ "2026-10-27": { r: 10, k: 0 }, "2026-10-28": { r: 5, k: 0 } })
    };
  });
  // сесія 64: з 28.10.2026 поріг 15 карток; дати вище (2026-01) — історичні, рахуються по 12
  t("поточний поріг пункту = 15 карток (історія до 28.10 — 12)", pts.every === 15 && pts.n14 === undefined && pts.n15 === 1 && pts.switch["2026-10-28"] === 1, JSON.stringify(pts));
  t("11 карток — ще нуль пунктів", pts.none === undefined, String(pts.none));
  t("12 карток = 1 пункт", pts.one === 1, String(pts.one));
  t("25 карток = 2 пункти", pts.two === 2, String(pts.two));
  t("залишок переноситься на наступний день", pts.carry["2026-01-01"] === undefined && pts.carry["2026-01-02"] === 1, JSON.stringify(pts.carry));
  t("«знаю» без показів пунктів не дає", pts.knowOnly === undefined, String(pts.knowOnly));

  // пункт реально доходить до термометра
  const thermo = await p.evaluate(() => {
    const log = { "2026-01-01": { r: 24, k: 0 } };
    const ex = exprPointsByDate(log);
    return thermoRawForDate("2026-01-01", {}, {}, {}, {}, {}, {}, {}, {}, ex);
  });
  t("thermoRawForDate бачить пункти за вирази", thermo === 2, String(thermo));
  const thermoOld = await p.evaluate(() => thermoRawForDate("2026-01-01", {}, {}, {}, {}, {}, {}, {}, {}));
  t("без параметра — стара поведінка (0 пунктів)", thermoOld === 0, String(thermoOld));

  // ── 16. Значок 💬 у «Прогресі по днях» ─────────────────────────────────────
  const prog = await p.evaluate(() => {
    const html = _progMetaHtml(0, 0, 0, 0, 0, 0, 0, 17);
    return { withExpr: html, without: _progMetaHtml(0, 0, 0, 0, 0, 0, 0, 0) };
  });
  t("💬 з'являється в рядку прогресу", /💬/.test(prog.withExpr) && /17/.test(prog.withExpr) && /prog-expr/.test(prog.withExpr), prog.withExpr);
  t("без карток значка нема", prog.without === "", prog.without);
  const progLive = await p.evaluate(() => {
    renderProgressPanel();
    return document.querySelector("#prog-list .prog-expr") !== null;
  });
  t("сьогоднішній рядок показує 💬 після тренування", progLive);

  console.log((bad.length ? "❌ " + bad.length + " помилок:\n" + bad.map(x=>"   • "+x).join("\n") + "\n" : "") +
              "✅ " + ok.length + " перевірок пройдено");
  console.log(errs.length ? "❌ помилки консолі:\n" + errs.map(x=>"   • "+x).join("\n") : "✅ 0 помилок консолі");
  await b.close();
  process.exit(bad.length || errs.length ? 1 : 0);
})();
