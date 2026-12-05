// Тест «📜 Завдання дня» (spec v3 + v3.1: один поріг N, без нагороди, авто-✓; ✓ довгого висить до кінця терміну) + «🎛 Регулятори походу» (05.12.2026) — лише рушій (UI ще немає): window.DT / window.QT.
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
    api: Object.keys(DT).sort(), st: DT.stats() }; });
  t("при завантаженні згенеровано 3 слоти на сьогодні (стан v2)", g0.v === 2 && g0.day === "2026-12-05" && g0.today === "2026-12-05" && g0.types.every(Boolean), J(g0.types));
  t("типи в трьох слотах не повторюються", new Set(g0.types).size === 3, J(g0.types));
  t("терміни: денне = доба, тижневе 7 днів, місячне 30", g0.d.to === "2026-12-05" && g0.w.to === "2026-12-11" && g0.m.to === "2027-01-03", g0.w.to + " " + g0.m.to);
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
  t("тижневе: b0 = заняття до появи завдання (2 уроки Duolingo), ще 6 дн.; місячне — ще 29", setup.s.w.b0 === 2 && setup.s.w.t === "duo" && setup.v.w.daysLeft === 6 && setup.v.m.daysLeft === 29, J(setup.s.w));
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

  // ── 7. північ (Київ): денне ✓ — в історію (заморожене), нове денне; ✓ ТИЖНЕВЕ висить до кінця терміну (v3.1) ──
  await at("2026-12-06T00:30:00+02:00");
  const r1 = await p.evaluate(() => { const utc = new Date().getUTCDate();
    DT.ensure(); const s = DT.state(); return { utc, today: todayKey(), s, st: DT.stats(), by: DT.byDay(), vw: DT.view("w") }; });
  const hd = r1.s.hist.find(h => h.s === "d"), hw = r1.s.hist.find(h => h.s === "w");
  t("00:30 Києва (UTC ще 5-те) — новий день 2026-12-06", r1.utc === 5 && r1.today === "2026-12-06" && r1.s.day === "2026-12-06", r1.today);
  t("денне 05.12 → історія done (05.12), нове денне з 06.12", hd && hd.st === "done" && hd.done === "2026-12-05" && hd.p === 10 && r1.s.slots.d.from === "2026-12-06" && !r1.s.slots.d.done, J(hd));
  t("v3.1: виконане тижневе (05–11.12) лишається ✓ у слоті, в історію не йде, нового тижневого нема",
    !hw && r1.s.slots.w.t === "duo" && r1.s.slots.w.from === "2026-12-05" && r1.s.slots.w.to === "2026-12-11" && r1.s.slots.w.done === "2026-12-05"
    && r1.vw.ok && r1.vw.done === "2026-12-05" && r1.vw.daysLeft === 5, J([r1.s.slots.w, r1.vw]));
  t("невиконане місячне живе далі (з 05.12 до 03.01)", r1.s.slots.m.from === "2026-12-05" && r1.s.slots.m.t === "gpt" && !r1.s.slots.m.done, J(r1.s.slots.m));
  t("нове денне — не вчорашній тип і не типи інших слотів (✓ тижневе теж займає свій тип)", !["phr", "duo", "gpt"].includes(r1.s.slots.d.t), r1.s.slots.d.t);
  t("лічильники: закриті tot {d1}, живе ✓ тижневе — в stats (w1, усього 2), byDay {05.12: 2}, сьогодні 0",
    J(r1.s.tot) === J({ d: 1, w: 0, m: 0 }) && J(r1.st) === J({ d: 1, w: 1, m: 0, total: 2, today: 0 }) && J(r1.by) === J({ "2026-12-05": 2 }), J([r1.s.tot, r1.st, r1.by]));
  const fz = await p.evaluate(() => { const l = loadExprXpLog(); l["2026-12-05"] = { r: 0, k: 0 }; saveExprXpLog(l); const o = loadDuoSessions(); o["2026-12-05"] = 0; saveDuoSessions(o);
    const a = localStorage.getItem(DT.KEY); renderThermo(); DT.ensure(); return { same: a === localStorage.getItem(DT.KEY), st: DT.stats(), w: DT.view("w").ok }; });
  t("виконане вчора заморожене: журнали 05.12 обнулено — ✓ тижневе на місці, лічильники ті самі", fz.same && fz.w && fz.st.total === 2, J(fz));

  // ── 7b. v3.1: ✓ тижневе висить — дні 3…7 терміну (07–11.12) ✓ і рахується РАЗ; день 8 (12.12) — нове тижневе ──
  // По дорозі (10.12) — місячне «10 GPT»: 4 + 3 + 3 → ✓ 10.12; воно теж висить до кінця свого терміну (03.01).
  const gptD = (d, n) => p.evaluate(([d, n]) => { const o = loadGptRequests(); o[d] = n; localStorage.setItem(GPT_KEY, JSON.stringify(o)); }, [d, n]);
  const hang = [];
  const wDay = () => p.evaluate(() => { DT.ensure(); const s = DT.state(), v = DT.view("w");
    return { d: todayKey(), ok: v.ok, done: v.done, from: v.from, left: v.daysLeft, st: DT.stats(), hw: s.hist.filter(h => h.s === "w").length }; });
  for (const d of ["07", "08", "09"]) { await at(`2026-12-${d}T09:00:00+02:00`); hang.push(await wDay()); }
  await at("2026-12-10T12:00:00+02:00");
  await gptD("2026-12-07", 3); await gptD("2026-12-10", 3);   // 4 + 3 + 3 = 10
  const m1 = await p.evaluate(() => { renderThermo(); return { v: DT.view("m"), st: DT.stats() }; });
  t("місячне «10 GPT»: 4 + 3 + 3 → ✓ 10.12, те саме завдання з 05.12", m1.v.ok && m1.v.done === "2026-12-10" && m1.v.from === "2026-12-05" && m1.st.m === 1, J(m1));
  hang.push(await wDay());
  await at("2026-12-11T09:00:00+02:00");
  await gptD("2026-12-11", 2);   // робота після ✓ — не домальовується (ні в слот, ні в історію)
  hang.push(await wDay());
  t("тижневе ✓ 05.12 видно як ✓ у дні 3…7 (07–11.12): той самий from, ⌛ 4…0 дн., в історії нема",
    hang.length === 5 && hang.every((h, i) => h.ok && h.done === "2026-12-05" && h.from === "2026-12-05" && h.left === 4 - i && h.hw === 0), J(hang));
  t("…і рахується РАЗ: тижневих 1 щодня, сьогодні (не день ✓) — 0 від нього", hang.every(h => h.st.w === 1) && hang.slice(0, 3).every(h => h.st.today === 0), J(hang.map(h => h.st)));
  const m3 = await p.evaluate(() => { DT.ensure(); const s = DT.state(); return { m: s.slots.m, v: DT.view("m"), hm: s.hist.filter(h => h.s === "m"), st: DT.stats(), by: DT.byDay() }; });
  t("11.12: v3.1 — виконане місячне ✓ лишається (05.12–03.01, done 10.12), прогрес заморожено на 10, в історії нема",
    m3.hm.length === 0 && m3.m.from === "2026-12-05" && m3.m.done === "2026-12-10" && m3.v.ok && m3.v.p === 10 && m3.v.daysLeft === 23, J(m3));
  t("лічильники: місячних 1, byDay[10.12] = 1 (денні 06–10.12 не виконані)", m3.st.m === 1 && m3.by["2026-12-10"] === 1 && m3.st.d === 1, J([m3.st, m3.by]));
  await at("2026-12-12T08:00:00+02:00");
  const w8 = await p.evaluate(() => { window.__DT_FORCE = { w: { t: "know", n: 10 } }; DT.ensure(); delete window.__DT_FORCE;
    const s = DT.state(); return { w: s.slots.w, hw: s.hist.filter(h => h.s === "w"), st: DT.stats(), by: DT.byDay() }; });
  t("день 8 (12.12): тижневе 05–11.12 → історія done (05.12) РАЗ, нове тижневе з 12.12 до 18.12",
    w8.hw.length === 1 && w8.hw[0].st === "done" && w8.hw[0].done === "2026-12-05" && w8.hw[0].to === "2026-12-11" && w8.w.from === "2026-12-12" && w8.w.to === "2026-12-18" && !w8.w.done, J(w8));
  t("після закриття — без подвоєння: тижневих 1, byDay[05.12] = 2", w8.st.w === 1 && w8.by["2026-12-05"] === 2, J([w8.st, w8.by]));

  // ── 8. «−» посеред терміну: ✓ довгого в день 3 його терміну знімається тим самим днем; наступного дня — заморожене ──
  const mid = await p.evaluate(() => {
    const keep = localStorage.getItem(DT.KEY), g = localStorage.getItem(GPT_KEY), T = todayKey();
    const st = DT.state(); st.slots.w = { t: "gpt", n: 3, from: dtAddDays(T, -2), to: dtAddDays(T, 4), b0: 0, done: null };   // тижневе з 10.12
    if (st.slots.d && st.slots.d.t === "gpt") st.slots.d.t = "phr";
    if (st.slots.m && st.slots.m.t === "gpt") st.slots.m.t = "duo";
    localStorage.setItem(DT.KEY, JSON.stringify(st));
    const o = {}; o[dtAddDays(T, -1)] = 1; localStorage.setItem(GPT_KEY, JSON.stringify(o));   // 11.12 — 1 запит
    const w0 = DT.stats().w;
    countGptRequest(); countGptRequest(); const a = DT.view("w"), sa = DT.stats().w;     // 1 + 2 = 3 → ✓ сьогодні (день 3)
    uncountGptRequest(); const b = DT.view("w"), sb = DT.stats().w;                      // 2 < 3 → знову не виконане
    countGptRequest(); const c = DT.view("w"), sc = DT.stats().w;
    return { w0, a: [a.ok, a.done, a.p], sa, b: [b.ok, b.done, b.p], sb, c: [c.ok, c.done], sc, keep, g };
  });
  t("тижневе в день 3 терміну: 1 + 2 запити → ✓ сьогодні (+1)", mid.a[0] && mid.a[1] === "2026-12-12" && mid.a[2] === 3 && mid.sa === mid.w0 + 1, J(mid));
  t("«−» того ж дня → ✓ знято (2/3), лічильник назад; знову «+» → ✓, рахується раз", !mid.b[0] && mid.b[1] === null && mid.sb === mid.w0 && mid.c[0] && mid.sc === mid.w0 + 1, J(mid));
  await at("2026-12-13T08:00:00+02:00");
  const mid2 = await p.evaluate(() => { DT.ensure(); const o = loadGptRequests(); o["2026-12-12"] = 0; localStorage.setItem(GPT_KEY, JSON.stringify(o)); renderThermo();
    const v = DT.view("w"); return { ok: v.ok, done: v.done, from: v.from, w: DT.stats().w }; });
  t("наступного дня ✓ заморожене: журнал дня ✓ обнулено — тижневе й далі ✓ (висить до 16.12)", mid2.ok && mid2.done === "2026-12-12" && mid2.from === "2026-12-10", J(mid2));
  await p.evaluate(([keep, g]) => { localStorage.setItem(DT.KEY, keep); localStorage.setItem(GPT_KEY, g); }, [mid.keep, mid.g]);

  // ── 9. прострочене: тижневе 12–18.12 не виконане → expired 19.12, нове з 19.12 ──
  await at("2026-12-18T20:00:00+02:00");
  const e0 = await p.evaluate(() => { DT.ensure(); return DT.view("w"); });
  t("останній день терміну (18.12): тижневе ще те саме, ⌛ 0 дн.", e0.from === "2026-12-12" && e0.daysLeft === 0 && !e0.ok, J(e0));
  await at("2026-12-19T08:00:00+02:00");
  const e1 = await p.evaluate(() => { DT.ensure(); const s = DT.state(); return { hw: s.hist.filter(h => h.s === "w"), w: s.slots.w, hd: s.hist.filter(h => h.s === "d"), st: DT.stats() }; });
  const lastW = e1.hw[e1.hw.length - 1];
  t("тижневе 12–18.12 → expired, нове тижневе з 19.12", lastW && lastW.st === "expired" && lastW.from === "2026-12-12" && !lastW.done && e1.w.from === "2026-12-19", J(lastW));
  t("пропущені денні — expired; прострочені не рахуються у виконаних", e1.hd.filter(h => h.st === "expired").length >= 2 && J(e1.st) === J({ d: 1, w: 1, m: 1, total: 3, today: 0 }), J(e1.st));

  // ── 9b. ✓ місячне висить до 03.01 (останній день), 04.01 → історія done РАЗ, нове місячне ──
  await at("2027-01-03T21:00:00+02:00");
  const mh = await p.evaluate(() => { DT.ensure(); return { v: DT.view("m"), st: DT.stats() }; });
  t("03.01 (день 30): місячне ✓ 10.12 ще висить, ⌛ 0 дн., місячних 1", mh.v.ok && mh.v.from === "2026-12-05" && mh.v.done === "2026-12-10" && mh.v.daysLeft === 0 && mh.st.m === 1, J(mh));
  await at("2027-01-04T08:00:00+02:00");
  const mn8 = await p.evaluate(() => { DT.ensure(); const s = DT.state(); return { m: s.slots.m, hm: s.hist.filter(h => h.s === "m"), st: DT.stats(), by: DT.byDay() }; });
  t("04.01: місячне → історія done (10.12, p 10) РАЗ, нове місячне з 04.01 до 02.02",
    mn8.hm.length === 1 && mn8.hm[0].st === "done" && mn8.hm[0].done === "2026-12-10" && mn8.hm[0].p === 10 && mn8.m.from === "2027-01-04" && mn8.m.to === "2027-02-02" && !mn8.m.done, J(mn8));
  t("без подвоєння після закриття: місячних 1, byDay[10.12] = 1, усього 3", mn8.st.m === 1 && mn8.by["2026-12-10"] === 1 && mn8.st.total === 3, J([mn8.st, mn8.by]));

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
  t("тижневе з перетином учора — ✓ 02.02 і висить (02–08.02), не в історії", !mn.hw && mn.w.from === "2027-02-02" && mn.w.done === "2027-02-02" && mn.w.to === "2027-02-08", J([mn.hw, mn.w]));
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
  t("20 боїв — усе ще «мало даних», спільний пул", f.f1.low && f.f1.pooled && f.f1.total === 20, J(f.f1));
  t("400 боїв: беруться останні 300, syn:1 пропущено; категорії окремо", !f.f2.low && f.f2.total === 300 && !f.f2.pooled && f.f2.count.N === 75 && f.f2.count.K === 75, J(f.f2.count));
  t("точність за категоріями: нові < «Вивчаю» < «Знаю», є ±", f.f2.acc.N < f.f2.acc.L && f.f2.acc.L < f.f2.acc.K && f.f2.ci > 0 && f.f2.pct > 50 && f.f2.pct < 90, J([f.f2.acc, f.f2.pct, f.f2.ci]));
  t("більше нових — нижчий прогноз", f.f2b.pct < f.f2.pct, f.f2b.pct + " < " + f.f2.pct);
  t("за похід: M (монстри + фрази) і ≈ фраз", f.f2.perQuest && f.f2.perQuest.M === 403 && f.f2.perQuest.phrases > 0, J(f.f2.perQuest));
  t("старі записи з числовим st — «без категорії», спільний пул", f.f3.count.U === 100 && f.f3.pooled && f.f3.count.N === 0, J(f.f3.count));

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
  // v3.1: нове тижневе з'являється лише після кінця терміну — тож тижневе тут «доживає» останній день (to = сьогодні).
  const lastDay = () => p.evaluate(() => { const st = DT.state(), T = todayKey(); st.slots.w.from = dtAddDays(T, -6); st.slots.w.to = T; localStorage.setItem(DT.KEY, JSON.stringify(st)); });
  await at("2027-03-10T20:00:00+02:00");
  await p.evaluate(() => { localStorage.removeItem(DT.KEY); window.__DT_FORCE = { d: { t: "kc", n: 5 }, w: { t: "gpt", n: 2 }, m: { t: "know", n: 30 } };
    DT.ensure(); delete window.__DT_FORCE; });
  await lastDay();   // тижневе 04–10.03
  await p.evaluate(() => { countGptRequest(); countGptRequest(); });   // тижневе ✓ 10.03 в останній день терміну
  await at("2027-03-11T08:00:00+02:00");
  const sk1 = await p.evaluate(() => { window.__DT_FORCE = { w: { t: "phr", n: 40 }, d: { t: "gpt", n: 2 } };
    openExpr(); for (let i = 0; i < 25; i++) awardExprXp("r"); closeExpr(); delete window.__DT_FORCE;
    const s = DT.state(); return { w: s.slots.w, p: DT.view("w").p, hw: s.hist.filter(h => h.s === "w").pop() }; });
  t("застаріла вкладка, 11.03: колода 25 фраз — нове тижневе «фрази» з 11.03, b0 0, прогрес 25 (як після reload)",
    sk1.w.t === "phr" && sk1.w.from === "2027-03-11" && sk1.w.b0 === 0 && sk1.p === 25 && sk1.hw.st === "done" && sk1.hw.done === "2027-03-10", J(sk1));
  await lastDay();   // тижневе «фрази» 05–11.03
  await p.evaluate(() => { openExpr(); for (let i = 0; i < 15; i++) awardExprXp("r"); closeExpr(); });   // 40/40 → ✓ 11.03
  await at("2027-03-12T08:00:00+02:00");
  const sk2 = await p.evaluate(() => { window.__DT_FORCE = { w: { t: "duo", n: 40 }, d: { t: "gpt", n: 2 } }; addDuoSession(); delete window.__DT_FORCE;
    const s = DT.state(); return { w: s.slots.w, p: DT.view("w").p, hw: s.hist.filter(h => h.s === "w").pop() }; });
  t("застаріла вкладка, 12.03: перший «+ Duolingo» — нове тижневе з 12.03, b0 0, прогрес 1",
    sk2.w.t === "duo" && sk2.w.from === "2027-03-12" && sk2.w.b0 === 0 && sk2.p === 1 && sk2.hw.done === "2027-03-11", J(sk2));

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

  // 18c. M — медіана за останні 10 походів, навіть коли вікно точності (300 боїв) заповнили кілька довгих свіжих
  const md = await p.evaluate(() => { const keep = localStorage.getItem("oxford_quest_log_v1"), out = [];
    for (const lens of [[15, 15, 15, 15, 15, 15, 70, 70, 70, 70], [20, 20, 20, 20, 20, 100, 20, 100, 20, 100]]) {
      localStorage.setItem("oxford_quest_log_v1", JSON.stringify(lens.map((n, q) => ({ ts: q + 1, phr: 0,
        monsters: Array.from({ length: n }, () => ({ w: "a", dir: "ua-en", ok: true, st: "learn" })) }))));
      const f = QT.forecast(null, { n: 4, k: 6 }); out.push({ M: f.perQuest && f.perQuest.M, total: f.total, L: f.count.L });
    }
    if (keep === null) localStorage.removeItem("oxford_quest_log_v1"); else localStorage.setItem("oxford_quest_log_v1", keep);
    return out; });
  t("M за 10 походів: 6×15 + 4×70 → 15 (не 70); 20…100 → 20; вікно точності — як було, 300 боїв",
    md[0].M === 15 && md[0].total === 300 && md[0].L === 300 && md[1].M === 20 && md[1].total === 300, J(md));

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



  console.log(bad.length ? "❌ ПРОВАЛЕНО:\n  " + bad.join("\n  ") : "✅ " + ok.length + " перевірок пройдено");
  console.log(errs.length ? "❌ помилки консолі:\n  " + errs.join("\n  ") : "✅ 0 помилок консолі");
  await b.close();
  process.exit(bad.length || errs.length ? 1 : 0);
})();
