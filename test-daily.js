// Тест «📜 Завдання дня» (spec v3 + v3.1: один поріг N, без нагороди, авто-✓; ✓ довгого висить до кінця терміну;
// КАЛЕНДАР: тиждень пн..нд, місяць 1..останнє число, неповний період — N пропорційно, міграція ковзних вікон)
// + «🎛 Регулятори походу» (05.12.2026) — рушій: window.DT / window.QT. 05.12.2026 — субота.
// Час зафіксовано (page.clock), пояс — Київ: північ перевіряється за МІСЦЕВОЮ датою (00:30 Києва = 22:30 UTC «учора»).
// Запуск: PW_CORE=$(dirname $(node -e 'console.log(require.resolve("playwright"))')) node test-daily.js
const fs = require("fs"), path = require("path");
const PAGE = "file://" + path.join(__dirname, "index.html");
function chromium(){ for (const t of [process.env.PW_CORE,"playwright-core"].filter(Boolean)) { try { return require(t).chromium; } catch(e){} }
  console.log("⚠️  npm i playwright-core"); process.exit(2); }
function exe(){ const d=fs.readdirSync("/opt/pw-browsers").find(x=>/^chromium-\d/.test(x));
  if(!d){console.log("⚠️  немає Chromium");process.exit(2);} return "/opt/pw-browsers/"+d+"/chrome-linux/chrome"; }

