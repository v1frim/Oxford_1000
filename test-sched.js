// Тест ПЛАНУВАЛЬНИКА ПОКАЗІВ (сесія 60): інтервали в показах, підлога в днях, ревізія
// «Знаю» з подвоєнням, черга гри з квотою, засів, заморожений борг.
// Запуск: npm i playwright-core && node test-sched.js   (або PW_CORE=... node test-sched.js)
const fs = require("fs"), path = require("path");
const PAGE = "file://" + path.join(__dirname, "index.html");
function chromium(){ for (const t of [process.env.PW_CORE,"playwright-core"].filter(Boolean)) { try { return require(t).chromium; } catch(e){} }
  console.log("⚠️  npm i playwright-core"); process.exit(2); }
function exe(){ const d=fs.readdirSync("/opt/pw-browsers").find(x=>/^chromium-\d/.test(x));
  if(!d){console.log("⚠️  немає Chromium");process.exit(2);} return "/opt/pw-browsers/"+d+"/chrome-linux/chrome"; }

(async () => {
  const b = await chromium().launch({ executablePath: process.env.PW_CHROME || exe(), args:["--no-sandbox"] });
  const p = await b.newPage(); const errs=[];
  p.on("pageerror", e=>errs.push(e.message));
  await p.goto(PAGE); await p.evaluate(()=>localStorage.clear()); await p.reload(); await p.waitForTimeout(1000);
  const ok=[],bad=[]; const t=(n,c,x="")=>(c?ok:bad).push(n+(x?" — "+x:""));
  const within = (v, lo, hi) => typeof v === "number" && v >= lo && v <= hi;

  // 1. хелпери й лічильник показів
  const h = await p.evaluate(() => {
    const before = loadSeen(); const after = bumpSeen();
    return { before, after, stored: localStorage.getItem("oxford_seen_v1"),
      fns: [typeof buildSchedQueue, typeof schedStats, typeof seedSchedForKnown, typeof schedTouch].every(x => x === "function"),
      iv: SCHED_IV, floor: SCHED_DAY_FLOOR, quota: [SCHED_OLD_PER_GAME, SCHED_FRESH_PER_GAME], span: SCHED_QUOTA_SPAN, backup: BACKUP_KEYS.includes("oxford_seen_v1"),
      rnd: Array.from({length: 300}, () => schedRand([100, 200])) };
  });
  t("лічильник показів стартує з 0 і росте", h.before === 0 && h.after === 1 && h.stored === "1", JSON.stringify([h.before, h.after, h.stored]));
  t("функції планувальника на місці", h.fns);
  t("вікно вставки квоти = 6 (гра на 9 слів мусить дійти до квотового)", h.span === 6, String(h.span));
  t("інтервали: 100-200 / 200-400 / 300-500 / 1500-2500", JSON.stringify(h.iv) === JSON.stringify({wrong:[100,200],s1:[200,400],s2:[300,500],rev:[1500,2500]}), JSON.stringify(h.iv));
  t("підлога 2 дні, квота 1 старе + 3 нових на гру (06.11.2026)", h.floor === 2 && JSON.stringify(h.quota) === "[1,3]", JSON.stringify(h.quota));
  t("oxford_seen_v1 у BACKUP_KEYS", h.backup);
  t("schedRand тримається меж [100,200] включно", h.rnd.every(v => v >= 100 && v <= 200) && h.rnd.some(v => v === 100 || v === 200) === (h.rnd.length > 0 && (Math.min(...h.rnd) === 100 || Math.max(...h.rnd) === 200)), String(Math.min(...h.rnd)) + ".." + String(Math.max(...h.rnd)));

  // 2-5. життєвий цикл одного слова у ЗВИЧАЙНІЙ грі: streak і план наступного показу
  const life = await p.evaluate(() => {
    const I = 100, key = wordKey(WORDS[I]);
    localStorage.setItem("oxford_word_mastery_v1", "{}");
    setMode("en-ua");
    const step = (status) => {
      startGame(null, { sched: true });
      currentWordIndex = I; currentWord = WORDS[I]; currentShown = getEn(WORDS[I])[0];
      const seenBefore = loadSeen();
      recordAnswer(status === "correct" ? getUa(WORDS[I])[0] : "хиба", status);
      const rec = loadMastery()[key];
      endGame(true);
      return { seenBefore, seenAfter: loadSeen(), rec, rel: rec.n - (seenBefore + 1), today: todayKey() };
    };
    return { c1: step("correct"), w: step("wrong"), c2: step("correct"), c3: step("correct"), c4: step("correct"),
             r1: step("correct"), r2: step("correct"), rw: step("wrong") };
  });
  const L = life;
  t("правильна відповідь бампає лічильник на 1", L.c1.seenAfter === L.c1.seenBefore + 1);
  t("1-ша правильна: s=1, n у [200,400] від цього показу, d=сьогодні, r=0",
    L.c1.rec.s === 1 && within(L.c1.rel, 200, 400) && L.c1.rec.d === L.c1.today && L.c1.rec.r === 0, JSON.stringify(L.c1.rec));
  t("помилка: s=0, n у [100,200]", L.w.rec.s === 0 && within(L.w.rel, 100, 200), JSON.stringify(L.w.rec));
  t("після помилки перша правильна знову s=1 у [200,400]", L.c2.rec.s === 1 && within(L.c2.rel, 200, 400), JSON.stringify(L.c2.rec));
  t("2-га правильна: s=2, n у [300,500] — інтервал від ЦЬОГО показу, не накопичується",
    L.c3.rec.s === 2 && within(L.c3.rel, 300, 500), JSON.stringify(L.c3.rec));
  t("3-тя правильна: s=3 («Знаю»), ревізія у [1500,2500], r=0",
    L.c4.rec.s === 3 && within(L.c4.rel, 1500, 2500) && L.c4.rec.r === 0, JSON.stringify(L.c4.rec));
  t("успішна ревізія: s лишається 3, r=1, інтервал подвоївся [3000,5000]",
    L.r1.rec.s === 3 && L.r1.rec.r === 1 && within(L.r1.rel, 3000, 5000), JSON.stringify(L.r1.rec));
  t("друга ревізія: r=2, [6000,10000]",
    L.r2.rec.s === 3 && L.r2.rec.r === 2 && within(L.r2.rel, 6000, 10000), JSON.stringify(L.r2.rec));
  t("провалена ревізія: м'який відкат s=1, r=0, назад у [100,200]",
    L.rw.rec.s === 1 && L.rw.rec.r === 0 && within(L.rw.rel, 100, 200), JSON.stringify(L.rw.rec));
  t("лічильники c/w не постраждали від розширення запису", L.rw.rec.c === 6 && L.rw.rec.w === 2, JSON.stringify([L.rw.rec.c, L.rw.rec.w]));

  // 6. повторення після раунду: ні лічильника, ні плану
  const rev = await p.evaluate(() => {
    const I = 101, key = wordKey(WORDS[I]);
    const seenBefore = loadSeen();
    startGame([I, 102]);                                    // activePool → повторення
    currentWordIndex = I; currentWord = WORDS[I]; currentShown = getEn(WORDS[I])[0];
    recordAnswer(getUa(WORDS[I])[0], "correct");
    recordAnswer("хиба", "wrong");
    const rec = loadMastery()[key];
    endGame(true);
    return { seenBefore, seenAfter: loadSeen(), rec };
  });
  t("повторення НЕ бампає лічильник показів", rev.seenAfter === rev.seenBefore, JSON.stringify([rev.seenBefore, rev.seenAfter]));
  t("повторення НЕ створює запис/план", rev.rec === undefined, JSON.stringify(rev.rec));

  // 7. черга гри: прострочені беруться, майбутні — ні, підлога в днях, квота нових у перших 10
  const q = await p.evaluate(() => {
    const dk = off => { const d = new Date(); d.setDate(d.getDate() + off);
      return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0"); };
    const m = {}, seen = loadSeen(), k = i => wordKey(WORDS[i]);
    for (const i of [10,11,12,13,14]) m[k(i)] = { s: 1, c: 1, w: 0, n: seen - 5, d: "2000-01-01", r: 0 };   // прострочені
    m[k(15)] = { s: 1, c: 1, w: 0, n: seen + 100, d: "2000-01-01", r: 0 };   // ще не час
    m[k(16)] = { s: 1, c: 1, w: 0, n: seen - 5, d: dk(0), r: 0 };            // показане сьогодні
    m[k(17)] = { s: 1, c: 1, w: 0, n: seen - 5, d: dk(-1), r: 0 };           // показане вчора
    m[k(18)] = { s: 1, c: 1, w: 0, n: seen - 5, d: dk(-2), r: 0 };           // позавчора — можна
    m[k(19)] = { s: 0, c: 0, w: 1 };                                          // старе «Вивчаю» без розкладу
    localStorage.setItem("oxford_word_mastery_v1", JSON.stringify(m));
    const pool = []; for (let i = 10; i <= 40; i++) pool.push(i);            // 20..40 — свіжі
    const out = buildSchedQueue(pool);
    const head = out.slice(0, SCHED_QUOTA_SPAN);
    return { out, has: i => out.includes(i), head,
      freshInHead: head.filter(i => i >= 20).length, oldInHead: head.includes(19),
      uniq: new Set(out.map(i => wordKey(WORDS[i]))).size === out.length,
      stats: schedStats(pool) };
  });
  t("прострочені (n ≤ seen) — у черзі", [10,11,12,13,14].every(i => q.out.includes(i)), JSON.stringify(q.out.slice(0,12)));
  t("слово, чий термін не настав — НЕ в черзі", !q.out.includes(15));
  t("показане сьогодні — НЕ в черзі", !q.out.includes(16));
  t("показане вчора — НЕ в черзі", !q.out.includes(17));
  t("показане позавчора — у черзі", q.out.includes(18));
  t("квота: старе «Вивчаю» без розкладу — у перших 6", q.oldInHead, JSON.stringify(q.head));
  t("квота: ТРИ справді нових слова — у перших 6", q.freshInHead >= 3, JSON.stringify(q.head));
  t("черга ≤ 40 і без дублів ключів", q.out.length <= 40 && q.uniq, String(q.out.length));
  t("schedStats: на сьогодні 6 (5 прострочених + позавчорашнє), ревізій 0, у роботі 10 (усі записи зі streak<3)",
    q.stats.due === 6 && q.stats.rev === 0 && q.stats.active === 10, JSON.stringify(q.stats));

  // 7b. ⚠️ коли планів ще нема, черга добивається СТАРИМ «Вивчаю», а нових рівно квота
  const quotaOnly = await p.evaluate(() => {
    const m = {}, pool = [];
    for (let i = 800; i < 860; i++) { pool.push(i); m[wordKey(WORDS[i])] = { s: 1, c: 1, w: 0 }; }   // 60 старих без розкладу
    for (let i = 860; i < 920; i++) pool.push(i);                                                    // 60 справді нових
    localStorage.setItem("oxford_word_mastery_v1", JSON.stringify(m));
    const runs = [];
    for (let g = 0; g < 8; g++) { const out = buildSchedQueue(pool); runs.push(out.filter(i => i >= 860).length); }
    return { runs, max: Math.max(...runs) };
  });
  t("поки планів нема, нових у черзі рівно квота — 3", quotaOnly.max === 3 && quotaOnly.runs.every(n => n === 3), JSON.stringify(quotaOnly.runs));

  // 7c. ⚠️ СТРЕС: усі квотові слова ЩОРАЗУ в перших SCHED_QUOTA_SPAN позиціях (сесія 61).
  // Одиночна перевірка вище ловила зсув квоти лише через раз: наступна вставка штовхала
  // попередню праворуч. 300 черг, у кожній 1 старе + 2 нових мусять стояти в голові.
  const stress = await p.evaluate(() => {
    const m = {}, pool = [];
    for (let i = 1000; i < 1060; i++) { pool.push(i); m[wordKey(WORDS[i])] = { s: 1, c: 1, w: 0 }; }   // старе без розкладу
    for (let i = 1060; i < 1120; i++) pool.push(i);                                                  // нові
    // трохи прострочених, щоб черга не складалась із самої квоти
    const seen = loadSeen();
    for (let i = 1120; i < 1160; i++) { pool.push(i); m[wordKey(WORDS[i])] = { s: 1, c: 1, w: 0, n: seen - 5, d: "2000-01-01", r: 0 }; }
    localStorage.setItem("oxford_word_mastery_v1", JSON.stringify(m));
    let bad = 0, worstPos = 0, freshWrong = 0;
    for (let t = 0; t < 300; t++) {
      const out = buildSchedQueue(pool);
      const oldPos = out.findIndex(i => i >= 1000 && i < 1060);
      const freshPos = out.map((i, k) => (i >= 1060 && i < 1120) ? k : -1).filter(k => k >= 0);
      const all = [oldPos, ...freshPos];
      worstPos = Math.max(worstPos, ...all);
      if (all.some(k => k < 0 || k >= SCHED_QUOTA_SPAN)) bad++;
      if (freshPos.length !== SCHED_FRESH_PER_GAME) freshWrong++;
    }
    return { bad, worstPos, freshWrong };
  });
  t("300 черг: 1 старе + 3 нових ЩОРАЗУ в перших 6 позиціях", stress.bad === 0, JSON.stringify(stress));
  t("300 черг: нових рівно 3, не більше й не менше", stress.freshWrong === 0, JSON.stringify(stress));

  // 8. найзатриманіші першими: 60 прострочених, черга 30 → беруться 30 найдавніших
  const late = await p.evaluate(() => {
    const m = {}, seen = loadSeen(), pool = [];
    for (let k = 1; k <= 60; k++) { const i = 200 + k; pool.push(i);
      m[wordKey(WORDS[i])] = { s: 1, c: 1, w: 0, n: seen - k, d: "2000-01-01", r: 0 }; }
    localStorage.setItem("oxford_word_mastery_v1", JSON.stringify(m));
    const out = buildSchedQueue(pool);
    return { len: out.length, allLate: out.every(i => i - 200 >= 31), sorted: JSON.stringify(out) === JSON.stringify([...out].sort((a,b)=>a-b)) };
  });
  t("з 60 прострочених беруться 30 найзатриманіших", late.len === 30 && late.allLate, JSON.stringify(late));
  t("порядок у черзі перемішаний (не за затримкою)", !late.sorted);

  // 8b. ЛІМІТ «Знаю» ≤30% (06.11.2026): 20 прострочених «Знаю» + 40 прострочених «Вивчаю» → «Знаю» рівно 9;
  //     без «Вивчаю» і старого — «Знаю» добирає чергу до кінця раніше за нові (крім 3 квотових)
  const cap = await p.evaluate(() => {
    const seen = loadSeen(), mk = (lo, hi, s) => { const m = {}, pool = [];
      for (let i = lo; i < hi; i++) { pool.push(i); m[wordKey(WORDS[i])] = { s, c: 3, w: 0, n: seen - 10 - i, d: "2000-01-01", r: 0 }; } return { m, pool }; };
    const K = mk(300, 320, 3), L = mk(400, 440, 1);
    localStorage.setItem("oxford_word_mastery_v1", JSON.stringify(Object.assign({}, K.m, L.m)));
    // ⚠️ 02.12.2026: «Знаю» — лише в ПОХОДІ (spread) як перевірка режимом; ліміт — kcShare(): 0.10 + 0.40·K/(K+L) =
    // 0.10 + 0.40·20/60 ≈ 0.2333 → 30·0.2333 = 7. У «Грі 60 с» (без spread) «Знаю» нема взагалі.
    const kPend = K.pool.every(i => kcPending(i).length > 0);
    const expK = Math.round(30 * balanceModel(K.pool.concat(L.pool)).a);   // 02.12: ліміт — від обсягу роботи (balanceModel)
    const q1 = buildSchedQueue(K.pool.concat(L.pool), true);
    const known1 = q1.filter(i => i >= 300 && i < 320);
    const g1 = buildSchedQueue(K.pool.concat(L.pool)).filter(i => i >= 300 && i < 320).length;
    localStorage.setItem("oxford_word_mastery_v1", JSON.stringify(K.m));
    const q2 = buildSchedQueue(K.pool.concat([500, 501, 502, 503, 504, 505]), true);   // 500+ — нові
    return { kPend, share: +kcShare().toFixed(3), len1: q1.length, k1: known1.length, g1, expK, latest: known1.every(i => i >= 320 - expK), len2: q2.length,
             k2: q2.filter(i => i >= 300 && i < 320).length, fresh2: q2.filter(i => i >= 500).length };
  });
  t("похід: ліміт перевірок «Знаю» = 30 · balanceModel.a, найзатриманіші", cap.kPend && cap.k1 === cap.expK && cap.expK >= 3 && cap.latest, JSON.stringify(cap));
  t("«Гра 60 с»: «Знаю» в черзі нема", cap.g1 === 0, JSON.stringify(cap));
  t("ліміт знімається, коли вчити нічого: беруться всі 20 «Знаю»", cap.k2 === 20, JSON.stringify(cap));

  // 9. без opts.sched — стара поведінка: шафл усього пулу
  const plain = await p.evaluate(() => {
    const pool = []; for (let i = 300; i < 400; i++) pool.push(i);
    startGame(pool, { timed: true });
    const r = { len: shuffledIndices.length, sched: schedThisGame };
    endGame(true);
    return r;
  });
  t("категорійна гра без sched = повний шафл пулу", plain.len === 100 && plain.sched === false, JSON.stringify(plain));

  // 10. пари з однаковим en (спільний запис) — один показ на ключ
  const pair = await p.evaluate(() => {
    const byKey = new Map(); WORDS.forEach((w, i) => { const k = wordKey(w); if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(i); });
    const dup = [...byKey.entries()].find(([k, v]) => v.length > 1);
    if (!dup) return { skip: true };
    const [k, idxs] = dup, seen = loadSeen();
    localStorage.setItem("oxford_word_mastery_v1", JSON.stringify({ [k]: { s: 1, c: 1, w: 0, n: seen - 1, d: "2000-01-01", r: 0 } }));
    const out = buildSchedQueue(idxs);
    return { k, idxs, out, count: out.filter(i => idxs.includes(i)).length };
  });
  t("пара з однаковим en → один показ на ключ", pair.skip || pair.count === 1, JSON.stringify(pair));

  // 11. одноразовий засів ревізій для «Знаю»-слів без розкладу (і старий числовий формат)
  await p.evaluate(() => {
    localStorage.removeItem("oxford_sched_seed_v1");
    localStorage.setItem("oxford_seen_v1", "0");
    localStorage.setItem("oxford_word_mastery_v1", JSON.stringify({
      [wordKey(WORDS[500])]: { s: 3, c: 3, w: 0 },   // «Знаю» без n → засіяти
      [wordKey(WORDS[501])]: 3,                       // старий числовий формат «Знаю» → теж
      [wordKey(WORDS[502])]: { s: 1, c: 1, w: 0 },   // «Вивчаю» без n → НЕ чіпати
    }));
  });
  await p.reload(); await p.waitForTimeout(900);
  const seeded = await p.evaluate(() => { const m = loadMastery();
    return { a: m[wordKey(WORDS[500])], b: m[wordKey(WORDS[501])], c: m[wordKey(WORDS[502])], flag: localStorage.getItem("oxford_sched_seed_v1") }; });
  t("«Знаю» без розкладу дістає ревізію в [0,4000)", within(seeded.a.n, 0, 3999) && seeded.a.s === 3 && seeded.a.c === 3, JSON.stringify(seeded.a));
  t("старий числовий «Знаю» теж засіяно (c/w нулі)", within(seeded.b.n, 0, 3999) && seeded.b.s === 3 && seeded.b.c === 0, JSON.stringify(seeded.b));
  t("«Вивчаю» без розкладу засів НЕ чіпає", seeded.c.n === undefined && seeded.c.s === 1, JSON.stringify(seeded.c));
  t("прапор засіву виставлено", seeded.flag === "1");

  // 12. борг заморожено: не підмішується і не ставиться
  const frozen = await p.evaluate(() => {
    localStorage.setItem("oxford_due_v1", JSON.stringify({ [wordKey(WORDS[3])]: { due: "2000-01-01", waited: 9 } }));
    setMode("en-ua");
    startGame(null, { sched: true });
    const injected = dueThisGame.size;
    currentWordIndex = 7; currentWord = WORDS[7]; currentShown = getEn(WORDS[7])[0];
    recordAnswer("хиба", "wrong");
    const due = JSON.parse(localStorage.getItem("oxford_due_v1"));
    endGame(true);
    return { injected, keys: Object.keys(due) };
  });
  t("борг не підмішується у гру", frozen.injected === 0);
  t("помилка не пише в oxford_due_v1", frozen.keys.length === 1 && !frozen.keys.includes("x"), JSON.stringify(frozen.keys));

  // 13. ua-en: прогрес іде введеному слову, а ПОКАЗАНА картка дістає штамп дня (не завтра)
  const touch = await p.evaluate(() => {
    setMode("ua-en");
    const shown = 600, typed = 601;
    const ks = wordKey(WORDS[shown]), kt = wordKey(WORDS[typed]);
    localStorage.setItem("oxford_word_mastery_v1", JSON.stringify({ [ks]: { s: 1, c: 1, w: 0, n: 999999, d: "2000-01-01", r: 0 } }));
    startGame(null, { sched: true });
    currentWordIndex = shown; currentWord = WORDS[shown]; currentShown = getUa(WORDS[shown])[0];
    recordAnswer(getEn(WORDS[typed])[0], "correct");
    const m = loadMastery(); endGame(true);
    return { shown: m[ks], typed: m[kt], today: todayKey(), same: getUa(WORDS[typed]).includes(getUa(WORDS[shown])[0]) };
  });
  t("введене слово отримало streak і план", touch.same || (touch.typed && touch.typed.s === 1 && typeof touch.typed.n === "number"), JSON.stringify(touch.typed));
  t("показана картка: день оновлено, план n не зрушено", touch.same || (touch.shown.d === touch.today && touch.shown.n === 999999 && touch.shown.s === 1), JSON.stringify(touch.shown));

  // 14. ревізія лише коли «Знаю» є в пулі; не прострочене «Знаю» не береться
  const known = await p.evaluate(() => {
    const seen = loadSeen(), k = i => wordKey(WORDS[i]);
    localStorage.setItem("oxford_word_mastery_v1", JSON.stringify({
      [k(700)]: { s: 3, c: 3, w: 0, n: seen - 1, d: "2000-01-01", r: 0 },     // ревізія настала
      [k(701)]: { s: 3, c: 3, w: 0, n: seen + 999, d: "2000-01-01", r: 0 },   // ще не час
    }));
    const withKnown = buildSchedQueue([700, 701, 702, 703, 704], true);   // 02.12: «Знаю» — лише в поході (перевірка режимом)
    const noKnown = buildSchedQueue([702, 703, 704], true);
    return { a: withKnown.includes(700), b: withKnown.includes(701), c: noKnown.includes(700), stats: schedStats([700, 701, 702]) };
  });
  t("«Знаю» з простроченою ревізією — у черзі повного пулу", known.a);
  t("«Знаю», чий час не настав — ні", !known.b);
  // ⚠️ 03.12.2026: діапазон походу обмежує ЛИШЕ нові — «Знаю»/«Вивчаю» з mastery беруться з усіх рівнів (questSchedPool)
  t("похід: «Знаю» поза пулом діапазону — теж у черзі (діапазон обмежує лише нові)", known.c);
  t("schedStats рахує ревізії окремо", known.stats.rev === 1 && known.stats.due === 0 && known.stats.active === 0, JSON.stringify(known.stats));

  // 15. плашка під кнопкою старту
  const banner = await p.evaluate(() => { renderStartSub(); return document.getElementById("due-banner"); });
  t("плашку плану прибрано з меню (сесія 61)", banner === null, String(banner));

  // 16. живий прогін: гра з планувальником крутить nextWord без помилок
  const live = await p.evaluate(() => {
    setMode("en-ua");
    startGame(null, { sched: true });
    const seq = [currentWordIndex]; for (let i = 0; i < 20; i++) { nextWord(); seq.push(currentWordIndex); }
    const r = { len: shuffledIndices.length, ok: seq.every(i => typeof i === "number" && WORDS[i]) };
    endGame(true); return r;
  });
  t("живий прогін 21 слова без помилок; черга = 30 + 4 квотові (1+3)", live.ok && live.len === 34, JSON.stringify(live));

  // ── ДВОБІЧНЕ ЗНАННЯ (сесія 61): 2 правильні в ОДНОМУ напрямку → 3-й показ у ІНШОМУ ──
  const dir = await p.evaluate(() => {
    localStorage.removeItem("oxford_word_mastery_v1");
    const i = WORDS.findIndex(w => getEn(w)[0] === "footpath"), j = WORDS.findIndex(w => getEn(w)[0] === "team");
    setMode("en-ua"); updateMastery(i, true); updateMastery(i, true);
    const mask = loadMastery().footpath.b;
    startGame([i], { timed: true }); nextWord(); const flipEnUa = mode; endGame(true);
    setMode("en-ua"); updateMastery(j, true); setMode("ua-en"); updateMastery(j, true);
    setMode("en-ua"); startGame([j], { timed: true }); nextWord(); const mixed = mode; endGame(true);
    setMode("en-ua"); updateMastery(i, false); const afterWrong = loadMastery().footpath.b;
    setMode("ua-en"); updateMastery(i, true); updateMastery(i, true);
    startGame([i], { timed: true }); nextWord(); const flipUaEn = mode; endGame(true);
    return { mask, flipEnUa, mixed, afterWrong, flipUaEn };
  });
  t("маска напрямків: 2× US→UA → b=1", dir.mask === 1, JSON.stringify(dir));
  t("гра US→UA: 3-й показ такого слова — UA→US", dir.flipEnUa === "ua-en", JSON.stringify(dir));
  t("обидва напрямки вже були → без перемикання", dir.mixed === "en-ua", JSON.stringify(dir));
  t("помилка скидає маску", dir.afterWrong === undefined, JSON.stringify(dir));
  t("гра UA→US: 3-й показ — US→UA", dir.flipUaEn === "en-ua", JSON.stringify(dir));

  await b.close();
  console.log(`\n✅ ${ok.length} ok, ❌ ${bad.length} bad, console errors: ${errs.length}`);
  bad.forEach(x => console.log("  ❌ " + x));
  errs.forEach(x => console.log("  ⚠️ " + x));
  process.exit(bad.length || errs.length ? 1 : 0);
})();
