// Тест «⚔️ Похід героя» (сесія 61): бій → перемога / втеча з вивченням → стоп → арена → фінал.
// Запуск: npm i playwright-core && node test-quest.js
const fs = require("fs"), path = require("path");
const PAGE = "file://" + path.join(__dirname, "index.html") + "?noresume";
function chromium(){ for (const t of [process.env.PW_CORE,"playwright-core"].filter(Boolean)) { try { return require(t).chromium; } catch(e){} }
  console.log("⚠️  npm i playwright-core"); process.exit(2); }
function exe(){ const d=fs.readdirSync("/opt/pw-browsers").find(x=>/^chromium-\d/.test(x));
  if(!d){console.log("⚠️  немає Chromium");process.exit(2);} return "/opt/pw-browsers/"+d+"/chrome-linux/chrome"; }

(async () => {
  const b = await chromium().launch({ executablePath: process.env.PW_CHROME || exe(), args:["--no-sandbox"] });
  const p = await b.newPage({ viewport:{width:1500,height:900} }); const errs=[];
  p.addInitScript(() => { window.__QUEST_CHANCE = { phrase: 0, side: 0 }; window.__QUEST_SIDE_MIN = { duo: 0, lh: 0 }; });   // 01.12: пороги 10/15 монстрів — окремо нижче   // сесія 64: фраза/квест — випадкові, тут вимкнено
  p.on("pageerror", e=>errs.push(e.message));
  p.on("console", m=>{ if (m.type()==="error") errs.push(m.text()); });
  await p.goto(PAGE); await p.evaluate(()=>localStorage.clear()); await p.reload(); await p.waitForTimeout(1200);
  const ok=[],bad=[]; const t=(n,c,x="")=>(c?ok:bad).push(n+(x?" — "+x:""));
  const right = () => p.evaluate(() => mode === "ua-en" ? getEn(currentWord)[0] : getUa(currentWord)[0]);
  const fight = () => p.waitForFunction(() => Q && Q.phase === "fight", null, { timeout: 9000 });
  const day = () => p.evaluate(() => loadDays()[todayKey()] || {});

  t("кнопка «⚔️ Похід героя» у меню", await p.isVisible("#quest-btn"));
  const xp0 = await p.evaluate(() => loadXp());
  await p.click("#quest-btn"); await p.waitForTimeout(300);
  t("похід відкривається на весь екран", await p.isVisible("#quest-overlay"));
  t("герой на сцені (SVG)", await p.evaluate(() => !!document.querySelector("#q-hero svg.hero-svg")));
  await p.keyboard.press("Enter"); await p.waitForTimeout(200);
  t("Enter у поході НЕ відкриває «Тренування»", !(await p.isVisible("#train-modal")));

  // 1. перемога
  await fight(); await p.waitForTimeout(200);
  const m1 = await p.evaluate(() => ({ idx: Q.cur.idx, word: document.querySelector(".q-mon .qm-word").textContent, shown: Q.cur.shown,
    svg: !!document.querySelector(".q-mon svg.qm-svg"), lv: cefrLevelOf(WORDS[Q.cur.idx]),
    cls: document.querySelector(".q-mon").className }));
  t("з'явився монстр зі словом над головою", m1.svg && m1.word === m1.shown, m1.word);
  t("вид монстра — за рівнем CEFR слова", m1.cls.includes("lv-" + m1.lv), m1.cls);
  await p.fill("#q-answer", await right()); await p.waitForTimeout(400);
  const a1 = await p.evaluate(i => ({ won: Q.won, s: mStreak(loadMastery()[wordKey(WORDS[i])]), dead: !!document.querySelector(".q-mon.dead") }), m1.idx);
  t("правильна відповідь — монстр повалений", a1.won === 1 && a1.dead);
  t("перемога йде в mastery (streak 1)", a1.s === 1, String(a1.s));
  let d = await day();
  t("день: +1 правильна, похід = 1 «похід» (не гра)", d.correct === 1 && d.quests === 1 && !d.games, JSON.stringify(d));

  // 2. втеча: помилка → картка вивчення → Готово → 3 правильні → втеча
  await fight(); await p.waitForTimeout(200);
  const idx2 = await p.evaluate(() => Q.cur.idx);
  await p.fill("#q-answer", "абракадабра"); await p.keyboard.press("Enter"); await p.waitForTimeout(700);
  const st = await p.evaluate(() => ({ phase: Q.phase, card: document.getElementById("q-card").textContent }));
  t("помилка — одразу картка зі словом і прикладом", st.phase === "study" && /Готово/.test(st.card), st.phase);
  t("помилка йде в mastery (streak 0)", await p.evaluate(i => mStreak(loadMastery()[wordKey(WORDS[i])]) === 0, idx2));
  d = await day();
  t("день: +1 неправильна", d.wrong === 1 && d.quests === 1 && !d.games, JSON.stringify(d));
  t("утечений монстр одразу збережений для арени (переживе обрив походу)", await p.evaluate(i => loadQArena().includes(wordKey(WORDS[i])), idx2));
  const said = await p.evaluate(() => { window.__said = []; const o = speak; window.speak = speak = w => window.__said.push(w);
    const hw = document.querySelector("#q-card .qc-word .hw, #q-card .qc-ex .hw"); if (hw) hw.click();
    const n = window.__said.length; speak = o; return { n, hw: !!hw }; });
  t("клік по слову на картці озвучує його", said.hw && said.n === 1, JSON.stringify(said));
  const enHw = await p.evaluate(() => { const el = document.querySelector("#q-card .qc-word .hw"); return el ? { t: el.textContent, tr: !!el.dataset.trans, ipa: !!el.dataset.ipa } : null; });
  t("на картці англійське слово — з ховером перекладу й транскрипції", enHw && enHw.tr && enHw.ipa, JSON.stringify(enHw));
  // ± запит GPT біля значка 🤖 GPT (сесія 63): + рахує, показує число, − віднімає; картка й фаза не міняються
  const g0 = await p.evaluate(() => ({ n: loadGptRequests()[gptToday()] || 0, xp: loadXp(), plus: !!document.querySelector("#q-card .gpt-ctl [data-gpt='+']"), minus: !!document.querySelector("#q-card .gpt-ctl [data-gpt='-']") }));
  t("картка: «+» біля GPT, «−» прихований при 0", g0.plus && !g0.minus, JSON.stringify(g0));
  await p.click("#q-card .gpt-ctl [data-gpt='+']"); await p.click("#q-card .gpt-ctl [data-gpt='+']"); await p.waitForTimeout(100);
  const g1 = await p.evaluate(() => ({ n: loadGptRequests()[gptToday()] || 0, xp: loadXp(), shown: (document.querySelector("#q-card .gpt-n") || {}).textContent, phase: Q.phase, end: (document.querySelector("#end-screen .gpt-n") || {}).textContent }));
  t("«+» двічі → 2 запити, +2×GPT_XP, число на картці й на фінал-екрані, похід далі на картці", g1.n === g0.n + 2 && g1.xp === g0.xp + 34 && g1.shown === "2" && g1.end === "2" && g1.phase === "study", JSON.stringify(g1));
  await p.click("#q-card .gpt-ctl [data-gpt='-']"); await p.waitForTimeout(100);
  const g2 = await p.evaluate(() => ({ n: loadGptRequests()[gptToday()] || 0, xp: loadXp(), shown: (document.querySelector("#q-card .gpt-n") || {}).textContent, foc: document.activeElement && document.activeElement.dataset.gpt }));
  t("«−» → 1 запит, XP назад, фокус знято з кнопки", g2.n === g0.n + 1 && g2.xp === g0.xp + 17 && g2.shown === "1" && !g2.foc, JSON.stringify(g2));
  await p.click("#q-card .gpt-ctl [data-gpt='-']"); await p.waitForTimeout(100);
  const card2 = await p.evaluate(() => {
    const ua = document.querySelector("#q-card .qc-exua"), gt = document.querySelector("#q-card .qc-links .gt-link:not(.gpt)"), gpt = document.querySelector("#q-card .qc-links .gpt");
    const blur0 = ua ? getComputedStyle(ua).filter : "";
    if (ua) ua.click();
    const g0 = loadGptRequests()[gptToday()] || 0;
    document.addEventListener("click", e => e.preventDefault(), { capture: true, once: true });
    if (gpt) gpt.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));   // preventDefault вище — без нової вкладки
    return { ua: !!ua, blur0, open: ua ? getComputedStyle(ua).filter : "", gt: gt ? gt.href : "", en: Q.say, gpt: !!gpt, gptN: (loadGptRequests()[gptToday()] || 0) - g0 };
  });
  await p.waitForTimeout(300);   // transition .2s
  card2.open = await p.evaluate(() => { const ua = document.querySelector("#q-card .qc-exua"); return ua ? getComputedStyle(ua).filter : ""; });
  await p.hover("#q-card .qc-exua"); await p.waitForTimeout(300);
  card2.enBlur = await p.evaluate(() => getComputedStyle(document.querySelector("#q-card .qc-ex")).filter);
  await p.mouse.move(5, 5); await p.waitForTimeout(300);
  card2.enBack = await p.evaluate(() => getComputedStyle(document.querySelector("#q-card .qc-ex")).filter);
  t("наводиш на переклад — англійське речення розмивається, прибрав — знову видно", !card2.ua || (/blur/.test(card2.enBlur) && card2.enBack === "none"), JSON.stringify(card2));
  t("переклад речення заблюрено, клік — показує", !card2.ua || (/blur/.test(card2.blur0) && card2.open === "none"), JSON.stringify(card2));
  t("на картці — Перекладач із цим словом і GPT (клік = запит)", card2.gt.includes("translate.google.com") && card2.gt.includes(encodeURIComponent(card2.en)) && card2.gpt && card2.gptN === 1, JSON.stringify(card2));
  const keys = await p.evaluate(() => { const o = speak, out = []; speak = w => out.push(w);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    speak = o; return { out, ex: Q.sayEx, say: Q.say }; });
  t("на картці: Пробіл — речення, Tab — слово", keys.out[0] === keys.ex && keys.out[1] === keys.say, JSON.stringify(keys));
  await p.keyboard.press("Enter"); await p.waitForTimeout(200);
  t("Enter — «Готово», почалось повторення", await p.evaluate(() => Q.phase === "drill"));
  const dirs = [];
  await p.fill("#q-answer", await right()); await p.waitForTimeout(250);
  t("правильна в повторенні — лічильник 1", await p.evaluate(() => Q.drill.n === 1));
  const bub = await p.evaluate(() => { const o = speak, out = []; speak = w => out.push(w);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true })); speak = o;
    return { bubble: Q.mon.querySelector(".qm-word").textContent, shown: currentShown, mode, out }; });
  t("у повторенні бульбашка монстра = промпт картки (не підказує відповідь)", bub.bubble === bub.shown, JSON.stringify(bub));
  t("Tab у повторенні озвучує англійське лише в US→UA", bub.mode === "en-ua" ? bub.out[0] === bub.shown : bub.out.length === 0, JSON.stringify(bub));
  t("правильна в повторенні — герой б'є монстра", await p.evaluate(() => document.getElementById("q-hero").classList.contains("strike") && Q.mon.classList.contains("hit")));
  const modeBeforeWrong = await p.evaluate(() => mode);
  await p.fill("#q-answer", "ні"); await p.keyboard.press("Enter"); await p.waitForTimeout(120);
  t("помилка в повторенні — монстр б'є героя", await p.evaluate(() => document.getElementById("q-hero").classList.contains("hurt") && Q.mon.classList.contains("strike-back")));
  await p.waitForTimeout(1800);
  t("помилка в повторенні НЕ обнуляє лічильник (3 правильні не обов'язково поспіль)", await p.evaluate(() => Q.drill.n === 1 && Q.phase === "drill"));
  const modeAfterWrong = await p.evaluate(() => mode);
  t("після помилки в повторенні — зворотний напрямок (бачиш те слово, якого не знав)", modeAfterWrong !== modeBeforeWrong, modeBeforeWrong + " → " + modeAfterWrong);
  const xpBeforeDrill = await p.evaluate(() => loadXp());
  for (let i = 0; i < 2; i++) { dirs.push(await p.evaluate(() => mode)); await p.fill("#q-answer", await right()); await p.waitForTimeout(250); }
  t("повторення — в обидва боки", new Set(dirs).size === 2, dirs.join(","));
  t("після 3 правильних — втеча", await p.evaluate(() => Q.phase === "flee" || Q.phase === "walk"));
  t("вивчене посеред походу слово = +5 XP (сесія 64)", (await p.evaluate(() => loadXp())) - xpBeforeDrill === 5);
  t("журнал для перерахунку XP: день.questDrill2 = 1 (по 5 XP), старе questDrill не росте", (await day()).questDrill2 === 1 && !(await day()).questDrill);
  t("повторення посеред походу mastery НЕ чіпає", await p.evaluate(i => mStreak(loadMastery()[wordKey(WORDS[i])]) === 0, idx2));

  // 3. стоп → арена
  await fight(); await p.waitForTimeout(200);
  await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  const pause = await p.evaluate(() => document.getElementById("q-card").textContent);
  const feed = await p.evaluate(() => [...document.querySelectorAll("#q-feed .qf-row")].map(r => r.textContent));
  t("стрічка XP: монстри з розкладом «за що» (перемога, нове слово, підівчив)",
    feed.length === 2 && /перемога/.test(feed[1]) && /нове слово/.test(feed[1]) && /підівчив/.test(feed[0]), JSON.stringify(feed));
  t("стрічка XP: «втік» видно навіть поруч із бонусом слова", /втік/.test(feed[0]) && /підівчив/.test(feed[0]), feed[0]);
  t("Esc — привал із правильними / неправильними", /1\s*правильних/.test(pause) && /1\s*неправильних/.test(pause), pause.slice(0, 80));
  t("на привалі кличе на арену", /На арену/.test(pause));
  await p.keyboard.press("Enter"); await p.waitForTimeout(900);
  const ar = await p.evaluate(() => ({ stage: Q.stage, n: document.querySelectorAll(".q-mon.lined").length, target: Q.cur.idx }));
  t("арена: у ряд стоять ті, від кого втік", ar.stage === "arena" && ar.n === 1, JSON.stringify(ar));
  t("на арені — саме втечене слово", ar.target === idx2);
  const aMode0 = await p.evaluate(() => mode);
  await p.fill("#q-answer", "абракадабра"); await p.keyboard.press("Enter"); await p.waitForTimeout(2100);
  // сесія 66: помилка на арені → картка з прикладом, чекає Enter (не зникає сама)
  const aCard = await p.evaluate(() => ({ ph: Q.phase, vis: !document.getElementById("q-card").classList.contains("hidden"),
    t: document.getElementById("q-card").textContent, dis: document.getElementById("q-answer").disabled }));
  t("арена: помилка → картка «глянь ще раз» із твоєю відповіддю, чекає Enter", aCard.ph === "arenaStudy" && aCard.vis && aCard.dis &&
    /глянь ще раз/.test(aCard.t) && /абракадабра/.test(aCard.t), JSON.stringify(aCard).slice(0, 200));
  await p.keyboard.press("Enter"); await p.waitForTimeout(300);
  t("арена: Enter на картці — картка сховалась, знову питання", await p.evaluate(() => Q.phase === "arena" && document.getElementById("q-card").classList.contains("hidden") && !document.getElementById("q-answer").disabled));
  const aMode1 = await p.evaluate(() => ({ mode, cnt: Q.arena.cnt[Q.cur.idx] || 0, idx: Q.cur.idx }));
  t("арена: після помилки той самий монстр питає у зворотному напрямку", aMode1.mode !== aMode0 && aMode1.cnt === 0 && aMode1.idx === idx2, aMode0 + " → " + JSON.stringify(aMode1));
  for (let i = 0; i < 3; i++) { await p.fill("#q-answer", await right()); await p.waitForTimeout(1100); }
  await p.waitForTimeout(1200);
  const fin = await p.evaluate(() => ({ stage: Q && Q.stage, card: document.getElementById("q-card").textContent, xp: qXp(), real: loadXp() - Q.xp0,
    words: [...document.querySelectorAll("#q-card .qw-row")].map(r => ({ t: r.textContent, hw: !!r.querySelector(".hw"), miss: r.classList.contains("miss") })) }));
  t("фінал: «Слова походу» — кожне слово раз, ✓ / ✗+🏟️, англійське з ховером", fin.words.length === 2 && fin.words.every(w => w.hw) &&
    fin.words.filter(w => w.miss).length === 1 && fin.words.some(w => /✓/.test(w.t)) && fin.words.some(w => /✗/.test(w.t) && /🏟️1/.test(w.t)), JSON.stringify(fin.words));
  t("фінал: «монстрів» = правильні + неправильні (замість «добито на арені»), XP золотистим", /👾 2монстрів/.test(fin.card) && !/добито на арені/.test(fin.card) &&
    await p.evaluate(() => getComputedStyle(document.querySelector("#q-card .qc-stats .xp")).color === "rgb(255, 209, 102)"), fin.card.slice(0, 200));
  t("фінал: 🌡️ показує дробові пункти походу", /🌡️ \+\d+(\.\d)? за монстрів/.test(fin.card) && !/очок\)/.test(fin.card), fin.card.slice(0, 300));
  t("3 правильні на арені — монстр добитий, фінал", fin.stage === "final" && /Похід завершено/.test(fin.card), fin.stage);
  t("XP походу = реальний приріст (1 перемога + 1 вивчення + 2 арена + бонуси mastery)", fin.xp === fin.real && fin.real >= 3 && fin.real - xp0 * 0 === (await p.evaluate(() => loadXp())) - xp0, fin.xp + " / " + fin.real);
  d = await day();
  t("арена = +1 «Повторень» дня", d.reviewCorrect === 1, JSON.stringify(d));
  t("добитий на арені монстр зник зі збереженої арени", await p.evaluate(() => loadQArena().length === 0));
  const pts = await p.evaluate(() => ({ need: [1,2,3,4,5,6,7].map(questPointNeed).join(","), d: loadDays()[todayKey()].questPts || 0,
    ans: Q.answers, q: Q.pts, exp: questPointsFor(Q.answers), at10: questPointsFor(10), at45: questPointsFor(45), at62: questPointsFor(62), at66: questPointsFor(66) }));
  t("пункти «Плани»: кожні 30 очок (13.12.2026 з 29; було 33, 27, 24, ще раніше 15)", pts.need === "30,60,90,120,150,180,210" && pts.at10 === 0 && pts.at45 === 1 && pts.at62 === 2 && pts.at66 === 2, JSON.stringify(pts));
  // очки (31.10.2026): монстр ✓ (1) + монстр ✗ (1) + завершене повторення (4) + добитий на арені (2) = 8;
  // помилки в повторенні й на арені очок НЕ дають
  t("очки походу: бій 1 + бій 1 + повторення 4 + арена 2 = 8 (ставки 06.12.2026)", pts.ans === 8, JSON.stringify(pts));
  t("пункти = очки / сходинки (і записані в день)", pts.q === pts.exp && pts.d === pts.q, JSON.stringify(pts));
  await p.keyboard.press("Enter"); await p.waitForTimeout(400);
  const tim = await p.evaluate(() => {
    const g = loadGamesLog().find(x => x.tag === "quest"), ql = JSON.parse(localStorage.getItem("oxford_quest_log_v1") || "[]");
    const q = ql[ql.length - 1] || {};
    return { card: document.getElementById("q-card").textContent, gTime: g && g.time, gN: g && g.n,
      mons: (q.monsters || []).length, wrongRec: (q.monsters || []).find(r => !r.ok) || null, arena: (q.arena || []).length,
      arenaRec: (q.arena || [])[0] || null };
  });
  t("фінал: таблиця часу — бої з кількістю, завчення (картка + 3 правильні — одним рядком), арена", /Бої · 2/.test(tim.card) && /Завчення після поразки \(картка \+ 3 правильні\) · 1/.test(tim.card) && !/Картка зі словом/.test(tim.card) && /Арена · 1/.test(tim.card), tim.card.slice(0, 200));
  t("фінал: замість «Втік від» — слова, що перейшли у «Знаю»", !/Втік від/.test(tim.card), tim.card.slice(-160));
  t("недобрані очки збережено для наступного походу", await p.evaluate(() => localStorage.getItem("oxford_quest_carry_v1")) === "8");   // 8 очок, пункт — за 30
  t("журнал ігор: секунди по етапах і лічильники", tim.gTime && "fight" in tim.gTime && "arena" in tim.gTime && tim.gTime.total >= 0 && tim.gN && tim.gN.fights === 2 && tim.gN.drills === 1 && tim.gN.arena === 1, JSON.stringify([tim.gTime, tim.gN]));
  t("журнал походів: кожен монстр із часом відповіді", tim.mons === 2 && tim.wrongRec && tim.wrongRec.t >= 0 && tim.wrongRec.sc >= 0 && tim.wrongRec.dr >= 0 && tim.wrongRec.da >= 3, JSON.stringify(tim.wrongRec));
  t("журнал походів: монстр арени — час і спроби (1 помилка + 3 правильні = 4)", tim.arena === 1 && tim.arenaRec.tries === 4 && tim.arenaRec.t > 0, JSON.stringify(tim.arenaRec));
  const feedA = await p.evaluate(() => [...document.querySelectorAll("#q-feed .qf-row")].map(r => r.textContent));
  t("стрічка XP: уся арена — одним рядком (+2 за добитого)", /Арена/.test(feedA[0]) && /\+2 добито 1/.test(feedA[0]) && feedA.filter(x => /Арена/.test(x)).length === 1, JSON.stringify(feedA));
  t("Enter на фіналі — назад у меню", !(await p.isVisible("#quest-overlay")) && await p.isVisible("#start-screen"));
  const inv = await p.evaluate(() => {
    const days = loadDays(), h = loadMasteryHistory(), hd = Object.keys(h).sort();
    return { live: getTodayXpGain(), rec: computeDayStatsXp(todayKey(), h, hd, days, loadDuoSessions(), loadLhDone(),
      loadGptRequests(), loadSongSessions(), loadMovieSessions(), {}, {}, {}, loadExprXpLog()) };
  });
  t("інваріант: живий XP дня == перерахунок із журналів (міграції його не з'їдять)", inv.live === inv.rec, inv.live + " / " + inv.rec);
  const lb = await p.evaluate(() => { const log = loadGamesLog(); return { scores: loadScores().length, log: log.length, tag: log[0] && log[0].tag,
    score: log[0] && log[0].score, wrong: log[0] && log[0].wrong, latest: (loadLatest() || {}).tag, ranks: gameRanks().size }; });
  t("похід у журналі ігор із тегом «quest» (1 ✓ / 1 ✗)", lb.log === 1 && lb.tag === "quest" && lb.score === 1 && lb.wrong === 1, JSON.stringify(lb));
  t("похід — «остання гра», але не в «Найкращих іграх» і не в рейтингу", lb.latest === "quest" && lb.scores === 0 && lb.ranks === 0, JSON.stringify(lb));
  // сесія 65: чипс «За весь час» прибрано; похід у будь-якому списку — «⚔️ · дата», без «· 14.0k»
  const rowW = await p.evaluate(() => { lbActiveTab = "period"; lbPeriod = "d7"; renderLeaderboard();
    return { rows: [...document.querySelectorAll("#lb-list li")].map(l => l.className + "|" + l.textContent), sum: document.getElementById("lb-period-chips").textContent }; });
  t("у 🕒 «Тиждень» похід — у рейтингу (не «ост»), у підсумку «1 похід»", rowW.rows.length === 3 && /^lb-sep\|/.test(rowW.rows[1]) && /lb-q-total\|Разом:/.test(rowW.rows[2]) && /⚔️ ·/.test(rowW.rows[0]) && !/\dk\b/.test(rowW.rows[0]) && !/lb-latest/.test(rowW.rows[0]) && /1 похід/.test(rowW.sum), JSON.stringify(rowW));

  // 4. Обірваний похід: утечений монстр чекає й відкриває НАСТУПНИЙ похід ареною
  await p.click("#quest-btn"); await p.waitForTimeout(200);
  await fight(); await p.waitForTimeout(200);
  const idx3 = await p.evaluate(() => Q.cur.idx);
  await p.fill("#q-answer", "абракадабра"); await p.keyboard.press("Enter"); await p.waitForTimeout(700);
  await p.reload(); await p.waitForTimeout(1200);          // похід обірвався (закрив вкладку)
  t("після обриву монстр лишився на арені", await p.evaluate(i => loadQArena().includes(wordKey(WORDS[i])), idx3));
  await p.click("#quest-btn"); await p.waitForTimeout(1000);
  t("новий похід стартує із залишком очок минулого", await p.evaluate(() => Q.answers === Q.carry && Q.carry > 0));
  // сесія 64: «🌡️ 0 пунктів» + шкала до наступного пункту (перенесене — окремим кольором) + «N/14 оч.»
  const hud = await p.evaluate(() => { qHud(); const el = document.querySelector("#q-hud-stats .q-pts");
    return { txt: el.textContent, carry: parseFloat(el.querySelector(".q-pts-bar i.c").style.width), now: parseFloat(el.querySelector(".q-pts-bar i.n").style.width), tip: el.title }; });
  t("шапка: пункти + шкала з перенесеними очками + «N/30 оч.»", /🌡️ 0пунктів[1-9]\d*\/30 оч\./.test(hud.txt) && hud.carry > 0 && hud.now === 0 && /перенесено/.test(hud.tip), JSON.stringify(hud));
  const pre = await p.evaluate(() => ({ stage: Q.stage, pre: Q.pre, n: document.querySelectorAll(".q-mon.lined").length, idx: Q.cur && Q.cur.idx, hint: document.getElementById("q-hint").textContent }));
  t("новий похід починається з арени недобитих", pre.stage === "arena" && pre.pre && pre.n === 1 && pre.idx === idx3, JSON.stringify(pre));
  t("підказка: «спершу добий монстрів із минулого походу»", /минулого походу/.test(pre.hint), pre.hint);
  for (let i = 0; i < 3; i++) { await p.fill("#q-answer", await right()); await p.waitForTimeout(1150); }
  await p.waitForTimeout(1300);
  t("арену добито → похід іде дорогою далі", await p.evaluate(() => Q.stage === "road" && !Q.pre && loadQArena().length === 0));
  await p.keyboard.press("Escape"); await p.waitForTimeout(300); await p.keyboard.press("Enter"); await p.waitForTimeout(300);
  await p.keyboard.press("Enter"); await p.waitForTimeout(300);
  // 5. Загальна статистика / прогрес: походи окремо від ігор
  const tot = await p.evaluate(() => { renderLbTotals(); renderProgressPanel(); return {
    row: [...document.querySelectorAll("#lb-totals .lb-stat-row")].map(r => r.textContent).find(x => /Походів/.test(x)) || "",
    games: [...document.querySelectorAll("#lb-totals .lb-stat-row")].map(r => r.textContent).find(x => /^🎮Ігор/.test(x)) || "",
    prog: document.getElementById("prog-list").textContent }; });
  t("у загальній статистиці окремий рядок «⚔️ Походів»", /Походів\s*2/.test(tot.row), tot.row + " | " + tot.games);
  t("у «Прогресі по днях» — значок ⚔️", /⚔️/.test(tot.prog));
  // 6. Міграція: старий похід, записаний як «гра», переїжджає в «походи»
  const mig = await p.evaluate(() => {
    const k = todayKey(), days = loadDays();
    days[k] = { correct: 12, wrong: 6, skipped: 0, games: 3 };
    localStorage.setItem("oxford_days_v1", JSON.stringify(days));
    localStorage.setItem("oxford_games_log_v1", JSON.stringify([{ score: 5, wrong: 4, skipped: 0, ts: Date.now() - 5000, tag: "cefr:A1" },
      { score: 3, wrong: 1, skipped: 0, ts: Date.now() - 3000, tag: "quest" }]));
    localStorage.removeItem("oxford_fix_quest_split_v1");
    return true; });
  await p.reload(); await p.waitForTimeout(1200);
  const m2 = await p.evaluate(() => loadDays()[todayKey()]);
  t("міграція: 3 «гри» = 1 гра + 2 походи (один — ще до журналу)", m2.games === 1 && m2.quests === 2, JSON.stringify(m2));
  t("міграція: пункти за відповіді походів (18 − 9 = 9 очок → 0 при кроці 14)", (m2.questPts || 0) === 0, JSON.stringify(m2));


  // 8б. похід, обірваний перезавантаженням, усе одно потрапляє в журнал (pagehide)
  await p.click("#quest-btn"); await p.waitForTimeout(300);
  for (let i = 0; i < 40; i++) { if (await p.evaluate(() => Q && Q.phase === "fight")) break; await p.waitForTimeout(200); }
  const nq0 = await p.evaluate(() => loadGamesLog().filter(g => g.tag === "quest").length);
  await p.fill("#q-answer", await right()); await p.waitForTimeout(400);
  await p.reload(); await p.waitForTimeout(1200);
  const nq1 = await p.evaluate(() => loadGamesLog().filter(g => g.tag === "quest").length);
  t("похід, обірваний перезавантаженням, записано в журнал (рахунок ⚔️ = рахунку днів)", nq1 === nq0 + 1, nq0 + " → " + nq1);

  // 9. переповнена арена (питання «не вийде за карту?»): 30 монстрів із довгими словами
  await p.setViewportSize({ width: 1100, height: 800 });
  await p.click("#quest-btn"); await p.waitForTimeout(400);
  const crowd = await p.evaluate(async () => {
    clearTimeout(Q.timer); const pool = [];
    for (let i = 0; pool.length < 30; i++) if (getUa(WORDS[i * 37])[0].length > 18) pool.push(i * 37);
    Q.arenaPool = pool; qArenaStart(false);
    const A = Q.arena, last = [...A.left].pop();
    A.last = null; Object.values(A.els).forEach(e => e.classList.remove("target"));
    A.els[last].classList.add("target"); A.els[last].querySelector(".qm-word").textContent = getUa(WORDS[last])[0];
    Q.cur.idx = last; qArenaLayout();
    await new Promise(r => setTimeout(r, 1300));
    const sc = document.getElementById("q-actors").getBoundingClientRect();
    const w = A.els[last].querySelector(".qm-word").getBoundingClientRect(), m = A.els[last].getBoundingClientRect();
    const mons = Object.values(A.els).map(e => e.getBoundingClientRect());
    return { inW: w.left >= sc.left && w.right <= sc.right, inM: mons.every(r => r.right <= sc.right + 1),
      top: +A.els[last].style.zIndex === Math.max(...Object.values(A.els).map(e => +e.style.zIndex)),
      rows: new Set(Object.values(A.els).map(e => e.style.bottom)).size };
  });
  t("арена на 30 монстрів: усі в межах сцени", crowd.inM, JSON.stringify(crowd));
  t("арена: бульбашка з довгим словом крайнього монстра не вилазить за край", crowd.inW, JSON.stringify(crowd));
  t("арена: ціль — поверх натовпу", crowd.top, JSON.stringify(crowd));
  t("арена: 30 монстрів стають у кілька рядів углиб (2–4)", crowd.rows >= 2 && crowd.rows <= 4, JSON.stringify(crowd));
  const few = await p.evaluate(() => { const A = Q.arena; [...A.left].slice(3).forEach(i => { A.left.delete(i); A.els[i].remove(); delete A.els[i]; }); qArenaLayout();
    return new Set(Object.values(A.els).map(e => e.style.bottom)).size; });
  t("арена: 3 монстри — один ряд", few === 1, String(few));
  // баг: вийшов з арени, не добивши → ціль (z-index 200) вилазила поверх фінальної картки
  const fin2 = await p.evaluate(async () => { questFinal(); await new Promise(r => setTimeout(r, 400));
    const c = document.getElementById("q-card"), bad = [];
    const cr = c.getBoundingClientRect();
    for (const m of document.querySelectorAll("#q-actors .q-mon")) { const r = m.getBoundingClientRect();
      const x = Math.max(cr.left + 2, Math.min(cr.right - 2, r.left + r.width / 2)), y = Math.max(cr.top + 2, Math.min(cr.bottom - 2, r.top + r.height / 2));
      const el = document.elementFromPoint(x, y); if (el && !c.contains(el)) bad.push(el.className.baseVal ?? el.className); }
    return { bad, words: [...document.querySelectorAll("#q-actors .qm-word")].map(w => w.textContent).join("") }; });
  t("вийшов з арени, не добивши — фінальна картка поверх монстрів, бульбашок нема", !fin2.bad.length && !fin2.words, JSON.stringify(fin2));

  // 8. 🏟️ Арена посеред походу (сесія 63): ≥5 втечених → кнопка; монстр відступає; Esc — назад на дорогу
  await p.evaluate(() => { localStorage.removeItem("oxford_quest_arena_v1"); });
  await p.reload(); await p.waitForTimeout(1200);
  await p.click("#quest-btn"); await fight(); await p.waitForTimeout(200);
  t("арена посеред: при 0 втечених кнопки нема", !(await p.isVisible("#q-arena-go")));
  await p.evaluate(() => { [1, 2, 3, 4].forEach(i => qArenaAdd(i)); qArenaGoBtn(); });
  t("арена посеред: при 4 втечених кнопки нема", !(await p.isVisible("#q-arena-go")));
  await p.evaluate(() => { qArenaAdd(5); qArenaGoBtn(); });
  const btn = await p.evaluate(() => ({ vis: !document.getElementById("q-arena-go").classList.contains("hidden"), txt: document.getElementById("q-arena-go").textContent, idx: Q.cur.idx, mlog: Q.mlog.length }));
  t("арена посеред: 5 втечених → кнопка «🏟️ На арену · 5»", btn.vis && /На арену · 5/.test(btn.txt), JSON.stringify(btn));
  await p.click("#q-arena-go"); await p.waitForTimeout(1200);
  const mid = await p.evaluate(() => ({ stage: Q.stage, pre: Q.pre, n: document.querySelectorAll(".q-mon.lined").length, mlog: Q.mlog.length, hint: document.getElementById("q-hint").textContent, btn: document.getElementById("q-arena-go").classList.contains("hidden") }));
  t("арена посеред: монстр відступив без зарахування, відкрилась та сама арена з 5", mid.stage === "arena" && mid.pre === "mid" && mid.n === 5 && mid.mlog === btn.mlog && mid.btn, JSON.stringify(mid));
  t("арена посеред: підказка «Esc — назад на дорогу»", /посеред походу/.test(mid.hint) && /назад на дорогу/.test(mid.hint), mid.hint);
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);
  const back = await p.evaluate(() => ({ stage: Q.stage, pre: Q.pre, left: qArenaPending().length }));
  t("арена посеред: Esc → назад на дорогу, недобиті чекають", back.stage === "road" && !back.pre && back.left === 5, JSON.stringify(back));
  await fight(); await p.waitForTimeout(200);
  t("арена посеред: на дорозі кнопка знову є", await p.isVisible("#q-arena-go"));
  // ⇧ Enter — та сама дія, що кнопка (30.10.2026)
  t("арена посеред: на кнопці підказка «Shift+Enter»", /Shift\+Enter/.test(await p.textContent("#q-arena-go")));
  await p.focus("#q-answer"); await p.keyboard.press("Shift+Enter"); await p.waitForTimeout(1200);
  const se = await p.evaluate(() => ({ stage: Q.stage, pre: Q.pre }));
  t("арена посеред: Shift+Enter → арена", se.stage === "arena" && se.pre === "mid", JSON.stringify(se));
  await p.keyboard.press("Escape"); await p.waitForTimeout(400); await fight(); await p.waitForTimeout(200);

  // 🌄 краєвид = рівні CEFR × пора дня (сесія 64 / 01.11.2026): шари з різних тем, небо — з data-tod
  const sc = await p.evaluate(() => {
    const ids = ["q-scene", "q-far", "q-mid", "q-near", "q-ground"];
    const get = () => ids.map(id => { const st = document.getElementById(id).style; return id === "q-scene" ? st.background : st.backgroundImage; });
    const H = document.documentElement, was = H.dataset.tod;
    H.dataset.tod = "day";
    const one = qApplyScene(["A1"]), a1 = get(), mix = qApplyScene(["A1", "A2", "B1"]), m = get(), c2 = (qApplyScene(["C2"]), get());
    const sky = t => { H.dataset.tod = t; qApplyScene(["A1"]); return [get(), document.getElementById("q-scene").dataset.tod, document.querySelectorAll("#q-fx i.ff").length]; };
    const day = sky("day"), night = sky("night"), eve = sky("evening"), morn = sky("morning");
    const bogus = (H.dataset.tod = "xyz", qApplyScene(["A1"]), document.getElementById("q-scene").dataset.tod);
    H.dataset.tod = was; qApplyScene(["A1"]);
    return { one, mix, a1, m, c2, day, night, eve, morn, bogus };
  });
  t("A1+A2+B1: обрій B1, гори A2, луг і дорога A1", sc.mix.sky === "B1" && sc.mix.far === "A2" && sc.mix.near === "A1" && sc.mix.ground === "A1", JSON.stringify(sc.mix));
  t("A1+A2+B1: пагорби = як у A1, небо інше", sc.m[3] === sc.a1[3] && sc.m[0] !== sc.a1[0]);
  t("C2 — усі шари інші, ніж у A1", sc.c2.every((x, i) => x !== sc.a1[i]));
  t("пора дня: 4 різні неба, усі шари перефарбовані вночі", new Set([sc.day, sc.night, sc.eve, sc.morn].map(x => x[0][0])).size === 4 && sc.night[0].every((x, i) => x !== sc.day[0][i]));
  t("пора дня: data-tod на сцені, світлячки ввечері/вночі, пилок вдень", sc.night[1] === "night" && sc.night[2] > 0 && sc.eve[2] > 0 && sc.day[2] === 0 && sc.morn[2] === 0);
  t("пора дня: невідоме значення → день", sc.bogus === "day");

  // бульбашка довгого слова на дорозі не перекриває героя (сесія 64) — на кількох ширинах, з обох боків
  for (const [vw, vh] of [[1920, 950], [1280, 720], [900, 700], [560, 800]]) {
    await p.setViewportSize({ width: vw, height: vh }); await p.waitForTimeout(150);
    for (const side of ["left", "right"]) {
      const r = await p.evaluate(async side => {
        if (Q.mon) Q.mon.remove();
        Q.mon = qSpawnMonster(Q.cur.idx, side);
        Q.mon.querySelector(".qm-word").textContent = "віднімання колін (вправа на прес)";
        qRoadFitWord();
        await new Promise(r => setTimeout(r, 1400));
        const w = Q.mon.querySelector(".qm-word").getBoundingClientRect(), h = document.querySelector("#q-hero svg").getBoundingClientRect(),
              sc = document.getElementById("q-actors").getBoundingClientRect();
        const hit = w.left < h.right && w.right > h.left && w.top < h.bottom && w.bottom > h.top;
        return { hit, inside: w.left >= sc.left - 1 && w.right <= sc.right + 1, w: [w.left, w.right, w.top, w.bottom].map(Math.round), h: [h.left, h.right, h.top].map(Math.round) };
      }, side);
      t("слово не лізе на героя " + vw + "px, монстр " + side, !r.hit && r.inside, JSON.stringify(r));
    }
  }

  // привал: Esc → результат (сесія 64, скарга «не можу вийти, Esc не спрацьовує»), утечені чекають на арені
  await p.evaluate(() => questClose(false)); await p.waitForTimeout(200);
  await p.click("#quest-btn"); await p.waitForTimeout(300);
  const pz = await p.evaluate(() => { const before = qArenaPending().length; Q.stage = "road"; questStop();
    return { stage: Q.stage, before, btns: document.querySelectorAll("#q-card .qc-go").length }; });
  await p.keyboard.press("Escape"); await p.waitForTimeout(400);
  const pz2 = await p.evaluate(() => ({ stage: Q && Q.stage, left: qArenaPending().length }));
  t("привал: Esc → результат, утечені не губляться", pz.stage === "pause" && pz2.stage === "final" && pz2.left === pz.before, JSON.stringify([pz, pz2]));

  // фінал: нижня смуга вводу схована, картка з кнопками вміщається в сцену (сесія 64)
  await p.setViewportSize({ width: 1366, height: 650 }); await p.waitForTimeout(150);
  const finFit = await p.evaluate(() => {
    Q.stage = "road"; Q.phase = "walk"; Q.counted = true;
    for (let i = 0; i < 30; i++) Q.mlog.push({ w: wordKey(WORDS[200 + i * 31]), ok: i % 2 === 0 });
    questFinal();
    const c = document.getElementById("q-card").getBoundingClientRect(), sc = document.getElementById("q-scene").getBoundingClientRect(),
          bt = document.querySelector(".qc-btns").getBoundingClientRect();
    return { bar: getComputedStyle(document.querySelector(".q-bottom")).display, fits: c.bottom <= sc.bottom + 1 && bt.bottom <= c.bottom };
  });
  t("фінал: нижня смуга схована, картка й кнопки в межах екрана", finFit.bar === "none" && finFit.fits, JSON.stringify(finFit));
  await p.evaluate(() => questClose(true)); await p.waitForTimeout(300);
  t("новий похід: нижня смуга вводу повернулась", await p.evaluate(() => getComputedStyle(document.querySelector(".q-bottom")).display !== "none"));

  // 📜 результат минулого походу: клік по рядку у вкладці ⚔️ (сесія 64)
  await p.evaluate(() => { if (Q) questClose(false); });
  await p.waitForTimeout(200);
  await p.evaluate(() => { const ts = Date.now() - 5000;
    const log = loadGamesLog(); log.push({ score: 2, wrong: 1, skipped: 0, mode: "ua-en", ts, wordCount: WORDS.length, tag: "quest", cefr: "A1",
      time: { road: 10, fight: 20, study: 5, drill: 8, arena: 6, pause: 0, total: 49 }, n: { fights: 3, drills: 1, arena: 1 } });
    localStorage.setItem("oxford_games_log_v1", JSON.stringify(log));
    const ql = JSON.parse(localStorage.getItem("oxford_quest_log_v1") || "[]");
    ql.push({ ts, time: { road: 10, fight: 20, study: 5, drill: 8, arena: 6, pause: 0, total: 49 }, n: { fights: 3, drills: 1, arena: 1 }, won: 2, fled: 1, pts: 0, answers: 4, xp: 7,
      monsters: [{ w: wordKey(WORDS[10]), ok: true }, { w: wordKey(WORDS[11]), ok: true }, { w: wordKey(WORDS[12]), ok: false }], arena: [{ w: wordKey(WORDS[12]), tries: 4 }] });
    localStorage.setItem("oxford_quest_log_v1", JSON.stringify(ql));
    window.__qts = ts; (lbActiveTab = "period", lbPeriod = "quests", renderLeaderboard()); });
  await p.click('#lb-list li[data-ts="' + await p.evaluate(() => window.__qts) + '"]'); await p.waitForTimeout(200);
  const rc = await p.evaluate(() => ({ open: !document.getElementById("qrec-modal").classList.contains("hidden"),
    txt: document.getElementById("qrec-card").textContent, words: document.querySelectorAll("#qrec-card .qw-row").length,
    time: !!document.querySelector("#qrec-card .qc-time") }));
  t("⚔️ клік по рядку — повний результат походу (плитки, час, слова)", rc.open && rc.words === 3 && rc.time && /\+7XP/.test(rc.txt) && /0:49/.test(rc.txt), JSON.stringify(rc).slice(0, 300));
  await p.keyboard.press("Escape"); await p.waitForTimeout(200);
  t("⚔️ Esc закриває результат і не стартує похід", await p.evaluate(() => document.getElementById("qrec-modal").classList.contains("hidden") && !Q));

  // 💬 ФРАЗА замість монстра (сесія 64): Enter — переклад (+EXPR_CARD_XP), Enter — «Знаю» (+EXPR_KNOW_XP), Пробіл — «ще вчу»
  await p.evaluate(() => { if (Q) questClose(false); }); await p.waitForTimeout(200);
  await p.click("#quest-btn"); await p.waitForTimeout(300);
  const ph0 = await p.evaluate(() => { clearTimeout(Q.timer); Q.stage = "road"; Q.phase = "walk"; Q.dir = "en-ua"; Q.auto = false;
    QUEST_CHANCE.phrase = 1; qFight(); QUEST_CHANCE.phrase = 0;
    return { phase: Q.phase, en: Q.phrase && Q.phrase.c.en, dir: Q.phrase && Q.phrase.dir, xp: loadXp(), r: (loadExprXpLog()[todayKey()] || {}).r || 0, q: (loadExprXpLog()[todayKey()] || {}).q || 0, ans: Q.answers,
             card: document.getElementById("q-card").textContent, mon: !!(Q.mon && document.body.contains(Q.mon) && Q.phase === "fight") }; });
  t("💬 фраза замість монстра: картка виразу US→UA, монстра нема", ph0.phase === "phrase" && ph0.dir === "en2ua" && ph0.card.includes(ph0.en) && !ph0.mon, JSON.stringify(ph0).slice(0, 200));
  await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  const ph1 = await p.evaluate(() => ({ open: Q.phrase && Q.phrase.open, xp: loadXp(), r: (loadExprXpLog()[todayKey()] || {}).r || 0, q: (loadExprXpLog()[todayKey()] || {}).q || 0, ans: Q.answers, hud: document.getElementById("q-hud-stats").textContent }));
  t("💬 Enter — переклад: +1 XP, картка в журналі виразів як «q» (НЕ в 15-карткові пункти «r»), +3 очки походу (06.12.2026)", ph1.open && ph1.xp - ph0.xp === 1 && ph1.r === ph0.r && ph1.q === ph0.q + 1 && ph1.ans - ph0.ans === 3, JSON.stringify(ph1));
  t("💬 лічильник фраз у шапці — одразу, без чекання наступного монстра (сесія 65)", /💬 1/.test(ph1.hud), ph1.hud);
  await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  const ph2 = await p.evaluate(en => ({ st: getExprStatus(en, "en2ua"), stUa: getExprStatus(en, "ua2en"), xp: loadXp(), phase: Q.phase, feed: document.getElementById("q-feed").textContent }), ph0.en);
  t("💬 Enter — «Знаю»: статус US→UA «вивчено» (+3 XP), UA→US не чіпає, похід іде далі", ph2.st === "learned" && ph2.stUa === "queue" && ph2.xp - ph1.xp === 3 && ph2.phase === "walk" && /фраза/.test(ph2.feed), JSON.stringify(ph2));
  const ph3 = await p.evaluate(() => { clearTimeout(Q.timer); QUEST_CHANCE.phrase = 1; qFight(); QUEST_CHANCE.phrase = 0; return Q.phrase.c.en; });
  await p.keyboard.press(" "); await p.waitForTimeout(100); await p.keyboard.press(" "); await p.waitForTimeout(150);
  t("💬 Пробіл, Пробіл — показати й «ще вчу»", await p.evaluate(en => getExprStatus(en, "en2ua") === "learning" && Q.phase === "walk", ph3));

  // ⏳ 01.12.2026: Duolingo — лише після 10 монстрів, LingoHut — після 15 (QUEST_SIDE_MIN); тут перевіряємо самі пороги
  const sideMin = await p.evaluate(() => {
    const keep = Object.assign({}, QUEST_SIDE_MIN), log = Q.mlog, cd = QUEST_CHANCE.duo, cl = QUEST_CHANCE.lh;
    QUEST_SIDE_MIN.duo = 10; QUEST_SIDE_MIN.lh = 15;
    const at = (n, d, l) => { Q.mlog = Array(n).fill({}); QUEST_CHANCE.duo = d; QUEST_CHANCE.lh = l; return qSideRoll(); };
    const r = [at(9, 1, 0), at(10, 1, 0), at(14, 0, 1), at(15, 0, 1) || "lh-done"];
    Q.mlog = log; QUEST_CHANCE.duo = cd; QUEST_CHANCE.lh = cl; Object.assign(QUEST_SIDE_MIN, keep);
    return r;
  });
  t("🗺️ Duolingo не раніше 10 монстрів, LingoHut — 15", sideMin[0] === null && sideMin[1] === "duo" && sideMin[2] === null && sideMin[3] !== null, sideMin.join(","));

  // 🗺️ ПОБІЧНИЙ КВЕСТ: пропозиція посеред паузи, Enter — битися далі; «Іти» → «Виконав» = заняття + бонус
  await p.evaluate(() => { clearTimeout(Q.timer); QUEST_CHANCE.duo = 1; Q.phase = "walk"; qWalk(); QUEST_CHANCE.duo = 0; });   // сесія 65: шанси duo/lh окремо
  await p.waitForFunction(() => Q && Q.phase === "offer", null, { timeout: 4000 });
  const of0 = await p.evaluate(() => ({ kind: Q.sideQ.kind, card: document.getElementById("q-card").textContent }));
  t("🗺️ пропозиція квесту між монстрами (Duolingo / LingoHut, +10 XP бонус)", /Побічний квест/.test(of0.card) && /\+10 XP/.test(of0.card) && ["duo", "lh"].includes(of0.kind), JSON.stringify(of0).slice(0, 200));
  await p.keyboard.press("Enter"); await p.waitForTimeout(250);
  t("🗺️ Enter — битися далі: квест зник, з'явився монстр", await p.evaluate(() => !Q.sideQ && Q.phase === "fight" && document.getElementById("q-card").classList.contains("hidden")));
  const sd = await p.evaluate(() => {
    clearTimeout(Q.timer); if (Q.mon) Q.mon.remove(); Q.phase = "walk";
    const x0 = loadXp(), d0 = loadDuoSessions()[todayKey()] || 0;
    Q.sideQ = { kind: "duo" }; Q.phase = "offer"; window.open = () => null; qSideGo();
    const away = Q.phase; qSideDone();
    const r1 = { away, dxp: loadXp() - x0, duo: (loadDuoSessions()[todayKey()] || 0) - d0, side: loadQuestSide()[todayKey()], phase: Q.phase };
    const n = qLhNext(), x1 = loadXp();
    Q.sideQ = { kind: "lh", lesson: n }; Q.phase = "offer"; qSideGo(); qSideDone();
    const r2 = { n, done: loadLhDone()[n] === todayKey(), dxp: loadXp() - x1, side: loadQuestSide()[todayKey()] };
    // уже пройдений урок не зараховується вдруге
    const x2 = loadXp(); Q.sideQ = { kind: "lh", lesson: n }; Q.phase = "offer"; qSideGo(); qSideDone();
    const r3 = { stays: Q.phase === "side", dxp: loadXp() - x2 };
    return { r1, r2, r3 };
  });
  t("🗺️ Duolingo-квест: +1 заняття (пункт), +20 +10 XP, бонус у журналі дня", sd.r1.away === "side" && sd.r1.dxp === 30 && sd.r1.duo === 1 && sd.r1.side === 1 && sd.r1.phase === "walk", JSON.stringify(sd.r1));
  t("🗺️ LingoHut-квест: галочка на уроці №N сьогодні, XP уроку +10", sd.r2.done && sd.r2.dxp === 25 + 10 && sd.r2.side === 2, JSON.stringify(sd.r2));
  t("🗺️ LingoHut: уже позначений урок не зараховується вдруге", sd.r3.stays && sd.r3.dxp === 0, JSON.stringify(sd.r3));
  const fx = await p.evaluate(() => { const d = todayKey();
    const base = computeDayStatsXp(d, loadMasteryHistory(), Object.keys(loadMasteryHistory()).sort(), loadDays(), loadDuoSessions(), loadLhDone(), loadGptRequests(), loadSongSessions(), loadMovieSessions(), {}, {}, null, loadExprXpLog());
    const side = loadQuestSide(); side[d] = 0; localStorage.setItem(QUEST_SIDE_KEY, JSON.stringify(side));
    const without = computeDayStatsXp(d, loadMasteryHistory(), Object.keys(loadMasteryHistory()).sort(), loadDays(), loadDuoSessions(), loadLhDone(), loadGptRequests(), loadSongSessions(), loadMovieSessions(), {}, {}, null, loadExprXpLog());
    side[d] = 2; localStorage.setItem(QUEST_SIDE_KEY, JSON.stringify(side)); return base - without; });
  t("🗺️ бонус квестів входить у перерахунок XP (formula): 2 × 10", fx === 20, String(fx));
  await p.evaluate(() => questClose(false));

  console.log(bad.length ? "❌ ПРОВАЛЕНО:\n  " + bad.join("\n  ") : "✅ " + ok.length + " перевірок пройдено");
  console.log(errs.length ? "❌ помилки консолі:\n  " + errs.join("\n  ") : "✅ 0 помилок консолі");
  await b.close();
  process.exit(bad.length || errs.length ? 1 : 0);
})();