(async () => {
  const b = await chromium().launch({ executablePath: process.env.PW_CHROME || exe(), args:["--no-sandbox"] });
  const ctx = await b.newContext({ viewport:{width:1500,height:900}, timezoneId: "Europe/Kyiv" });
  const p = await ctx.newPage(); const errs=[];
  p.on("pageerror", e=>errs.push(e.message));
  p.on("console", m=>{ if (m.type()==="error" && !/ERR_TUNNEL|ERR_PROXY|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const at = s => p.clock.setFixedTime(new Date(s));
  await at("2026-12-05T10:00:00+02:00");
  await p.goto(PAGE); await p.evaluate(()=>localStorage.clear()); await p.reload(); await p.waitForTimeout(800);
  const ok=[],bad=[]; const t=(n,c,x="")=>(c?ok:bad).push(n+(x?" — "+x:""));
  const J = x => JSON.stringify(x);

  // ── 1. генерація, ключі, API ──
  const g0 = await p.evaluate(() => { const s = DT.state(); return { v: s.v, day: s.day, today: todayKey(), types: ["d","w","m"].map(k => s.slots[k] && s.slots[k].t),
    w: s.slots.w, m: s.slots.m, d: s.slots.d, bk: BACKUP_KEYS.includes("oxford_daily_tasks_v1"), bkTune: BACKUP_KEYS.includes("oxford_quest_tune_v1"),
    api: Object.keys(DT).sort(), st: DT.stats(), fc: { w: DT_FC[s.slots.w.t].w[0], m: DT_FC[s.slots.m.t].m[0] } }; });
  t("при завантаженні згенеровано 3 слоти на сьогодні (стан v2)", g0.v === 2 && g0.day === "2026-12-05" && g0.today === "2026-12-05" && g0.types.every(Boolean), J(g0.types));
  t("типи в трьох слотах не повторюються", new Set(g0.types).size === 3, J(g0.types));
  t("терміни — календар: денне = доба, тижневе до неділі (06.12), місячне до 31.12", g0.d.to === "2026-12-05" && g0.w.to === "2026-12-06" && g0.m.to === "2026-12-31", g0.w.to + " " + g0.m.to);
  t("холодний старт у суботу: тижневе / місячне — нижня межа слота, урізана неповним періодом (2/7, 27/31)",
    g0.w.n <= g0.fc.w && g0.w.n >= Math.ceil(g0.fc.w * 2 / 7) && g0.m.n <= g0.fc.m && g0.m.n >= Math.ceil(g0.fc.m * 27 / 31), J([g0.w, g0.m, g0.fc]));
  t("слоти без етапів/нагороди: {t, n, from, to, b0, done:null}", ["d","w","m"].every(k => J(Object.keys(g0[k]).sort()) === J(["b0","done","from","n","t","to"]) && g0[k].done === null), J(g0.d));
  t("ключ oxford_daily_tasks_v1 у BACKUP_KEYS, регулятори — СВІДОМО ні", g0.bk && !g0.bkTune);
  t("API window.DT: без claim / stageXp / medal / thr", J(g0.api) === J(["KEY","byDay","ensure","len","progress","state","stats","types","view"]), J(g0.api));
  t("статистика на старті: 0 · 0 · 0", J(g0.st) === J({ d: 0, w: 0, m: 0, total: 0, today: 0 }), J(g0.st));
  const idem = await p.evaluate(() => { const a = localStorage.getItem(DT.KEY); DT.ensure(); DT.ensure(); renderThermo(); DT.stats(); DT.view(); return a === localStorage.getItem(DT.KEY); });
  t("dtEnsure ідемпотентний у межах дня (ensure ×2 + renderThermo + stats + view)", idem);
  const before = await p.evaluate(() => localStorage.getItem(DT.KEY));
  await p.reload(); await p.waitForTimeout(600);
  t("перезавантаження сторінки не перегенеровує завдання", before === await p.evaluate(() => localStorage.getItem(DT.KEY)));

  // ── 2. денне «10 фраз»: автоматичне ✓ на перетині N, жодного XP ──
  // XP-сліди: загальний XP, XP по днях, записи днів — рушій не сміє їх чіпати
  const XPS = () => p.evaluate(() => [loadXp(), localStorage.getItem(XP_DAY_KEY), localStorage.getItem(LB_DAYS_KEY)].join(" | "));
  const setup = await p.evaluate(() => {
    const d = todayKey(), duo = {}; duo[d] = 2; saveDuoSessions(duo);   // 2 уроки ДО появи тижневого — b0
    localStorage.removeItem(DT.KEY);
    window.__DT_FORCE = { d: { t: "phr", n: 10 }, w: { t: "duo", n: 4 }, m: { t: "gpt", n: 10 } };
    DT.ensure(); delete window.__DT_FORCE;
    return { s: DT.state().slots, v: DT.view() };
  });
  t("денне: «(0/10) Пройди 10 фраз», ⌛ до 23:59 (0 дн.), не виконане", setup.v.d.p === 0 && setup.v.d.n === 10 && setup.v.d.name === "Пройди 10 фраз" && setup.v.d.daysLeft === 0
    && !setup.v.d.ok && setup.v.d.done === null && setup.v.d.icon === "💬" && setup.v.d.pct === 0, J(setup.v.d));
  t("тижневе: b0 = заняття до появи завдання (2 уроки Duolingo), до неділі — 1 дн.; місячне — 26 (до 31.12)", setup.s.w.b0 === 2 && setup.s.w.t === "duo" && setup.v.w.daysLeft === 1 && setup.v.m.daysLeft === 26, J(setup.s.w));
  const x0 = await XPS();
  const phr = n => p.evaluate(n => { const l = loadExprXpLog(); l[todayKey()] = { r: n, k: 0 }; saveExprXpLog(l); }, n);
  await phr(7);
  const c0 = await p.evaluate(() => { renderThermo(); return { v: DT.view("d"), st: DT.stats() }; });
  t("7 фраз: (7/10), смужка 0.7, ще не ✓", c0.v.p === 7 && c0.v.pct === 0.7 && !c0.v.ok && c0.st.d === 0, J(c0.v));
  await phr(10);
  const c1 = await p.evaluate(() => { renderThermo(); return { v: DT.view("d"), st: DT.stats(), by: DT.byDay(), s: DT.state().slots.d }; });
  t("10 фраз → ✓ автоматично, done = сьогодні", c1.v.ok && c1.v.done === "2026-12-05" && c1.v.pct === 1 && c1.s.done === "2026-12-05", J(c1.v));
  t("статистика: денних 1, усього 1, сьогодні 1; byDay {05.12: 1}", J(c1.st) === J({ d: 1, w: 0, m: 0, total: 1, today: 1 }) && J(c1.by) === J({ "2026-12-05": 1 }), J([c1.st, c1.by]));
  await phr(25);
  const c2 = await p.evaluate(() => { renderThermo(); DT.ensure(); return { v: DT.view("d"), st: DT.stats() }; });
  t("далі прогрес росте (25/10), але виконане рахується РАЗ", c2.v.p === 25 && c2.v.ok && c2.st.d === 1 && c2.st.total === 1, J(c2));

  // ── 3. «−» того ж дня: ✓ знімається (лічильник −1), повторне виконання — знову +1, без подвоєння ──
  await phr(9);
  const u1 = await p.evaluate(() => { renderThermo(); return { v: DT.view("d"), st: DT.stats(), by: DT.byDay() }; });
  t("прогрес 25 → 9 (< 10): ✓ знято, денних 0, byDay порожній", !u1.v.ok && u1.v.done === null && u1.st.d === 0 && u1.st.today === 0 && J(u1.by) === "{}", J(u1));
  await phr(10);
  const u2 = await p.evaluate(() => { renderThermo(); return { v: DT.view("d"), st: DT.stats() }; });
  t("знову 10: ✓, денних рівно 1", u2.v.ok && u2.st.d === 1 && u2.st.total === 1, J(u2.st));

  // ── 4. тижневе: b0, ✓ на перетині, відкат того ж дня ──
  const duo = n => p.evaluate(n => { const o = loadDuoSessions(); o[todayKey()] = n; saveDuoSessions(o); renderThermo(); }, n);
  await duo(5);
  const w1 = await p.evaluate(() => DT.view("w"));
  t("тижневе 4 уроки: 5−2(b0)=3 — ще не ✓", w1.p === 3 && !w1.ok, J(w1));
  await duo(6);
  const w2 = await p.evaluate(() => ({ v: DT.view("w"), st: DT.stats() }));
  t("6−2 = 4 → тижневе ✓ сьогодні, тижневих 1, сьогодні 2", w2.v.ok && w2.v.done === "2026-12-05" && w2.st.w === 1 && w2.st.today === 2 && w2.v.from === "2026-12-05", J(w2));
  await duo(5);
  const w3 = await p.evaluate(() => ({ v: DT.view("w"), st: DT.stats() }));
  t("тижневе: «−» того ж дня → ✓ знято, тижневих 0", !w3.v.ok && w3.st.w === 0 && w3.st.total === 1, J(w3));
  await duo(6);
  await p.evaluate(() => { const o = loadGptRequests(); o[todayKey()] = 4; localStorage.setItem(GPT_KEY, JSON.stringify(o)); renderThermo(); });   // місячне 4/10
  const xa = await XPS();
  t("XP дня, XP по днях і записи днів не змінились від ✓/відкатів завдань", xa === x0, x0 + "  →  " + xa);
  const src = await p.evaluate(() => ({ c: /\bdt[A-Z]/.test(computeDayStatsXp.toString()), a: /\bdt[A-Z]/.test(activityDays.toString()), dt: typeof dtClaim + typeof dtCredit + typeof dtStageXp }));
  t("XP-хуків нема: computeDayStatsXp / activityDays без dt*, dtClaim/dtCredit/dtStageXp видалено", !src.c && !src.a && src.dt === "undefinedundefinedundefined", J(src));

  // ── 5. справжній «+»/«−» GPT: XP — лише власний за запит, від завдання — нуль ──
  const gp = await p.evaluate(() => {
    const keep = localStorage.getItem(DT.KEY), g = localStorage.getItem(GPT_KEY);
    localStorage.removeItem(DT.KEY); localStorage.removeItem(GPT_KEY);
    window.__DT_FORCE = { d: { t: "gpt", n: 2 }, w: { t: "phr", n: 500 }, m: { t: "duo", n: 30 } }; DT.ensure(); delete window.__DT_FORCE;
    const xp0 = loadXp(), d0 = getTodayXpGain();
    countGptRequest(); const v1 = DT.view("d"); countGptRequest(); const v2 = DT.view("d"), xp2 = loadXp() - xp0, dd2 = getTodayXpGain() - d0;
    uncountGptRequest(); const v3 = DT.view("d"), xp3 = loadXp() - xp0;
    localStorage.setItem(DT.KEY, keep); localStorage.setItem(GPT_KEY, g); renderThermo();
    return { v1: v1.ok, v2: v2.ok, v3: v3.ok, xp2, dd2, xp3, G: GPT_XP };
  });
  t("2 запити GPT → денне ✓; XP = рівно 2 × GPT_XP (без бонусу)", !gp.v1 && gp.v2 && gp.xp2 === 2 * gp.G && gp.dd2 === 2 * gp.G, J(gp));
  t("«−» GPT → ✓ знято, XP = 1 × GPT_XP", !gp.v3 && gp.xp3 === gp.G, J(gp));

  // ── 6. kcPass → поле дня; masteryKL / «нові» ──
  const kc = await p.evaluate(() => { const i = WORDS.findIndex(w => getEn(w)[0] === "house"); const m = loadMastery(); m[wordKey(WORDS[i])] = { s: 3, c: 3, w: 0, n: 0, d: "2026-11-01", r: 0 }; saveMastery(m);
    const r = kcPass(i, "en-def"); return { r, n: (loadDays()[todayKey()] || {}).kcPass, kl: masteryKL() }; });
  t("kcPass «pass» → поле дня kcPass +1 (метрика завдання «kc»)", kc.r === "pass" && kc.n === 1, J(kc));
  t("masteryKL рахує «Знаю»/«Вивчаю»/нові", kc.kl.k === 1 && kc.kl.l === 0 && kc.kl.u > 1000, J(kc.kl));
  const lbk = await p.evaluate(() => { const days = loadDays(), k = "2026-11-20"; days[k] = { correct: 0, wrong: 0, skipped: 0, games: 0, kcPass: 2 };
    localStorage.setItem(LB_DAYS_KEY, JSON.stringify(days)); const r = k in lbPlayDays(); delete days[k]; localStorage.setItem(LB_DAYS_KEY, JSON.stringify(days)); return r; });
  t("запис дня лише з kcPass (кинута гра) — не «ігровий день»", !lbk);

  // ── 7. північ (Київ) на неділю 06.12: денне ✓ — в історію (заморожене), нове денне; ✓ ТИЖНЕВЕ висить до кінця тижня (v3.1) ──
  await at("2026-12-06T00:30:00+02:00");
  const r1 = await p.evaluate(() => { const utc = new Date().getUTCDate();
    DT.ensure(); const s = DT.state(); return { utc, today: todayKey(), s, st: DT.stats(), by: DT.byDay(), vw: DT.view("w") }; });
  const hd = r1.s.hist.find(h => h.s === "d"), hw = r1.s.hist.find(h => h.s === "w");
  t("00:30 Києва (UTC ще 5-те) — новий день 2026-12-06", r1.utc === 5 && r1.today === "2026-12-06" && r1.s.day === "2026-12-06", r1.today);
  t("денне 05.12 → історія done (05.12), нове денне з 06.12", hd && hd.st === "done" && hd.done === "2026-12-05" && hd.p === 10 && r1.s.slots.d.from === "2026-12-06" && !r1.s.slots.d.done, J(hd));
  t("v3.1 + календар: виконане тижневе (05–06.12) у неділю лишається ✓ у слоті (⌛ 0 дн.), в історію не йде, нового тижневого нема",
    !hw && r1.s.slots.w.t === "duo" && r1.s.slots.w.from === "2026-12-05" && r1.s.slots.w.to === "2026-12-06" && r1.s.slots.w.done === "2026-12-05"
    && r1.vw.ok && r1.vw.done === "2026-12-05" && r1.vw.daysLeft === 0, J([r1.s.slots.w, r1.vw]));
  t("невиконане місячне живе далі (з 05.12 до 31.12)", r1.s.slots.m.from === "2026-12-05" && r1.s.slots.m.to === "2026-12-31" && r1.s.slots.m.t === "gpt" && !r1.s.slots.m.done, J(r1.s.slots.m));
  t("нове денне — не вчорашній тип і не типи інших слотів (✓ тижневе теж займає свій тип)", !["phr", "duo", "gpt"].includes(r1.s.slots.d.t), r1.s.slots.d.t);
  t("лічильники: закриті tot {d1}, живе ✓ тижневе — в stats (w1, усього 2), byDay {05.12: 2}, сьогодні 0",
    J(r1.s.tot) === J({ d: 1, w: 0, m: 0 }) && J(r1.st) === J({ d: 1, w: 1, m: 0, total: 2, today: 0 }) && J(r1.by) === J({ "2026-12-05": 2 }), J([r1.s.tot, r1.st, r1.by]));
  const fz = await p.evaluate(() => { const l = loadExprXpLog(); l["2026-12-05"] = { r: 0, k: 0 }; saveExprXpLog(l); const o = loadDuoSessions(); o["2026-12-05"] = 0; saveDuoSessions(o);
    const a = localStorage.getItem(DT.KEY); renderThermo(); DT.ensure(); return { same: a === localStorage.getItem(DT.KEY), st: DT.stats(), w: DT.view("w").ok }; });
  t("виконане вчора заморожене: журнали 05.12 обнулено — ✓ тижневе на місці, лічильники ті самі", fz.same && fz.w && fz.st.total === 2, J(fz));

  // ── 7b. календар: понеділок 07.12 — ✓ тижневе 05–06.12 в історію РАЗ, нове тижневе 07–13.12 (з понеділка, повний тиждень).
  // Воно ✓ у вівторок 08.12 і висить ✓ до неділі 13.12 (⌛ 4…0 дн.), 14.12 — нове. По дорозі (10.12) місячне «10 GPT»: 4 + 3 + 3 → ✓ 10.12.
  await at("2026-12-07T09:00:00+02:00");
  const w7 = await p.evaluate(() => { window.__DT_FORCE = { w: { t: "duo", n: 2 } }; DT.ensure(); delete window.__DT_FORCE;
    const s = DT.state(); return { w: s.slots.w, hw: s.hist.filter(h => h.s === "w"), st: DT.stats(), by: DT.byDay() }; });
  t("пн 07.12: тижневе 05–06.12 → історія done (05.12) РАЗ, нове тижневе з 07.12 до 13.12 (з 00:00 — b0 0)",
    w7.hw.length === 1 && w7.hw[0].st === "done" && w7.hw[0].done === "2026-12-05" && w7.hw[0].to === "2026-12-06"
    && w7.w.from === "2026-12-07" && w7.w.to === "2026-12-13" && w7.w.b0 === 0 && !w7.w.done, J(w7));
  t("після закриття — без подвоєння: тижневих 1, byDay[05.12] = 2", w7.st.w === 1 && w7.by["2026-12-05"] === 2, J([w7.st, w7.by]));
  await at("2026-12-08T10:00:00+02:00");
  await duo(2);
  const w8 = await p.evaluate(() => ({ v: DT.view("w"), st: DT.stats() }));
  t("вт 08.12: 2 уроки → нове тижневе ✓ 08.12 (тижневих 2, сьогодні 1)", w8.v.ok && w8.v.done === "2026-12-08" && w8.v.from === "2026-12-07" && w8.st.w === 2 && w8.st.today === 1, J(w8));
  const gptD = (d, n) => p.evaluate(([d, n]) => { const o = loadGptRequests(); o[d] = n; localStorage.setItem(GPT_KEY, JSON.stringify(o)); }, [d, n]);
  const hang = [];
  const wDay = () => p.evaluate(() => { DT.ensure(); const s = DT.state(), v = DT.view("w");
    return { d: todayKey(), ok: v.ok, done: v.done, from: v.from, to: v.to, left: v.daysLeft, st: DT.stats(), hw: s.hist.filter(h => h.s === "w").length }; });
  await at("2026-12-09T09:00:00+02:00"); hang.push(await wDay());
  await at("2026-12-10T12:00:00+02:00");
  await gptD("2026-12-07", 3); await gptD("2026-12-10", 3);   // 4 + 3 + 3 = 10
  const m1 = await p.evaluate(() => { renderThermo(); return { v: DT.view("m"), st: DT.stats() }; });
  t("місячне «10 GPT»: 4 + 3 + 3 → ✓ 10.12, те саме завдання з 05.12", m1.v.ok && m1.v.done === "2026-12-10" && m1.v.from === "2026-12-05" && m1.st.m === 1, J(m1));
  hang.push(await wDay());
  await at("2026-12-11T09:00:00+02:00");
  await gptD("2026-12-11", 2);   // робота після ✓ — не домальовується (ні в слот, ні в історію)
  hang.push(await wDay());
  const m3 = await p.evaluate(() => { DT.ensure(); const s = DT.state(); return { m: s.slots.m, v: DT.view("m"), hm: s.hist.filter(h => h.s === "m"), st: DT.stats(), by: DT.byDay() }; });
  t("11.12: v3.1 — виконане місячне ✓ лишається (05–31.12, done 10.12), прогрес заморожено на 10, в історії нема",
    m3.hm.length === 0 && m3.m.from === "2026-12-05" && m3.m.to === "2026-12-31" && m3.m.done === "2026-12-10" && m3.v.ok && m3.v.p === 10 && m3.v.daysLeft === 20, J(m3));
  t("лічильники: місячних 1, byDay[10.12] = 1 (денні 06–10.12 не виконані)", m3.st.m === 1 && m3.by["2026-12-10"] === 1 && m3.st.d === 1, J([m3.st, m3.by]));
  await at("2026-12-12T09:00:00+02:00"); hang.push(await wDay());
  await at("2026-12-13T23:59:00+02:00"); hang.push(await wDay());   // неділя, хвилина до півночі
  t("тижневе ✓ 08.12 видно як ✓ 09…13.12 (до неділі): той самий from/to, ⌛ 4…0 дн., в історії лише попереднє",
    hang.length === 5 && hang.every((h, i) => h.ok && h.done === "2026-12-08" && h.from === "2026-12-07" && h.to === "2026-12-13" && h.left === 4 - i && h.hw === 1), J(hang));
  t("…і рахується РАЗ: тижневих 2 щодня, сьогодні (не день ✓) — 0 від нього", hang.every(h => h.st.w === 2) && hang[0].st.today === 0 && hang[4].st.today === 0, J(hang.map(h => h.st)));
  await at("2026-12-14T00:00:30+02:00");   // понеділок, 30 с після півночі
  const w14 = await p.evaluate(() => { window.__DT_FORCE = { w: { t: "know", n: 10 } }; DT.ensure(); delete window.__DT_FORCE;
    const s = DT.state(); return { w: s.slots.w, hw: s.hist.filter(h => h.s === "w"), st: DT.stats(), by: DT.byDay() }; });
  t("пн 14.12 00:00:30: тижневе 07–13.12 → історія done (08.12) РАЗ, нове тижневе з 14.12 до 20.12",
    w14.hw.length === 2 && w14.hw[1].st === "done" && w14.hw[1].done === "2026-12-08" && w14.hw[1].to === "2026-12-13" && w14.w.from === "2026-12-14" && w14.w.to === "2026-12-20" && !w14.w.done, J(w14));
  t("після закриття — без подвоєння: тижневих 2, byDay[08.12] = 1", w14.st.w === 2 && w14.by["2026-12-08"] === 1, J([w14.st, w14.by]));

  // ── 8. «−» посеред терміну: ✓ довгого в день 3 його терміну знімається тим самим днем; наступного дня — заморожене ──
  await at("2026-12-16T10:00:00+02:00");   // середа
  const mid = await p.evaluate(() => {
    const keep = localStorage.getItem(DT.KEY), g = localStorage.getItem(GPT_KEY), T = todayKey();
    const st = DT.state(); st.slots.w = { t: "gpt", n: 3, from: dtAddDays(T, -2), to: dtPeriodEnd("w", T), b0: 0, done: null };   // тижневе 14–20.12
    if (st.slots.d && st.slots.d.t === "gpt") st.slots.d.t = "phr";
    if (st.slots.m && st.slots.m.t === "gpt") st.slots.m.t = "duo";
    localStorage.setItem(DT.KEY, JSON.stringify(st));
    const o = {}; o[dtAddDays(T, -1)] = 1; localStorage.setItem(GPT_KEY, JSON.stringify(o));   // 15.12 — 1 запит
    const w0 = DT.stats().w;
    countGptRequest(); countGptRequest(); const a = DT.view("w"), sa = DT.stats().w;     // 1 + 2 = 3 → ✓ сьогодні (день 3)
    uncountGptRequest(); const b = DT.view("w"), sb = DT.stats().w;                      // 2 < 3 → знову не виконане
    countGptRequest(); const c = DT.view("w"), sc = DT.stats().w;
    return { w0, a: [a.ok, a.done, a.p], sa, b: [b.ok, b.done, b.p], sb, c: [c.ok, c.done], sc, keep, g };
  });
  t("тижневе в день 3 терміну: 1 + 2 запити → ✓ сьогодні (+1)", mid.a[0] && mid.a[1] === "2026-12-16" && mid.a[2] === 3 && mid.sa === mid.w0 + 1, J(mid));
  t("«−» того ж дня → ✓ знято (2/3), лічильник назад; знову «+» → ✓, рахується раз", !mid.b[0] && mid.b[1] === null && mid.sb === mid.w0 && mid.c[0] && mid.sc === mid.w0 + 1, J(mid));
  await at("2026-12-17T08:00:00+02:00");
  const mid2 = await p.evaluate(() => { DT.ensure(); const o = loadGptRequests(); o["2026-12-16"] = 0; localStorage.setItem(GPT_KEY, JSON.stringify(o)); renderThermo();
    const v = DT.view("w"); return { ok: v.ok, done: v.done, from: v.from, to: v.to, w: DT.stats().w }; });
  t("наступного дня ✓ заморожене: журнал дня ✓ обнулено — тижневе й далі ✓ (висить до неділі 20.12)", mid2.ok && mid2.done === "2026-12-16" && mid2.from === "2026-12-14" && mid2.to === "2026-12-20", J(mid2));
  await p.evaluate(([keep, g]) => { localStorage.setItem(DT.KEY, keep); localStorage.setItem(GPT_KEY, g); }, [mid.keep, mid.g]);

  // ── 9. прострочене: тижневе 14–20.12 не виконане → expired у понеділок 21.12, нове з 21.12 — ПОВНИЙ тиждень (адаптивне N без урізання) ──
  await at("2026-12-20T20:00:00+02:00");
  const e0 = await p.evaluate(() => { DT.ensure(); const v = DT.view("w"); return Object.assign(v, { ui: dtLeftText("w", v) }); });
  t("неділя 20.12 — останній день: тижневе ще те саме, ⌛ 0 дн., відлік у годинах/хвилинах", e0.from === "2026-12-14" && e0.to === "2026-12-20" && e0.daysLeft === 0 && !e0.ok && /^ще \d+ (год|хв)/.test(e0.ui), J(e0));
  await at("2026-12-21T08:00:00+02:00");
  const e1 = await p.evaluate(() => { DT.ensure(); const s = DT.state(), c = dtCtx(todayKey()), w = s.slots.w;
    return { hw: s.hist.filter(h => h.s === "w"), w, hd: s.hist.filter(h => h.s === "d"), st: DT.stats(),
      full: dtQty("w", w.t, dtTypeStats(w.t, c), dtAvail(w.t, "w", c).cap), ui: dtLeftText("w", DT.view("w")) }; });
  const lastW = e1.hw[e1.hw.length - 1];
  t("тижневе 14–20.12 → expired, нове тижневе з пн 21.12 до нд 27.12, відлік у днях", lastW && lastW.st === "expired" && lastW.from === "2026-12-14" && !lastW.done
    && e1.w.from === "2026-12-21" && e1.w.to === "2026-12-27" && /^ще \d+ дн\./.test(e1.ui), J([lastW, e1.w, e1.ui]));
  t("з понеділка — повний тиждень: N = адаптивне dtQty без урізання", e1.w.n === e1.full, J([e1.w, e1.full]));
  t("пропущені денні — expired; прострочені не рахуються у виконаних", e1.hd.filter(h => h.st === "expired").length >= 2 && J(e1.st) === J({ d: 1, w: 2, m: 1, total: 4, today: 0 }), J(e1.st));

  // ── 9b. ✓ місячне висить до 31.12 (останнє число), 01.01 → історія done РАЗ, нове місячне на ВЕСЬ січень (грудень → січень) ──
  // Пропущений понеділок 28.12: тижневе 21–27.12 прострочене, нове з'являється в четвер 31.12 — до неділі 03.01 (через рік), N × 4/7.
  await at("2026-12-31T21:00:00+02:00");
  const mh = await p.evaluate(() => { DT.ensure(); const s = DT.state(), c = dtCtx(todayKey()), w = s.slots.w;
    const base = dtQty("w", w.t, dtTypeStats(w.t, c), dtAvail(w.t, "w", c).cap);
    return { v: DT.view("m"), st: DT.stats(), w, base, part: dtPartN("w", w.t, base, "2026-12-31", "2027-01-03"), ui: dtLeftText("m", DT.view("m")) }; });
  t("31.12 (останнє число): місячне ✓ 10.12 ще висить, ⌛ 0 дн., місячних 1", mh.v.ok && mh.v.from === "2026-12-05" && mh.v.done === "2026-12-10" && mh.v.daysLeft === 0 && mh.st.m === 1 && mh.ui === "✓ виконано", J(mh));
  t("чт 31.12 (пропущено пн 28.12): тижневе з 31.12 до нд 03.01 через Новий рік, N урізано до 4/7 (≤ повного)",
    mh.w.from === "2026-12-31" && mh.w.to === "2027-01-03" && mh.w.n === mh.part && mh.w.n <= mh.base, J([mh.w, mh.base, mh.part]));
  await at("2027-01-01T08:00:00+02:00");
  const mn8 = await p.evaluate(() => { DT.ensure(); const s = DT.state(), c = dtCtx(todayKey()), m = s.slots.m;
    return { m, w: s.slots.w, hm: s.hist.filter(h => h.s === "m"), st: DT.stats(), by: DT.byDay(), full: dtQty("m", m.t, dtTypeStats(m.t, c), dtAvail(m.t, "m", c).cap) }; });
  t("01.01: місячне → історія done (10.12, p 10) РАЗ, нове місячне з 01.01 до 31.01 — повний місяць (N без урізання)",
    mn8.hm.length === 1 && mn8.hm[0].st === "done" && mn8.hm[0].done === "2026-12-10" && mn8.hm[0].p === 10 && mn8.hm[0].to === "2026-12-31"
    && mn8.m.from === "2027-01-01" && mn8.m.to === "2027-01-31" && !mn8.m.done && mn8.m.n === mn8.full, J([mn8.hm, mn8.m, mn8.full]));
  t("тижневе 31.12–03.01 живе через 1 січня (не закрите)", mn8.w.from === "2026-12-31" && mn8.w.to === "2027-01-03", J(mn8.w));
  t("без подвоєння після закриття: місячних 1, byDay[10.12] = 1, усього 4", mn8.st.m === 1 && mn8.by["2026-12-10"] === 1 && mn8.st.total === 4, J([mn8.st, mn8.by]));

  // ── 10. застаріла вкладка через північ: поріг перетнуто без ensure → ✓ у день перетину, не expired ──
  await at("2027-02-02T23:59:00+02:00");
  await p.evaluate(() => { localStorage.removeItem(DT.KEY); window.__DT_FORCE = { d: { t: "gpt", n: 2 }, w: { t: "duo", n: 3 }, m: { t: "phr", n: 500 } };
    DT.ensure(); delete window.__DT_FORCE;
    const g = loadGptRequests(); g[todayKey()] = 2; localStorage.setItem(GPT_KEY, JSON.stringify(g));         // без renderThermo — ensure цього дня не було
    const o = loadDuoSessions(); o[todayKey()] = (o[todayKey()] || 0) + 3; saveDuoSessions(o); });
  await at("2027-02-03T00:00:05+02:00");
  const mn = await p.evaluate(() => { const st0 = DT.stats(); const s = DT.state();
    return { st0, hd: s.hist.find(h => h.s === "d"), hw: s.hist.find(h => h.s === "w"), d: s.slots.d, w: s.slots.w, by: DT.byDay() }; });
  t("00:00:05: вчорашнє денне (2/2) — done у 02.02, не expired", mn.hd && mn.hd.st === "done" && mn.hd.done === "2027-02-02", J(mn.hd));
  t("тижневе з перетином учора — ✓ 02.02 і висить до неділі (02–07.02), не в історії", !mn.hw && mn.w.from === "2027-02-02" && mn.w.done === "2027-02-02" && mn.w.to === "2027-02-07", J([mn.hw, mn.w]));
  t("лічильники: 2 виконаних за 02.02, сьогодні 0", J(mn.st0) === J({ d: 1, w: 1, m: 0, total: 2, today: 0 }) && J(mn.by) === J({ "2027-02-02": 2 }), J([mn.st0, mn.by]));
  // «−» на застарілій вкладці після півночі зменшує СЬОГОДНІШНІЙ лічильник — учорашнє не чіпає
  const mn2 = await p.evaluate(() => { const g = loadGptRequests(); g["2027-02-03"] = 1; localStorage.setItem(GPT_KEY, JSON.stringify(g)); uncountGptRequest(); return DT.stats(); });
  t("«−» GPT після півночі не розморожує вчорашнє", mn2.total === 2, J(mn2));

  // ── 11. b0: «−» того ж дня нижче b0 (виправлення помилкового «+» до появи завдання) не з'їдає наступну роботу ──
  const b0 = await p.evaluate(() => { localStorage.removeItem(DT.KEY); const o = loadDuoSessions(); o[todayKey()] = 2; saveDuoSessions(o);
    window.__DT_FORCE = { d: { t: "phr", n: 10 }, w: { t: "duo", n: 3 }, m: { t: "gpt", n: 10 } }; DT.ensure(); delete window.__DT_FORCE;
    const b = DT.state().slots.w.b0; o[todayKey()] = 1; saveDuoSessions(o); renderThermo(); o[todayKey()] = 2; saveDuoSessions(o); renderThermo();
    const p1 = DT.view("w").p; o[todayKey()] = 4; saveDuoSessions(o); renderThermo();
    return { b, b1: DT.state().slots.w.b0, p1, v: DT.view("w") }; });
  t("b0 2 → «−» до 1 → «+»: b0 = 1, прогрес 1 (а не 0); до 4 → 3/3 ✓", b0.b === 2 && b0.b1 === 1 && b0.p1 === 1 && b0.v.p === 3 && b0.v.ok, J(b0));

  // ── 12. LingoHut: уроків лишилось менше, ніж бракує → на переході дня тижневе знімається без штрафу (cancelled) ──
  const lh0 = await p.evaluate(() => { const lh = loadLhDone(); localStorage.removeItem(DT.KEY);
    const d = {}; for (let i = 1; i <= LH_TOTAL - 3; i++) d[i] = "2026-01-01"; localStorage.setItem(LH_KEY, JSON.stringify(d));
    window.__DT_FORCE = { d: { t: "phr", n: 10 }, w: { t: "lh", n: 5 }, m: { t: "gpt", n: 10 } }; DT.ensure(); delete window.__DT_FORCE;
    return { lh, w: DT.state().slots.w.t }; });
  await at("2027-02-04T10:00:00+02:00");
  const lh1 = await p.evaluate(lh => { const t0 = DT.stats().total; DT.ensure(); const s = DT.state(), h = s.hist.filter(x => x.s === "w").pop();
    const r = { h, w: s.slots.w && s.slots.w.t, wn: s.slots.w && s.slots.w.n, wf: s.slots.w && s.slots.w.from, dc: DT.stats().total - t0 }; localStorage.setItem(LH_KEY, JSON.stringify(lh)); return r; }, lh0.lh);
  t("LingoHut вичерпано (3 < 5): тижневе cancelled, не рахується; нове з 04.02 (📚 — не більше залишку)", lh0.w === "lh" && lh1.h && lh1.h.st === "cancelled" && lh1.dc === 0
    && lh1.wf === "2027-02-04" && (lh1.w !== "lh" || lh1.wn <= 3), J(lh1));

  // ── 13. дві вкладки: лічильники — похідні від одного стану, без подвоєння ──
  await at("2027-03-01T10:00:00+02:00");
  await p.evaluate(() => { localStorage.removeItem(DT.KEY); window.__DT_FORCE = { d: { t: "phr", n: 10 }, w: { t: "duo", n: 50 }, m: { t: "gpt", n: 99 } }; DT.ensure(); delete window.__DT_FORCE; });
  const p2 = await ctx.newPage();
  p2.on("pageerror", e => errs.push("вкладка 2: " + e.message));
  await p2.goto(PAGE); await p2.waitForTimeout(800);
  const tb0 = await p2.evaluate(() => DT.state().slots.d);
  t("вкладка 2 підхопила ті самі завдання (не перегенерувала)", tb0 && tb0.t === "phr" && tb0.n === 10 && tb0.from === "2027-03-01", J(tb0));
  await phr(12);
  const tb1 = await p.evaluate(() => { renderThermo(); return DT.stats(); });
  const tb2 = await p2.evaluate(() => { renderThermo(); DT.ensure(); return { st: DT.stats(), v: DT.view("d") }; });
  t("✓ у вкладці 1 — вкладка 2 бачить той самий рахунок (1), ensure там не додає", tb1.d === 1 && tb2.st.d === 1 && tb2.v.ok, J([tb1, tb2.st]));
  await p.evaluate(() => { window.__dtc = 0; window.addEventListener("dtchange", () => window.__dtc++); });
  await at("2027-03-02T09:00:00+02:00");
  const tb3 = await p2.evaluate(() => { DT.ensure(); return DT.stats(); });
  await p.waitForTimeout(300);
  const dtc = await p.evaluate(() => window.__dtc);
  t("зміна стану у вкладці 2 → подія dtchange у вкладці 1 (storage), UI перемалюється", dtc > 0, String(dtc));
  const tb4 = await p.evaluate(() => { DT.ensure(); renderThermo(); const s = DT.state(); return { st: DT.stats(), hd: s.hist.filter(h => h.s === "d" && h.from === "2027-03-01"), d: s.slots.d }; });
  t("північ у двох вкладках: учорашнє денне закрито РАЗ, лічильник 1", tb3.d === 1 && tb4.st.d === 1 && tb4.hd.length === 1 && tb4.d.from === "2027-03-02", J(tb4));
  await p2.close();

  // ── 14. стани інших версій / сміття: без падіння, чистий старт ──
  const mig = await p.evaluate(() => {
    const keep = localStorage.getItem(DT.KEY), out = [];
    const v1 = { v: 1, day: todayKey(), slots: { d: { t: "phr", n: 10, from: todayKey(), to: todayKey(), b0: 0, st: "active", cl: [{ k: 1, xp: 20, day: todayKey() }] },
      w: { t: "duo", n: 3, from: todayKey(), to: todayKey(), b0: 0, st: "done", doneDay: todayKey(), cl: [] } },
      hist: [{ s: "d", t: "kc", st: "done", k: 3, xp: 90 }], tot: { n: 4, b: 1, s: 1, g: 0, c: 0, w: 2, m: 0, x: 200, best: 2, bestD: 2 }, prevD: "kc" };
    for (const raw of [JSON.stringify(v1), "{oops", "[]", "42", JSON.stringify({ v: 2, day: 5, slots: { d: { t: "zzz", n: 3 }, w: { t: "duo", n: -1, from: "x", to: "y" } }, tot: "x", dn: [], hist: {} })]) {
      localStorage.setItem(DT.KEY, raw);
      let ok = true, st = null, e = "";
      try { DT.ensure(); st = DT.stats(); } catch (x) { ok = false; e = x.message; }
      const s = DT.state();
      out.push({ ok, e, v: s.v, n: Object.keys(s.slots).length, st, hist: s.hist.length });
    }
    localStorage.setItem(DT.KEY, keep);
    return out;
  });
  t("стан епохи комбо (v1) і сміття → чистий v2, 3 нових слоти, лічильники 0, без винятків",
    mig.every(x => x.ok && x.v === 2 && x.n === 3 && x.st && x.st.total === 0 && x.hist === 0), J(mig));

  // ── 15. регулятори походу ──
  const q = await p.evaluate(() => {
    const def = QT.get();
    const cl = QT.set({ phrase: 0.5, newN: 20, kMax: -3, extraMul: 9, duo: 0.15, lh: 0.4 });
    const stored = JSON.parse(localStorage.getItem("oxford_quest_tune_v1"));
    localStorage.setItem("oxford_quest_tune_v1", "{oops"); const broken = QT.get();
    QT.set({ newN: 6, kMax: 2, phrase: 0.25 });
    const pool = [...Array(300).keys()], bm = balanceModel(pool);
    const ch = { tune: qChance("phrase"), duo: qChance("duo") };
    window.__QUEST_CHANCE = { phrase: 0, side: 0 }; const ov = { phrase: qChance("phrase"), duo: qChance("duo") }; delete window.__QUEST_CHANCE;
    const rs = QT.reset();
    return { def, cl, stored, broken, bm: { n: bm.n, k: bm.k, a: bm.a }, ch, ov, rs, left: localStorage.getItem("oxford_quest_tune_v1"),
             src: qFight.toString().includes('qChance("phrase")') && qSideRoll.toString().includes('qChance("duo")') };
  });
  t("стандартні: 15 % · 4 нових · «Знаю» до 8 · ×1 · 3 % · 1.8 %", J(q.def) === J({ phrase: 0.15, newN: 4, kMax: 8, extraMul: 1, duo: 0.03, lh: 0.018 }), J(q.def));
  t("межі: фрази ≤30 %, нові ≤8, «Знаю» ≥0, екстра ≤×3, 🦉/📚 ≤10 %", J(q.cl) === J({ phrase: 0.3, newN: 8, kMax: 0, extraMul: 3, duo: 0.1, lh: 0.1 }) && q.stored.v === 1, J(q.cl));
  t("зіпсований JSON → стандартні", J(q.broken) === J(q.def));
  t("balanceModel бере нові з регулятора (6), a = k/30", q.bm.n === 6 && q.bm.a === q.bm.k / 30, J(q.bm));
  t("qChance: регулятор (25 %), тестовий __QUEST_CHANCE має пріоритет", q.ch.tune === 0.25 && q.ch.duo === 0.03 && q.ov.phrase === 0 && q.ov.duo === 0, J([q.ch, q.ov]));
  t("«↺ стандартні» прибирає ключ", q.left === null && J(q.rs) === J(q.def));
  t("qFight / qSideRoll читають шанси через qChance", q.src);
  const ex = await p.evaluate(() => { const R = Math.random; Math.random = () => 0.005; const X = { levels: ["C2"], cache: { C2: [7] } };
    const r = [extraPick(X, null), extraPick(X, null, 1), extraPick(X, null, 3), extraPick(X, null, 0)]; Math.random = R; return r.map(x => x ? x.idx : null); });
  t("⭐ extraPick: ×1 (1/250 < 0.005) — ні, ×3 — так, ×0 — ніколи", J(ex) === "[null,null,7,null]", J(ex));

  // ── 16. прогноз точності ──
  const f = await p.evaluate(() => {
    localStorage.removeItem("oxford_quest_log_v1");
    const f0 = QT.forecast(null, { n: 4, k: 6 });
    const mk = (n, gen) => [{ ts: 1, monsters: Array.from({ length: n }, (_, i) => gen(i)), phr: 3 }];
    localStorage.setItem("oxford_quest_log_v1", JSON.stringify(mk(20, i => ({ w: "a", dir: "ua-en", ok: i % 2 === 0, st: "learn" }))));
    const f1 = QT.forecast(null, { n: 4, k: 6 });
    const cats = ["new", "learn", "learn", "K"];
    localStorage.setItem("oxford_quest_log_v1", JSON.stringify(mk(400, i => { const c = cats[i % 4];
      return c === "K" ? { w: "a", dir: "en-def", ok: i % 40 !== 3, st: "known" } : { w: "a", dir: "ua-en", ok: c === "new" ? i % 8 === 0 : i % 5 !== 1, st: c }; })
      .concat([{ ts: 2, monsters: [{ w: "b", dir: "ua-en", ok: true, syn: 1, st: "new" }] }])));
    const f2 = QT.forecast(null, { n: 4, k: 6 }), f2b = QT.forecast({ newN: 8 }, { n: 8, k: 6 });
    localStorage.setItem("oxford_quest_log_v1", JSON.stringify(mk(100, i => ({ w: "a", dir: "ua-en", ok: true, st: 1234 + i }))));
    const f3 = QT.forecast(null, { n: 4, k: 6 });
    return { f0, f1, f2, f2b, f3 };
  });
  t("прогноз без журналу: «мало даних», 75 %, без ±", f.f0.low && f.f0.ci === null && f.f0.pct === 75 && f.f0.total === 0, J(f.f0));
  t("20 боїв — усе ще «мало даних» (без ±); нові й «Вивчаю» окремо з першого бою (06.12.2026)", f.f1.low && !f.f1.pooled && f.f1.ci === null && f.f1.total === 20, J(f.f1));
  // 06.12.2026: вікно — останні 20 походів (не 300 боїв): обидва походи (400 боїв + бонусний) у вікні, syn:1 пропущено
  t("2 походи, 400 боїв: усі в вікні 20 походів, syn:1 пропущено; категорії окремо", !f.f2.low && f.f2.total === 400 && f.f2.quests === 2 && !f.f2.pooled && f.f2.count.N === 100 && f.f2.count.K === 100, J([f.f2.count, f.f2.total]));
  t("точність за категоріями: нові < «Вивчаю» < «Знаю», є ±", f.f2.acc.N < f.f2.acc.L && f.f2.acc.L < f.f2.acc.K && f.f2.ci > 0 && f.f2.pct > 50 && f.f2.pct < 90, J([f.f2.acc, f.f2.pct, f.f2.ci]));
  t("більше нових — нижчий прогноз", f.f2b.pct < f.f2.pct, f.f2b.pct + " < " + f.f2.pct);
  t("за похід: M — СЕРЕДНЄ зустрічей (монстри + фрази): (403 + 1) / 2 = 202, і ≈ фраз", f.f2.perQuest && f.f2.perQuest.M === 202 && f.f2.perQuest.phrases > 0, J(f.f2.perQuest));
  t("старі записи з числовим st — «без категорії», рахуються як «Вивчаю»", f.f3.count.U === 100 && f.f3.count.N === 0 && f.f3.acc.L === 100, J([f.f3.count, f.f3.acc]));

  // ── 17. регресії рев'ю регуляторів ──
  // 10d. регулятори: значення повзунка — рядок; прогноз з кешованим qtBal рухається за повзунками «● нові» / «✓ Знаю»
  const rq = await p.evaluate(() => { const s = QT.set({ phrase: "0.25", newN: "6", kMax: "" }); QT.reset();
    const bal = QT.bal(), fN = QT.forecast({ newN: 8 }, bal), fK = QT.forecast({ kMax: 0 }, bal), full = QT.forecast({ newN: 8 });
    return { s, bal, n8: fN.n, k0: fK.k, same: fN.n === full.n && fN.k === full.k }; });
  t("QT.set приймає числові рядки (повзунок), порожній → стандартне", rq.s.phrase === 0.25 && rq.s.newN === 6 && rq.s.kMax === 8, J(rq.s));
  t("прогноз із кешем qtBal: нові 8 → n 8, «Знаю» 0 → k 0 (як повний перерахунок)", (!rq.bal.N || rq.n8 === 8) && rq.k0 === 0 && rq.same, J(rq));

  // ── 18. регресії рев'ю рушія (05.12.2026) ──
  // 18a. вкладка відкрита через північ (без reload / visibilitychange): перша робота нового дня йде в НОВЕ тижневе (b0 = 0).
  // Справжні записувачі: колода фраз (openExpr → awardExprXp ×25 → closeExpr) і «+ Duolingo» (addDuoSession).
  // Календар: нове тижневе з'являється в понеділок — тож тижневе тут «доживає» неділю (to = сьогодні).
  await at("2027-03-07T20:00:00+02:00");   // неділя: холодний старт — тижневе лише на сьогодні (07–07.03)
  await p.evaluate(() => { localStorage.removeItem(DT.KEY); window.__DT_FORCE = { d: { t: "kc", n: 5 }, w: { t: "gpt", n: 2 }, m: { t: "know", n: 30 } };
    DT.ensure(); delete window.__DT_FORCE; });
  const sk0 = await p.evaluate(() => { countGptRequest(); countGptRequest(); return DT.state().slots.w; });   // тижневе ✓ 07.03 в останній день терміну
  t("холодний старт у неділю: тижневе 07–07.03 (лише неділя), ✓ 07.03", sk0.from === "2027-03-07" && sk0.to === "2027-03-07" && sk0.done === "2027-03-07", J(sk0));
  await at("2027-03-08T08:00:00+02:00");   // понеділок
  const sk1 = await p.evaluate(() => { window.__DT_FORCE = { w: { t: "phr", n: 40 }, d: { t: "gpt", n: 2 } };
    openExpr(); for (let i = 0; i < 25; i++) awardExprXp("r"); closeExpr(); delete window.__DT_FORCE;
    const s = DT.state(); return { w: s.slots.w, p: DT.view("w").p, hw: s.hist.filter(h => h.s === "w").pop() }; });
  t("застаріла вкладка, пн 08.03: колода 25 фраз — нове тижневе «фрази» 08–14.03, b0 0, прогрес 25 (як після reload)",
    sk1.w.t === "phr" && sk1.w.from === "2027-03-08" && sk1.w.to === "2027-03-14" && sk1.w.b0 === 0 && sk1.p === 25 && sk1.hw.st === "done" && sk1.hw.done === "2027-03-07", J(sk1));
  await at("2027-03-14T19:00:00+02:00");   // неділя — останній день тижневого 08–14.03
  await p.evaluate(() => { openExpr(); for (let i = 0; i < 15; i++) awardExprXp("r"); closeExpr(); });   // 25 + 15 = 40/40 → ✓ 14.03
  await at("2027-03-15T08:00:00+02:00");   // понеділок
  const sk2 = await p.evaluate(() => { window.__DT_FORCE = { w: { t: "duo", n: 40 }, d: { t: "gpt", n: 2 } }; addDuoSession(); delete window.__DT_FORCE;
    const s = DT.state(); return { w: s.slots.w, p: DT.view("w").p, hw: s.hist.filter(h => h.s === "w").pop() }; });
  t("застаріла вкладка, пн 15.03: перший «+ Duolingo» — нове тижневе 15–21.03, b0 0, прогрес 1; попереднє ✓ у неділю 14.03",
    sk2.w.t === "duo" && sk2.w.from === "2027-03-15" && sk2.w.to === "2027-03-21" && sk2.w.b0 === 0 && sk2.p === 1 && sk2.hw.done === "2027-03-14" && sk2.hw.p === 40, J(sk2));

  // 18b. похід через північ: «нові» слова, зустрінуті до 00:00, — у свій день (знімок на першій зустрічі), учорашнє денне ✓
  await at("2027-03-20T21:00:00+02:00");
  await p.evaluate(() => { saveMasterySnapshot(); localStorage.removeItem(DT.KEY);   // знімок 20.03 — як при завантаженні
    window.__DT_FORCE = { d: { t: "new", n: 3 }, w: { t: "phr", n: 50 }, m: { t: "duo", n: 20 } }; DT.ensure(); delete window.__DT_FORCE; });
  await at("2027-03-20T23:50:00+02:00");
  await p.evaluate(() => { const m = loadMastery(), idx = [];   // 3 нових слова посеред походу (qFight → updateMastery), без ensure
    for (let i = 0; i < WORDS.length && idx.length < 3; i++) if (m[wordKey(WORDS[i])] === undefined && !idx.some(j => wordKey(WORDS[j]) === wordKey(WORDS[i]))) idx.push(i);
    idx.forEach(i => updateMastery(i, true)); });
  await at("2027-03-21T00:10:00+02:00");
  const ns = await p.evaluate(() => { window.__DT_FORCE = { d: { t: "new", n: 3 } }; saveMasterySnapshot(); renderThermo(); delete window.__DT_FORCE;   // = questClose
    const s = DT.state(); return { hd: s.hist.filter(h => h.s === "d").pop(), d: DT.view("d"), by: DT.byDay() }; });
  t("похід 23:50→00:10: денне «3 нових слів» 20.03 — done 20.03 (p 3), не expired; нове денне 21.03 — 0/3",
    ns.hd && ns.hd.from === "2027-03-20" && ns.hd.st === "done" && ns.hd.done === "2027-03-20" && ns.hd.p === 3 && ns.d.from === "2027-03-21" && ns.d.p === 0 && ns.by["2027-03-20"] === 1, J(ns));

  // 18c. (06.12.2026) ВІКНО «ОСТАННІ 20 ПОХОДІВ» — спільне для прогнозу (точність за категоріями, база M = СЕРЕДНЄ зустрічей)
  // і зони «Похід героя» (QT.win: слів на 1 похід = (won + fled) / походів, точність = won / (won + fled)).
  // 5 старих походів по 200 боїв (усі ✗) — поза вікном; 20 свіжих: 10×15 + 10×25 боїв (+2 фрази кожен), ✓ крім кожного 5-го.
  const md = await p.evaluate(() => { const keep = localStorage.getItem("oxford_quest_log_v1");
    const mkQ = (n, q, okf) => ({ ts: q + 1, phr: 2, monsters: Array.from({ length: n }, (_, i) => ({ w: "a", dir: "ua-en", ok: okf(i), st: "learn" })) });
    const log = [];
    for (let q = 0; q < 5; q++) log.push(mkQ(200, q, () => false));
    for (let q = 0; q < 20; q++) log.push(mkQ(q % 2 ? 25 : 15, q + 5, i => i % 5 !== 4));
    localStorage.setItem("oxford_quest_log_v1", JSON.stringify(log));
    const f = QT.forecast(null, { n: 4, k: 6 }), w = QT.win();
    // won / fled у записі (справжній журнал) мають пріоритет над monsters[].ok
    log[log.length - 1].won = 25; log[log.length - 1].fled = 10;   // було 20 ✓ + 5 ✗ із monsters
    localStorage.setItem("oxford_quest_log_v1", JSON.stringify(log));
    const w2 = QT.win();
    if (keep === null) localStorage.removeItem("oxford_quest_log_v1"); else localStorage.setItem("oxford_quest_log_v1", keep);
    return { M: f.perQuest && f.perQuest.M, total: f.total, quests: f.quests, L: f.count.L, accL: f.acc.L, n: w.n, wpq: w.wpq, acc: w.acc, w2: { wpq: w2.wpq, acc: w2.acc } }; });
  t("вікно 20 походів: старі 5×200 ✗ поза ним; боїв 400, M = середнє (20 + 2 фрази) = 22; точність «Вивчаю» ≈ 80 %",
    md.quests === 20 && md.total === 400 && md.L === 400 && md.M === 22 && md.accL >= 78 && md.accL <= 81, J(md));
  t("QT.win: 20 походів, слів на 1 похід 20 + 2 фрази = 22, точність 80 %; won/fled запису — пріоритетніші за monsters (25 + 10 → 22,5 і 79,3 %)",
    md.n === 20 && md.wpq === 22 && Math.abs(md.acc - 0.8) < 1e-9 && md.w2.wpq === 22.5 && Math.abs(md.w2.acc - 325 / 410) < 1e-9, J(md));

  // 18d. kc без історії (поле kcPass нове) — не «найзанедбаніша звичка»: підштовхування тижневого не обирає kc наосліп
  const kn = await p.evaluate(() => {
    const KEYS = [LB_DAYS_KEY, DUO_KEY, GPT_KEY, EXPR_XP_KEY, LH_KEY, MASTERY_KEY], keep = KEYS.map(k => localStorage.getItem(k));
    const T = "2027-01-20", i0 = WORDS.findIndex(w => getEn(w)[0] === "dog"), mm = loadMastery();
    mm[wordKey(WORDS[i0])] = { s: 3, c: 3, w: 0, n: 0, d: "2026-11-01", r: 0 }; saveMastery(mm);   // є «Знаю» без перевірки → kc доступне
    const lh = {}; for (let i = 1; i <= LH_TOTAL; i++) lh[i] = "2026-10-01"; localStorage.setItem(LH_KEY, JSON.stringify(lh));   // LingoHut пройдено
    const build = kcDays => { const duo = {}, gpt = {}, ex = {}, days = {};   // 20 днів Duolingo / GPT / фраз / ігор
      for (let i = 1; i <= 20; i++) { const d = dtAddDays(T, -i); duo[d] = 2; gpt[d] = 3; ex[d] = { r: 20, k: 0 }; days[d] = { correct: 60, wrong: 10, skipped: 0, games: 1, quests: 1 }; }
      kcDays.forEach(i => { days[dtAddDays(T, -i)].kcPass = 2; });
      saveDuoSessions(duo); localStorage.setItem(GPT_KEY, JSON.stringify(gpt)); saveExprXpLog(ex); localStorage.setItem(LB_DAYS_KEY, JSON.stringify(days)); };
    const R = Math.random, nudge = () => { const picks = {};
      for (let k = 0; k < 40; k++) { let call = 0; Math.random = () => (call++ === 0 ? 0.1 : R());   // перший жереб < 0.5 → гілка підштовхування
        const s = dtGen("w", { slots: {}, prevD: null }, dtCtx(T)); picks[s.t] = (picks[s.t] || 0) + 1; }
      Math.random = R; return picks; };
    const res = {};
    build([]); res.none = nudge();                      // kcPass ще ніде нема (день деплою)
    const W = dtWeighted, ws = {}; let cur = "";   // перехоплюємо ваги жеребу денного й місячного
    window.dtWeighted = l => { ws[cur] = l; return l[0].t; };
    for (cur of ["d", "m"]) dtGen(cur, { slots: {}, prevD: null }, dtCtx(T));
    window.dtWeighted = W;
    const wk = sl => { const l = ws[sl] || [], x = l.find(y => y.t === "kc"), o = l.filter(y => y.t !== "kc"); return { kc: x && x.w, min: Math.min(...o.map(y => y.w)) }; };
    res.wd = wk("d"); res.wm = wk("m");
    build([3, 2, 1]); res.d3 = nudge();                 // деплой 3 дні тому, kc щодня — A14 = 3 лише через брак історії
    build([14]); res.d14 = nudge();                     // історія kc уже покриває все вікно A14 і kc справді рідко → kc
    KEYS.forEach((k, i) => { if (keep[i] === null) localStorage.removeItem(k); else localStorage.setItem(k, keep[i]); });
    return res; });
  t("kc без історії (день деплою) і 3 дні історії: підштовхування не обирає kc", !kn.none.kc && !kn.d3.kc && Object.keys(kn.none).length > 0, J([kn.none, kn.d3]));
  t("kc без історії: денна і місячна вага — нейтральні, не мінімальні (0.15 / 0.1)", kn.wd.kc > 0.6 && kn.wm.kc > 0.1 && kn.wm.kc >= kn.wm.min, J([kn.wd, kn.wm]));
  t("історія kc ≥ 14 днів і kc рідко → підштовхування знову обирає kc", kn.d14.kc === 40, J(kn.d14));

  // 18e. «Найкращі ігрові дні»: ховаємо лише запис, створений самим kcPass; день лише з «Повторити помилки» — як на main
  const lp = await p.evaluate(() => { const keep = localStorage.getItem(LB_DAYS_KEY), days = loadDays(), z = { correct: 0, wrong: 0, skipped: 0, games: 0 };
    days["2026-11-21"] = Object.assign({}, z, { reviewCorrect: 1 });
    days["2026-11-22"] = Object.assign({}, z, { kcPass: 2, wordCount: WORDS.length });
    days["2026-11-23"] = Object.assign({}, z, { kcPass: 1, reviewCorrect: 1 });
    localStorage.setItem(LB_DAYS_KEY, JSON.stringify(days)); const l = lbPlayDays();
    localStorage.setItem(LB_DAYS_KEY, keep); return ["2026-11-21", "2026-11-22", "2026-11-23"].map(k => k in l); });
  t("lbPlayDays: день лише з reviewCorrect — є; {…0, kcPass, wordCount} — нема; kcPass + reviewCorrect — є", J(lp) === "[true,false,true]", J(lp));

  // ── 19. КАЛЕНДАРНІ ПЕРІОДИ (05.12.2026, рішення власника: «до неділі вечора тижневі, а з понеділка нові; … кожного 1 числа») ──
  // 19a. межі періодів — чисті функції ключа дня (локальні дні Києва; полудень → перехід часу не зсуває день)
  const pr = await p.evaluate(() => {
    const W = d => dtPeriodStart("w", d) + ".." + dtPeriodEnd("w", d), M = d => dtPeriodStart("m", d) + ".." + dtPeriodEnd("m", d) + "/" + dtPeriodLen("m", d);
    return { w: ["2026-12-05", "2026-12-06", "2026-12-07", "2026-12-31", "2027-01-03"].map(W),
      dst: ["2026-03-25", "2026-03-29", "2026-03-30", "2026-10-22", "2026-10-25", "2026-10-26", "2027-03-28", "2027-10-31"].map(W),
      wl: ["2026-03-29", "2026-10-25", "2026-12-31"].map(d => dtPeriodLen("w", d)),
      m: ["2026-12-05", "2026-12-31", "2027-01-01", "2027-02-10", "2028-02-10", "2026-04-15", "2026-11-30", "2100-02-01", "2027-10-31"].map(M),
      d: [dtPeriodStart("d", "2026-12-05"), dtPeriodEnd("d", "2026-12-05"), dtPeriodLen("d", "2026-12-05")],
      api: [DT.len("w"), DT.len("m"), DT.len("m", "2027-02-10"), DT.len("d")] }; });
  t("тиждень пн..нд: сб 05.12 і нд 06.12 → 30.11..06.12; пн 07.12 → 07..13.12; чт 31.12 і нд 03.01 → 28.12..03.01 (через рік)",
    J(pr.w) === J(["2026-11-30..2026-12-06", "2026-11-30..2026-12-06", "2026-12-07..2026-12-13", "2026-12-28..2027-01-03", "2026-12-28..2027-01-03"]), J(pr.w));
  t("тижні переходу часу (Київ, кінець березня / жовтня): неділя переходу — кінець свого тижня, 7 днів",
    J(pr.dst) === J(["2026-03-23..2026-03-29", "2026-03-23..2026-03-29", "2026-03-30..2026-04-05", "2026-10-19..2026-10-25", "2026-10-19..2026-10-25",
      "2026-10-26..2026-11-01", "2027-03-22..2027-03-28", "2027-10-25..2027-10-31"]) && J(pr.wl) === "[7,7,7]", J([pr.dst, pr.wl]));
  t("місяць 1..останнє: груд. 31, січ. 31, лют. 2027 — 28, лют. 2028 — 29, квіт./лист. — 30, 2100 — не високосний",
    J(pr.m) === J(["2026-12-01..2026-12-31/31", "2026-12-01..2026-12-31/31", "2027-01-01..2027-01-31/31", "2027-02-01..2027-02-28/28", "2028-02-01..2028-02-29/29",
      "2026-04-01..2026-04-30/30", "2026-11-01..2026-11-30/30", "2100-02-01..2100-02-28/28", "2027-10-01..2027-10-31/31"]), J(pr.m));
  t("денне — доба; DT.len(slot, день?) — довжина календарного періоду", J(pr.d) === J(["2026-12-05", "2026-12-05", 1]) && J(pr.api) === "[7,31,28,1]", J([pr.d, pr.api]));

  // 19b. неповний період: N = dtNice(base × днів до кінця РАЗОМ із сьогодні / довжина), ≥ нижньої межі слота × ту саму частку, ≤ base
  const pn = await p.evaluate(() => [
    dtPartN("w", "phr", 140, "2026-12-05", "2026-12-06"),   // сб: 2/7 → 40
    dtPartN("w", "phr", 140, "2026-12-07", "2026-12-13"),   // пн: повний → 140
    dtPartN("w", "phr", 140, "2026-12-06", "2026-12-06"),   // нд: 1/7 → 20
    dtPartN("w", "phr", 60, "2026-12-06", "2026-12-06"),    // 60/7 ≈ 9 (межа 20 × 1/7 → 3)
    dtPartN("w", "lh", 1, "2026-12-05", "2026-12-06"),      // cap 1 (< межі 2) → 1, не більше base
    dtPartN("w", "duo", 7, "2026-12-05", "2026-12-06"),     // 2
    dtPartN("m", "phr", 400, "2026-12-05", "2026-12-31"),   // з 5-го: 27/31 → 348 → 350
    dtPartN("m", "phr", 400, "2026-12-01", "2026-12-31"),   // з 1-го — повний → 400
    dtPartN("m", "kc", 290, "2027-02-15", "2027-02-28"),    // лют. 28: 14/28 → 145 → 150
    dtPartN("m", "kc", 290, "2028-02-16", "2028-02-29"),    // лют. 29 (високосний): 14/29 → 140
    dtPartN("m", "gpt", 100, "2026-12-31", "2026-12-31"),   // останнє число: 1/31 → 3 (межа 10 × 1/31 → 1)
    dtPartN("m", "kc", 300, "2026-04-16", "2026-04-30"),    // квіт. 30: 15/30 → 150
    dtPartN("d", "phr", 17, "2026-12-05", "2026-12-05")     // денне — без змін
  ]);
  t("dtPartN: сб 2/7 · пн повний · нд 1/7 · межа слота · cap · місяць з 5-го (27/31) · лют. 28 / 29 · останнє число · квіт. 30 · денне",
    J(pn) === J([40, 140, 20, 9, 1, 2, 350, 400, 150, 140, 3, 150, 17]), J(pn));

  // 19c. dtGen наскрізно (адаптивне base підмінено: тиждень 140, місяць 400; тип — force.t, БЕЗ force.n)
  const gn = await p.evaluate(() => {
    const Q = window.dtQty; window.dtQty = slot => (slot === "w" ? 140 : 400);
    window.__DT_FORCE = { w: { t: "phr" }, m: { t: "phr" } };
    const g = (slot, day, rolled) => { const s = dtGen(slot, { slots: {}, prevD: null }, dtCtx(day), rolled); return [s.from, s.to, s.n]; };
    const r = { sat: g("w", "2026-12-05"), sun: g("w", "2026-12-06"), mon: g("w", "2026-12-07", true), thu: g("w", "2026-12-31", true),
      m5: g("m", "2026-12-05"), m1: g("m", "2027-01-01", true), m31: g("m", "2026-12-31"), feb: g("m", "2027-02-05"), febL: g("m", "2028-02-01", true), mar: g("m", "2027-03-01", true) };
    window.dtQty = Q; delete window.__DT_FORCE;
    return r; });
  t("dtGen тижневе: сб → до нд, 2/7 (40); нд → лише нд (20); пн → повний (140); чт 31.12 → до 03.01, 4/7 (80)",
    J([gn.sat, gn.sun, gn.mon, gn.thu]) === J([["2026-12-05", "2026-12-06", 40], ["2026-12-06", "2026-12-06", 20], ["2026-12-07", "2026-12-13", 140], ["2026-12-31", "2027-01-03", 80]]),
    J([gn.sat, gn.sun, gn.mon, gn.thu]));
  t("dtGen місячне: з 5-го → до 31.12 (350); 1-ше → повний (400); 31.12 → 1/31 (15); лют. 2027 з 5-го → 28.02 (24/28 → 350); лют. 2028 → 29.02; 01.03 → 31.03",
    J([gn.m5, gn.m1, gn.m31, gn.feb, gn.febL, gn.mar]) === J([["2026-12-05", "2026-12-31", 350], ["2027-01-01", "2027-01-31", 400], ["2026-12-31", "2026-12-31", 15],
      ["2027-02-05", "2027-02-28", 350], ["2028-02-01", "2028-02-29", 400], ["2027-03-01", "2027-03-31", 400]]), J([gn.m5, gn.m1, gn.m31, gn.feb, gn.febL, gn.mar]));

  // 19d. північ на межі тижня/місяця в тижні переходу часу (холодний старт у неділю → нд 23:59 → пн 00:00:30)
  const edge = async (sun, sunLate, mon) => {
    await at(sun);
    await p.evaluate(() => { localStorage.removeItem(DT.KEY); window.__DT_FORCE = { d: { t: "phr", n: 999 }, w: { t: "duo", n: 50 }, m: { t: "gpt", n: 99 } }; DT.ensure(); delete window.__DT_FORCE; });
    await at(sunLate);
    const a = await p.evaluate(() => { DT.ensure(); const s = DT.state(); return { today: todayKey(), w: s.slots.w.to, m: s.slots.m.to, ui: dtLeftText("w", DT.view("w")) }; });
    await at(mon);
    const b = await p.evaluate(() => { DT.ensure(); const s = DT.state(); return { today: todayKey(), w: [s.slots.w.from, s.slots.w.to], m: [s.slots.m.from, s.slots.m.to],
      hw: s.hist.filter(h => h.s === "w").map(h => h.st + " " + h.to), hm: s.hist.filter(h => h.s === "m").map(h => h.st + " " + h.to) }; });
    return { a, b };
  };
  const dO = await edge("2026-10-25T12:00:00+02:00", "2026-10-25T23:59:00+02:00", "2026-10-26T00:00:30+02:00");   // 25.10.2026: 25-годинна неділя
  t("кінець жовтня 2026 (перехід на зимовий): нд 25.10 23:59 — тижневе ще до 25.10 «⌛ до 23:59»; пн 00:00:30 — expired, нове 26.10–01.11",
    dO.a.today === "2026-10-25" && dO.a.w === "2026-10-25" && /^ще \d+ хв$/.test(dO.a.ui) && dO.b.today === "2026-10-26"
    && J(dO.b.w) === J(["2026-10-26", "2026-11-01"]) && J(dO.b.hw) === J(["expired 2026-10-25"]) && J(dO.b.m) === J(["2026-10-25", "2026-10-31"]) && !dO.b.hm.length, J(dO));
  const dM = await edge("2027-03-28T12:00:00+03:00", "2027-03-28T23:59:00+03:00", "2027-03-29T00:00:30+03:00");   // 28.03.2027: 23-годинна неділя
  t("кінець березня 2027 (перехід на літній): нд 28.03 23:59 — тижневе до 28.03; пн 29.03 00:00:30 — нове 29.03–04.04, місячне живе до 31.03",
    dM.a.today === "2027-03-28" && dM.a.w === "2027-03-28" && dM.b.today === "2027-03-29" && J(dM.b.w) === J(["2027-03-29", "2027-04-04"])
    && J(dM.b.hw) === J(["expired 2027-03-28"]) && J(dM.b.m) === J(["2027-03-28", "2027-03-31"]) && !dM.b.hm.length, J(dM));
  const dX = await edge("2027-10-31T12:00:00+02:00", "2027-10-31T23:59:00+02:00", "2027-11-01T00:00:30+02:00");   // 31.10.2027: перехід часу + неділя + кінець місяця
  t("31.10.2027 (перехід часу, неділя й останнє число): пн 01.11 00:00:30 — нові тижневе 01–07.11 і місячне 01–30.11",
    dX.a.w === "2027-10-31" && dX.a.m === "2027-10-31" && J(dX.b.w) === J(["2027-11-01", "2027-11-07"]) && J(dX.b.m) === J(["2027-11-01", "2027-11-30"])
    && J(dX.b.hw) === J(["expired 2027-10-31"]) && J(dX.b.hm) === J(["expired 2027-10-31"]), J(dX));

  // 19e. МІГРАЦІЯ живого стану з ковзними вікнами (до деплою календаря) — перше завантаження після деплою
  await at("2026-12-05T12:00:00+02:00");   // субота — як у власника
  const mg = await p.evaluate(() => {
    const MK = [DUO_KEY, GPT_KEY, EXPR_XP_KEY], keep = MK.map(k => localStorage.getItem(k)), T = todayKey(), out = {};
    const put = slots => localStorage.setItem(DT.KEY, JSON.stringify({ v: 2, day: T, prevD: null, hist: [], tot: { d: 0, w: 0, m: 0 }, dn: {}, slots }));
    const D = { t: "phr", n: 999, from: T, to: T, b0: 0, done: null };
    saveDuoSessions({}); localStorage.setItem(GPT_KEY, "{}"); saveExprXpLog({});
    // (1) завдання власника: з'явились сьогодні (сб) з вікнами 05–11.12 і 05.12–03.01, не виконані
    put({ d: D, w: { t: "duo", n: 10, from: T, to: "2026-12-11", b0: 0, done: null }, m: { t: "gpt", n: 31, from: T, to: "2027-01-03", b0: 0, done: null } });
    DT.ensure(); let s = DT.state(); out.a = { w: s.slots.w, m: s.slots.m, hist: s.hist.length, ui: [dtLeftText("w", DT.view("w")), dtLeftText("m", DT.view("m"))] };
    const raw = localStorage.getItem(DT.KEY); DT.ensure(); DT.ensure(); renderThermo(); DT.view(); out.idem = raw === localStorage.getItem(DT.KEY);
    // (2) прогрес уже ≥ нового N (4 уроки, N 10 → 3) → ✓ сьогодні звичайною перевіркою
    const o = {}; o[T] = 4; saveDuoSessions(o);
    put({ d: D, w: { t: "duo", n: 10, from: T, to: "2026-12-11", b0: 0, done: null }, m: { t: "gpt", n: 31, from: T, to: "2027-01-03", b0: 0, done: null } });
    DT.ensure(); out.b = { w: DT.state().slots.w, st: DT.stats() };
    // (3) виконані: сьогодні (тижневе, прогрес 11 − b0 1 ≥ 10) і в минулий день (місячне з 01.12, ✓ 03.12) — ✓, N, b0 ті самі; лише to
    o[T] = 11; saveDuoSessions(o);
    put({ d: D, w: { t: "duo", n: 10, from: T, to: "2026-12-11", b0: 1, done: T }, m: { t: "gpt", n: 31, from: "2026-12-01", to: "2026-12-30", b0: 0, done: "2026-12-03" } });
    DT.ensure(); s = DT.state(); out.c = { w: s.slots.w, m: s.slots.m, st: DT.stats() };
    const raw3 = localStorage.getItem(DT.KEY); DT.ensure(); out.idem3 = raw3 === localStorage.getItem(DT.KEY);
    saveDuoSessions({});
    // (4) старіші вікна: тижневе з чт 03.12 (до 09.12) → до 06.12, N × 4/7; місячне з 28.11 (до 27.12) → 30.11 — уже минуло:
    //     закривається ТОГО Ж дня (expired, стан сьогоднішній), нове місячне — сьогодні до 31.12
    put({ d: D, w: { t: "duo", n: 7, from: "2026-12-03", to: "2026-12-09", b0: 0, done: null }, m: { t: "gpt", n: 20, from: "2026-11-28", to: "2026-12-27", b0: 0, done: null } });
    window.__DT_FORCE = { m: { t: "kc", n: 60 } }; DT.ensure(); delete window.__DT_FORCE;
    s = DT.state(); out.d = { w: s.slots.w, m: s.slots.m, hm: s.hist.filter(h => h.s === "m") };
    // (5) календарний стан (пн..нд, 1..останнє) — не чіпається; тижневе з пн 30.11 — повний N лишається
    put({ d: D, w: { t: "duo", n: 9, from: "2026-11-30", to: "2026-12-06", b0: 0, done: null }, m: { t: "gpt", n: 31, from: "2026-12-01", to: "2026-12-31", b0: 0, done: null } });
    const raw5 = localStorage.getItem(DT.KEY); DT.ensure(); out.e = raw5 === localStorage.getItem(DT.KEY);
    MK.forEach((k, i) => { if (keep[i] === null) localStorage.removeItem(k); else localStorage.setItem(k, keep[i]); });
    return out; });
  t("міграція (сб): тижневе 05–11.12 → до 06.12, N 10 → 3 (2/7); місячне 05.12–03.01 → до 31.12, N 31 → 25 (27/31); історія не чіпається",
    mg.a.w.to === "2026-12-06" && mg.a.w.n === 3 && mg.a.w.from === "2026-12-05" && mg.a.m.to === "2026-12-31" && mg.a.m.n === 25 && mg.a.hist === 0, J(mg.a));
  t("після міграції UI (сб): тижневе — до кінця неділі (1 дн. / год), місячне — 26 дн.", /^ще (1 дн\.|\d+ год)/.test(mg.a.ui[0]) && /^ще 2[56] дн\.$/.test(mg.a.ui[1]), J(mg.a.ui));
  t("міграція ідемпотентна: ensure ×2 + renderThermo + view — стан байт у байт", mg.idem);
  t("міграція: прогрес 4 ≥ нового N 3 → ✓ сьогодні звичайною перевіркою, тижневих 1", mg.b.w.n === 3 && mg.b.w.done === "2026-12-05" && mg.b.st.w === 1, J(mg.b));
  t("міграція виконаних: ✓ сьогодні і ✓ 03.12 лишаються, N і b0 ті самі, to → 06.12 / 31.12; ідемпотентно",
    mg.c.w.done === "2026-12-05" && mg.c.w.n === 10 && mg.c.w.b0 === 1 && mg.c.w.to === "2026-12-06" && mg.c.m.done === "2026-12-03" && mg.c.m.n === 31
    && mg.c.m.to === "2026-12-31" && mg.c.st.w === 1 && mg.c.st.m === 1 && mg.idem3, J(mg.c));
  t("міграція старіших вікон: тижневе з чт 03.12 → до 06.12, N 7 → 4 (4/7); місячне з 28.11 → 30.11 (N 20 → 2, 3/30) — expired того ж дня, нове місячне 05–31.12",
    mg.d.w.to === "2026-12-06" && mg.d.w.n === 4 && mg.d.w.from === "2026-12-03" && mg.d.hm.length === 1 && mg.d.hm[0].st === "expired" && mg.d.hm[0].to === "2026-11-30"
    && mg.d.hm[0].n === 2 && mg.d.m.from === "2026-12-05" && mg.d.m.to === "2026-12-31" && mg.d.m.t === "kc", J(mg.d));
  t("календарний стан міграція не чіпає (тижневе пн 30.11–нд 06.12 з повним N)", mg.e);
  // (6) перше завантаження після деплою — у понеділок 07.12: стан суботи з ковзними вікнами
  const mgMon = async duo56 => {
    await at("2026-12-05T12:00:00+02:00");
    await p.evaluate(duo56 => { const T = todayKey(), o = {}; o["2026-12-05"] = duo56[0]; o["2026-12-06"] = duo56[1]; saveDuoSessions(o);
      localStorage.setItem(DT.KEY, JSON.stringify({ v: 2, day: T, prevD: null, hist: [], tot: { d: 0, w: 0, m: 0 }, dn: {},
        slots: { d: { t: "phr", n: 999, from: T, to: T, b0: 0, done: null }, w: { t: "duo", n: 10, from: T, to: "2026-12-11", b0: 0, done: null },
          m: { t: "gpt", n: 31, from: T, to: "2027-01-03", b0: 0, done: null } } })); }, duo56);
    await at("2026-12-07T09:00:00+02:00");
    return p.evaluate(() => { window.__DT_FORCE = { w: { t: "phr", n: 100 } }; DT.ensure(); delete window.__DT_FORCE; const s = DT.state();
      const r = { hw: s.hist.filter(h => h.s === "w"), w: s.slots.w, m: s.slots.m, st: DT.stats() }; saveDuoSessions({}); return r; });
  };
  const mm1 = await mgMon([1, 2]);
  t("міграція в пн 07.12: тижневе 05–06.12 (N → 3), 1 + 2 уроки → done 06.12 (у день перетину), нове тижневе 07–13.12",
    mm1.hw.length === 1 && mm1.hw[0].st === "done" && mm1.hw[0].done === "2026-12-06" && mm1.hw[0].n === 3 && mm1.hw[0].to === "2026-12-06"
    && mm1.w.from === "2026-12-07" && mm1.w.to === "2026-12-13" && mm1.m.to === "2026-12-31" && mm1.m.n === 25 && mm1.st.w === 1, J(mm1));
  const mm2 = await mgMon([0, 1]);
  t("міграція в пн 07.12 без досягнення: тижневе 05–06.12 → expired (не рахується), нове тижневе 07–13.12",
    mm2.hw.length === 1 && mm2.hw[0].st === "expired" && mm2.hw[0].to === "2026-12-06" && mm2.w.from === "2026-12-07" && mm2.w.to === "2026-12-13" && mm2.st.w === 0, J(mm2));

  // 19f. рядок «скільки лишилось» (UI, 05.12.2026): зворотний відлік до місцевої півночі після to — дні / дні+год / год+хв / хв; ✓ — «✓ виконано»
  const lt = await p.evaluate(() => {
    const v = (to, ok) => ({ ok: !!ok, to });
    const T = s => new Date(s).getTime();
    return [dtLeftText("d", v("2026-12-05"), T("2026-12-05T17:48:00+02:00")),   // 6 год 12 хв
      dtLeftText("d", v("2026-12-05", true), T("2026-12-05T17:48:00+02:00")),
      dtLeftText("d", v("2026-12-05"), T("2026-12-05T23:35:00+02:00")),         // 25 хв
      dtLeftText("d", v("2026-12-05"), T("2026-12-05T23:59:30+02:00")),         // < 1 хв → 1 хв
      dtLeftText("d", v("2026-12-05"), T("2026-12-05T18:00:00+02:00")),         // рівно 6 год
      dtLeftText("w", v("2026-12-06"), T("2026-12-05T17:48:00+02:00")),         // сб → нд: 1 дн. 6 год
      dtLeftText("w", v("2026-12-06"), T("2026-12-06T09:00:00+02:00")),         // нд: 15 год
      dtLeftText("w", v("2026-12-13"), T("2026-12-07T00:00:30+02:00")),         // пн 00:00:30: 6 дн. 23 год 59,5 хв → хвилини вгору → 7 дн.
      dtLeftText("m", v("2026-12-31"), T("2026-12-05T17:48:00+02:00")),         // 26 дн.
      dtLeftText("m", v("2027-01-31", true), T("2027-01-02T10:00:00+02:00")),
      dtLeftText("w", v("2026-10-25"), T("2026-10-25T12:00:00+03:00"))];        // день переходу на зимовий (25 год): 13 год
  });
  t("відлік (одна одиниця, униз): 6 год · ✓ · 25 хв · 1 хв · 6 год · 1 дн. · 15 год · 7 дн. · 26 дн. · ✓ · день переходу часу 13 год",
    J(lt) === J(["ще 6 год", "✓ виконано", "ще 25 хв", "ще 1 хв", "ще 6 год", "ще 1 дн.", "ще 15 год", "ще 7 дн.", "ще 26 дн.", "✓ виконано", "ще 13 год"]), J(lt));

  console.log(bad.length ? "❌ ПРОВАЛЕНО:\n  " + bad.join("\n  ") : "✅ " + ok.length + " перевірок пройдено");
  console.log(errs.length ? "❌ помилки консолі:\n  " + errs.join("\n  ") : "✅ 0 помилок консолі");
  await b.close();
  process.exit(bad.length || errs.length ? 1 : 0);
})();
