// Розкладка меню (крок 2 редизайну, 05.12.2026 — макет AC): кожна кнопка / режим меню ДОСЯЖНА (видима, не перекрита, за потреби —
// через шухляду «🧰 Усі режими») і відкриває ТЕ САМЕ, що на main 6abb436 (еталон EXPECT нижче зібрано з main цим самим тестом:
// `node test-layout.js --collect` у копії main). Плюс: шухляда — Пробіл / Esc / ✕ / кнопка доку; гарячі клавіші меню
// (Enter, Ctrl+Enter, Shift, Tab); «📈 Прогрес по днях» — у меню завжди, ⤢ на весь екран; без горизонтального гортання
// й без накладань панелей на 1920×1080, 1920×912 (без гортання сторінки), 1366×768 і 390; 0 помилок консолі.
// Запуск: PW_CORE=$(dirname $(node -e 'console.log(require.resolve("playwright"))')) node test-layout.js
const fs = require("fs"), path = require("path");
const PAGE = "file://" + path.join(__dirname, "index.html") + "?noresume";
const COLLECT = process.argv.includes("--collect");
function chromium(){ for (const t of [process.env.PW_CORE,"playwright-core"].filter(Boolean)) { try { return require(t).chromium; } catch(e){} }
  console.log("⚠️  npm i playwright-core"); process.exit(2); }
function exe(){ const d=fs.readdirSync("/opt/pw-browsers").find(x=>/^chromium-\d/.test(x));
  if(!d){console.log("⚠️  немає Chromium");process.exit(2);} return "/opt/pw-browsers/"+d+"/chrome-linux/chrome"; }

// Реалістичний профіль (≈6 тижнів гри) — той самий, що в test-daily-ui.js; виконується в сторінці.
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
    if (i % 9 === 4) continue;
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
  const W0 = D(2), M0 = dtPeriodStart("m", T);   // календар: тижневе з'явилось у чт, місячне — з 1-го
  localStorage.setItem(DT.KEY, JSON.stringify({ v: 2, day: T, prevD: "gpt", hist: [], tot: { d: 31, w: 4, m: 1 }, dn: {},
    slots: { d: { t: "phr", n: 10, from: T, to: T, b0: 0, done: T }, w: { t: "know", n: 10, from: W0, to: dtPeriodEnd("w", W0), b0: 0, done: null },
      m: { t: "duo", n: 20, from: M0, to: dtPeriodEnd("m", M0), b0: 0, done: null } } }));
}
// Заглушки зовнішніх дій: нові вкладки, вибір файлу, збереження копії — лише лічимо
const STUBS = `
  window.__sig = { open: [], file: 0, save: 0, dl: 0 };
  window.open = u => { window.__sig.open.push(String(u)); return null; };
  { const oc = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type === "file") { window.__sig.file++; return; } return oc.call(this); }; }
  { const ac = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.download) { window.__sig.dl++; return; } return ac.call(this); }; }
  window.showSaveFilePicker = async () => { window.__sig.save++; throw new DOMException("скасовано", "AbortError"); };
`;
// Що тиснемо в меню (усе, що було клікабельним у меню на main). Назва → CSS-селектор.
const TARGETS = [
  ["⚔️ Похід", "#quest-btn"], ["🎓 Набір", "#mode-btn"],
  ["🦉 Duolingo", "#duo-btn"], ["🦉 −", "#duo-minus"], ["📚 LingoHut", "#lh-btn"], ["💬 Вирази", "#expr-btn"],
  ["🎵 Пісні", "#songs-btn"], ["🎧+", "#songsess-plus"], ["🎧 −", "#songsess-minus"],
  ["🎬 Кіно", "#movie-btn"], ["🎬 +", "#movie-plus"], ["🎬 −", "#movie-minus"],
  ["🤖 GPT", "#gpt-btn"], ["🤖 +", "#gpt-plus"], ["🤖 −", "#gpt-minus"],
  ["▶ Гра 60 сек", "#start-btn"], ["UA → US", '#game-dirs .gdir[data-dir="ua-en"]'], ["US → UA", '#game-dirs .gdir[data-dir="en-ua"]'],
  ["⇄ По черзі", '#game-dirs .gdir[data-dir="auto"]'],
  ["📖 Def", "#btn-en-def"], ["🔁 Syn", "#btn-en-syn"], ["↔ Ant", "#btn-en-ant"], ["📝 Cloze", "#btn-en-cloze"], ["🔤 Irr", "#btn-en-irr"],
  ["🧰 / 🎯 режими", "#more-toggle"], ["📈 Прогрес по днях", "#progress-btn"], ["💾 Копія", "#backup-btn"], ["📂 Відновити", "#import-btn"],
  ["🧙 Герой (смужка XP)", "#xp-section"], ["✓ Знаю", '.ms-badge[data-cat="known"]'], ["↗ Вивчаю", '.ms-badge[data-cat="learning"]'],
  ["● Нові", '.ms-badge[data-cat="new"]'], ["🏆 Рекорди", "#lb-records-btn"], ["вкладка 📅", '.lb-tab[data-tab="days"]'],
  ["чипс «Тиждень»", '#lb-period-chips .lb-chip:nth-child(2)']
];
// ⚠️ Свідома зміна кроку 2: «📈 Прогрес по днях» тепер у меню ЗАВЖДИ, тож кнопка доку не вмикає панель, а розгортає її на
// весь екран (той самий список). Тому для неї порівнюємо все, крім prog і ls (oxford_progress_open_v1 більше не пишеться).
const DESIGNED = { "📈 Прогрес по днях": { prog: "full", skip: ["ls"] } };
// ── еталон з main 6abb436 (node test-layout.js --collect) ──
// null — на main кнопку сховано станом профілю (немає що скасовувати / 🔒 Кіно) — так само має бути й тут.
// prog не порівнюємо: на main панель прогресу за замовчуванням схована, тепер — завжди в меню (свідома зміна).
const EXPECT = {
  "⚔️ Похід": {"screens":["start-screen","quest-overlay"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_last_game_trans_v1"]},
  "🎓 Набір": {"screens":["start-screen","train-modal"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":[]},
  "🦉 Duolingo": {"screens":["start-screen"],"mode":null,"tab":"period","per":"quests","open":["https://www.duolingo.com/learn"],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_duolingo_v1","oxford_xp_day_v1","oxford_xp_v1"]},
  "🦉 −": {"screens":["start-screen"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_duolingo_v1","oxford_xp_day_v1","oxford_xp_v1"]},
  "📚 LingoHut": {"screens":["start-screen","lh-screen"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":[]},
  "💬 Вирази": {"screens":["start-screen","expr-overlay"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_expr_due_v1","oxford_expr_status_v1"]},
  "🎵 Пісні": {"screens":["start-screen","songs-overlay"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":[]},
  "🎧+": {"screens":["start-screen"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_records_best_v1","oxford_song_sessions_v1","oxford_xp_day_v1","oxford_xp_v1"]},
  "🎧 −": null,
  "🎬 Кіно": {"screens":["start-screen"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":[]},
  "🎬 +": null,
  "🎬 −": null,
  "🤖 GPT": {"screens":["start-screen"],"mode":null,"tab":"period","per":"quests","open":["https://chatgpt.com/"],"file":0,"save":0,"dl":0,"dialogs":0,"ls":[]},
  "🤖 +": {"screens":["start-screen"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_gpt_v1","oxford_xp_day_v1","oxford_xp_v1"]},
  "🤖 −": null,
  "▶ Гра 60 сек": {"screens":["game"],"mode":"ua-en","tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_last_game_trans_v1","oxford_train_sel_v1"]},
  "UA → US": {"screens":["start-screen"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_train_sel_v1"]},
  "US → UA": {"screens":["start-screen"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_train_sel_v1"]},
  "⇄ По черзі": {"screens":["start-screen"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_train_sel_v1"]},
  "📖 Def": {"screens":["game"],"mode":"en-def","tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_last_game_trans_v1"]},
  "🔁 Syn": {"screens":["game"],"mode":"en-syn","tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_last_game_trans_v1"]},
  "↔ Ant": {"screens":["game"],"mode":"en-ant","tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_last_game_trans_v1"]},
  "📝 Cloze": {"screens":["game"],"mode":"en-cloze","tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_last_game_trans_v1"]},
  "🔤 Irr": {"screens":["game"],"mode":"en-irr","tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_last_game_trans_v1"]},
  "🧰 / 🎯 режими": {"screens":["start-screen"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":[]},
  "📈 Прогрес по днях": {"screens":["start-screen"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_progress_open_v1"]},
  "💾 Копія": {"screens":["start-screen"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":1,"dl":0,"dialogs":0,"ls":[]},
  "📂 Відновити": {"screens":["start-screen"],"mode":null,"tab":"period","per":"quests","open":[],"file":1,"save":0,"dl":0,"dialogs":0,"ls":[]},
  "🧙 Герой (смужка XP)": {"screens":["start-screen","hero-overlay"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":[]},
  "✓ Знаю": {"screens":["start-screen","cat-modal"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":[]},
  "↗ Вивчаю": {"screens":["start-screen","cat-modal"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":[]},
  "● Нові": {"screens":["start-screen","cat-modal"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":[]},
  "🏆 Рекорди": {"screens":["start-screen","records-overlay"],"mode":null,"tab":"period","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":[]},
  "вкладка 📅": {"screens":["start-screen"],"mode":null,"tab":"days","per":"quests","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":[]},
  "чипс «Тиждень»": {"screens":["start-screen"],"mode":null,"tab":"period","per":"d7","open":[],"file":0,"save":0,"dl":0,"dialogs":0,"ls":["oxford_lb_period_v1"]}
};

(async () => {
  const b = await chromium().launch({ executablePath: process.env.PW_CHROME || exe(), args: ["--no-sandbox"] });
  const errs = [];
  const watch = (p, tag) => {
    p.on("pageerror", e => errs.push(tag + e.message));
    p.on("console", m => { if (m.type() === "error" && !/ERR_TUNNEL|ERR_PROXY|Failed to load resource/.test(m.text())) errs.push(tag + m.text()); });
    p.on("dialog", d => { p.__dialogs = (p.__dialogs || 0) + 1; d.dismiss().catch(() => {}); });
  };
  const ok = [], bad = []; const t = (n, c, x = "") => (c ? ok : bad).push(n + (x ? " — " + x : ""));
  const J = x => JSON.stringify(x);
  const open = async (w, h, tag) => {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, timezoneId: "Europe/Kyiv" });
    const p = await ctx.newPage(); watch(p, tag);
    await p.addInitScript(STUBS);
    await p.clock.setFixedTime(new Date("2026-12-05T17:48:00+02:00"));
    await p.goto(PAGE + "?tod=night"); await p.waitForTimeout(400);
    await p.evaluate(seedProfile); await p.reload(); await p.waitForTimeout(1100);
    const ls = await p.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)]))));
    const fresh = async () => {
      await p.evaluate(s => { localStorage.clear(); for (const [k, v] of Object.entries(JSON.parse(s))) localStorage.setItem(k, v); }, ls);
      await p.reload(); await p.waitForTimeout(900);
      await p.evaluate(() => { window.__ls0 = Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])); });
      p.__dialogs = 0;
    };
    return { ctx, p, fresh };
  };
  // видимий і не перекритий (центр елемента «влучає» в нього); інакше — один раз через кнопку шухляди / «Інших режимів»
  const reach = async (p, sel) => {
    for (let i = 0; i < 2; i++) {
      const st = await p.evaluate(s => {
        const e = document.querySelector(s); if (!e) return "нема";
        if (!e.getClientRects().length || !e.getBoundingClientRect().width) return "сховано";
        e.scrollIntoView({ block: "center", inline: "center" });
        const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return "поза вікном";
        const hit = document.elementFromPoint(x, y);
        return hit && (hit === e || e.contains(hit)) ? "ok" : "перекрито " + (hit ? (hit.id || hit.className || hit.tagName) : "—");
      }, sel);
      if (st === "ok") return { ok: true, via: i ? "через шухляду" : "" };
      if (i === 0 && st === "сховано") { await p.click("#more-toggle"); await p.waitForTimeout(150); continue; }
      return { ok: false, st };
    }
  };
  const sig = p => p.evaluate(dialogs => {
    const vis = id => { const e = document.getElementById(id); return !!e && !e.classList.contains("hidden") && getComputedStyle(e).display !== "none"; };
    const screens = ["start-screen", "game", "end-screen", "quest-overlay", "train-modal", "cat-modal", "review-mode-modal", "songs-overlay",
      "expr-overlay", "records-overlay", "hero-overlay", "lh-screen", "qrec-modal"].filter(vis);
    const pp = document.getElementById("progress-panel");
    const ls = Object.keys(localStorage).concat(Object.keys(window.__ls0)).filter((k, i, a) => a.indexOf(k) === i)
      .filter(k => k !== "oxford_ui_more_open_v1" && localStorage.getItem(k) !== (k in window.__ls0 ? window.__ls0[k] : null)).sort();
    return { screens, mode: vis("game") ? mode : null, tab: lbActiveTab, per: lbPeriod,
      prog: !vis("progress-panel") ? "hidden" : pp.classList.contains("prog-full") ? "full" : "inline",
      open: window.__sig.open, file: window.__sig.file, save: window.__sig.save, dl: window.__sig.dl, dialogs, ls };
  }, 0);

  // ── 1. кожна кнопка меню досяжна й відкриває те саме, що на main (1920×1080) ──
  {
    const { ctx, p, fresh } = await open(1920, 1080, "1920: ");
    const got = {};
    for (const [name, sel] of TARGETS) {
      await fresh();
      const r = await reach(p, sel);
      if (!COLLECT && EXPECT[name] === null) { t("«" + name + "» схована станом профілю, як на main", !r.ok && r.st === "сховано", J(r)); continue; }
      if (!r.ok) { t("досяжна: " + name, false, r.st); got[name] = null; continue; }
      await p.click(sel, { timeout: 3000 }); await p.waitForTimeout(450);
      const s = await sig(p); s.dialogs = p.__dialogs || 0;
      got[name] = s;
      if (COLLECT) continue;
      const exp = EXPECT[name], d = DESIGNED[name];
      if (!exp) { t("є еталон для «" + name + "»", false); continue; }
      const skip = ["prog"].concat(d ? d.skip : []);
      const diff = Object.keys(exp).filter(k => !skip.includes(k) && J(exp[k]) !== J(s[k]));
      t("«" + name + "» досяжна" + (r.via ? " (" + r.via + ")" : "") + " і робить те саме, що на main" + (d ? " (крім свідомої зміни: " + d.prog + ")" : ""),
        !diff.length && (!d || s.prog === d.prog), diff.length ? diff.map(k => k + ": main " + J(exp[k]) + " ≠ " + J(s[k])).join("; ") : "");
    }
    if (COLLECT) { console.log(JSON.stringify(got, null, 1)); await b.close(); process.exit(0); }

    // ── 2. шухляда «🧰 Усі режими»: Пробіл / Esc / ✕ / кнопка доку ──
    await fresh();
    const dr = () => p.evaluate(() => ({ open: !document.getElementById("more-list").classList.contains("hidden"),
      aria: document.getElementById("more-toggle").getAttribute("aria-expanded"), on: document.getElementById("more-toggle").classList.contains("on"),
      pref: localStorage.getItem("oxford_ui_more_open_v1") }));
    const d0 = await dr();
    await p.keyboard.press("Space"); await p.waitForTimeout(120); const d1 = await dr();
    await p.keyboard.press("Space"); await p.waitForTimeout(120); const d2 = await dr();
    t("за замовчуванням шухляда закрита; Пробіл відкриває, ще раз — закриває (aria-expanded, підсвітка, преференція)",
      !d0.open && d0.aria === "false" && d1.open && d1.aria === "true" && d1.on && d1.pref === "1" && !d2.open && d2.pref === "0", J([d0, d1, d2]));
    await p.keyboard.press("Space"); await p.waitForTimeout(100); await p.keyboard.press("Escape"); await p.waitForTimeout(120);
    const d3 = await dr();
    t("Esc закриває шухляду", !d3.open, J(d3));
    await p.click("#more-toggle"); await p.waitForTimeout(120); const d4 = await dr();
    await p.keyboard.press("Space"); await p.waitForTimeout(120); const d5 = await dr();
    t("клік по кнопці доку відкриває; Пробіл після кліку (фокус на кнопці) закриває рівно раз", d4.open && !d5.open, J([d4, d5]));
    await p.click("#more-toggle"); await p.waitForTimeout(120);
    await p.click("#more-close"); await p.waitForTimeout(120); const d6 = await dr();
    t("✕ у шапці шухляди закриває", !d6.open, J(d6));
    await p.click("#more-toggle"); await p.waitForTimeout(120);
    await p.mouse.click(5, 5); await p.waitForTimeout(120); const d7 = await dr();
    t("клік поза шухлядою її не закриває (вона у своїй колонці)", d7.open, J(d7));
    await p.reload(); await p.waitForTimeout(900); const d8 = await dr();
    t("відкрита шухляда лишається відкритою після перезавантаження (та сама преференція)", d8.open, J(d8));
    await p.keyboard.press("Escape"); await p.waitForTimeout(100);
    // Пробіл мовчить, коли відкрите вікно: «Набір» (train-modal)
    await p.click("#mode-btn"); await p.waitForTimeout(150);
    await p.keyboard.press("Space"); await p.waitForTimeout(120); const d9 = await dr();
    const tm = await p.evaluate(() => !document.getElementById("train-modal").classList.contains("hidden"));
    t("Пробіл не чіпає шухляду, поки відкрите вікно «Набір»", !d9.open && tm, J([d9, tm]));
    await p.keyboard.press("Escape"); await p.waitForTimeout(120);

    // ── 3. гарячі клавіші меню ──
    const st = () => p.evaluate(() => ({ tab: lbActiveTab, per: lbPeriod, quest: !document.getElementById("quest-overlay").classList.contains("hidden"),
      game: !document.getElementById("game").classList.contains("hidden"), menuOn: document.body.classList.contains("menu-on"),
      drawer: !document.getElementById("more-list").classList.contains("hidden") }));
    await fresh();
    const k0 = await st();
    await p.keyboard.press("Shift"); await p.waitForTimeout(100); const k1 = await st();
    t("Shift у меню — наступний період рекордів", k1.per !== k0.per && k1.tab === "period", J([k0.per, k1.per]));
    await p.keyboard.press("Tab"); await p.waitForTimeout(100); const k2 = await st();
    t("Tab у меню — наступна вкладка рекордів", k2.tab !== k1.tab, J([k1.tab, k2.tab]));
    await p.keyboard.press("Escape"); await p.waitForTimeout(100); const k3 = await st();
    t("Esc у меню без відкритого — нічого не ламає", !k3.quest && !k3.game && k3.menuOn, J(k3));
    await p.keyboard.press("Enter"); await p.waitForTimeout(400); const k4 = await st();
    t("Enter — ⚔️ Похід", k4.quest && !k4.game, J(k4));
    await p.keyboard.press("Space"); await p.waitForTimeout(100); const k5 = await st();
    t("Пробіл під час походу не відкриває шухляду", !k5.drawer, J(k5));
    await fresh();
    await p.keyboard.press("Control+Enter"); await p.waitForTimeout(400); const k6 = await st();
    t("Ctrl+Enter — гра 60 сек; розкладка меню вимкнена (body без menu-on)", k6.game && !k6.quest && !k6.menuOn, J(k6));
    const g6 = await p.evaluate(() => { const c = document.querySelector(".card").getBoundingClientRect();
      return { top: getComputedStyle(document.getElementById("menu-top")).display, left: getComputedStyle(document.getElementById("menu-left")).display,
        layout: getComputedStyle(document.querySelector(".layout")).display, cardW: Math.round(c.width), cx: Math.round(c.left + c.width / 2) }; });
    t("у грі — колишня розкладка: смуга й ліва колонка сховані, .layout — flex, картка 450 px по центру",
      g6.top === "none" && g6.left === "none" && g6.layout === "flex" && g6.cardW === 450 && Math.abs(g6.cx - 960) <= 2, J(g6));
    await p.keyboard.press("Escape"); await p.waitForTimeout(500);
    const k7 = await p.evaluate(() => !document.getElementById("end-screen").classList.contains("hidden"));
    await p.keyboard.press("Enter"); await p.waitForTimeout(500); const k8 = await st();
    t("Esc → фінал; Enter → назад у меню з розкладкою (menu-on)", k7 && k8.menuOn && !k8.game, J([k7, k8]));

    // ── 4. «📈 Прогрес по днях»: у меню завжди, ⤢ / кнопка доку — на весь екран, Esc / підкладка — згорнути ──
    await fresh();
    const pr = () => p.evaluate(() => { const pp = document.getElementById("progress-panel"), r = pp.getBoundingClientRect();
      return { vis: !pp.classList.contains("hidden") && r.height > 0, full: pp.classList.contains("prog-full"), rows: document.querySelectorAll("#prog-list .prog-row").length,
        bd: !document.getElementById("prog-backdrop").classList.contains("hidden"), w: Math.round(r.width), quest: !document.getElementById("quest-overlay").classList.contains("hidden"),
        btn: document.getElementById("progress-btn").classList.contains("active"), sub: document.getElementById("dk-prog-sub").textContent }; });
    const q0 = await pr();
    t("«Прогрес по днях» видно в меню одразу, з рядками днів; у доку — серія", q0.vis && !q0.full && q0.rows >= 5 && /^🔥 \d+ (день|дні|днів) · усі дні$/.test(q0.sub), J(q0));
    await p.click("#prog-full-btn"); await p.waitForTimeout(150); const q1 = await pr();
    await p.keyboard.press("Enter"); await p.waitForTimeout(200); const q2 = await pr();
    t("⤢ — на весь екран (підкладка, кнопка доку підсвічена); Enter згортає, похід НЕ стартує", q1.full && q1.bd && q1.btn && q1.w > 500 && !q2.full && !q2.quest, J([q1, q2]));
    await p.click("#progress-btn"); await p.waitForTimeout(150); const q3 = await pr();
    await p.keyboard.press("Space"); await p.waitForTimeout(100);
    const sp = await p.evaluate(() => !document.getElementById("more-list").classList.contains("hidden"));
    await p.keyboard.press("Escape"); await p.waitForTimeout(150); const q4 = await pr();
    t("кнопка доку теж розгортає; Пробіл тоді мовчить; Esc згортає", q3.full && !sp && !q4.full && !q4.bd, J([q3, sp, q4]));
    await p.click("#progress-btn"); await p.waitForTimeout(150);
    await p.mouse.click(8, 500); await p.waitForTimeout(150); const q5 = await pr();
    t("клік по підкладці згортає", !q5.full && q5.vis, J(q5));
    const cell = await p.$("#prog-list .pgc.prog-click");
    if (cell) { await cell.click(); await p.waitForTimeout(250); }
    const cm = await p.evaluate(() => !document.getElementById("cat-modal").classList.contains("hidden"));
    t("клік по клітинці дня відкриває слова дня (як на main)", !!cell && cm, J([!!cell, cm]));
    await ctx.close();
  }

  // ── 5. геометрія: 4 розміри × шухляда закрита / відкрита ──
  for (const [w, h, noScroll] of [[1920, 1080, true], [1920, 912, true], [1366, 768, false], [390, 844, false]]) {
    const { ctx, p, fresh } = await open(w, h, w + "×" + h + ": ");
    for (const drawer of [false, true]) {
      await fresh();
      if (drawer) { await p.click("#more-toggle"); await p.waitForTimeout(200); }
      const g = await p.evaluate(() => {
        const R = s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect();
          return { s, l: r.left + scrollX, t: r.top + scrollY, r: r.right + scrollX, b: r.bottom + scrollY }; };
        const panels = ["#menu-top", "#thermo", "#dt-panel", "#progress-panel", "#bottom-left-btns", ".card", "#leaderboard", "#lb-totals"].map(R).filter(Boolean);
        const over = [];
        for (let i = 0; i < panels.length; i++) for (let j = i + 1; j < panels.length; j++) {
          const a = panels[i], c = panels[j];
          if (Math.min(a.r, c.r) - Math.max(a.l, c.l) > 1 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 1) over.push(a.s + " × " + c.s);
        }
        const ml = R("#more-list"), dock = R("#bottom-left-btns");
        const drawerBad = ml ? panels.filter(x => !["#progress-panel", "#thermo", "#dt-panel"].includes(x.s) &&   /* сесія 90: док угорі, шухляда падає ВНИЗ на «Завдання дня» */   /* #thermo — висока колба «Планів» (варіант B, 07.12.2026) */ Math.min(ml.r, x.r) - Math.max(ml.l, x.l) > 1 && Math.min(ml.b, x.b) - Math.max(ml.t, x.t) > 1).map(x => x.s) : [];
        const outX = panels.concat(ml ? [ml] : []).filter(x => x.l < -0.5 || x.r > innerWidth + 0.5).map(x => x.s);
        const clipped = [...document.querySelectorAll("#qt-grid .qt-c-v, #qt-grid .qt-c-f b, .qb-t b, .m-title-h, #mastery-stats .ms-badge, .dt-t, #lb-totals .lb-stat-val, .mb-h")]
          .filter(e => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim().slice(0, 30));
        const card = document.querySelector(".card"), dt = document.getElementById("dt-panel"), tot = document.getElementById("lb-totals");
        return { hScroll: document.documentElement.scrollWidth > innerWidth, vScroll: document.documentElement.scrollHeight > innerHeight,
          over, drawerBad, outX, clipped, cardFits: card.scrollHeight <= card.clientHeight + 1, dtFits: dt.scrollHeight <= dt.clientHeight + 1,
          totFits: tot.scrollHeight <= tot.clientHeight + 1, drawer: ml ? { inView: ml.t - scrollY >= 0 || innerWidth <= 760, belowDock: !dock || ml.t >= dock.b - 1 || innerWidth <= 760 } : null };
      });
      const tag = w + "×" + h + (drawer ? " (шухляда відкрита)" : "");
      t(tag + ": без горизонтального гортання, панелі в межах ширини", !g.hScroll && !g.outX.length, J([g.hScroll, g.outX]));
      if (noScroll) t(tag + ": сторінка без вертикального гортання", !g.vScroll);
      t(tag + ": панелі не накладаються", !g.over.length, J(g.over));
      if (drawer) t(tag + ": шухляда перекриває лише ліву колонку, під доком", !g.drawerBad.length && g.drawer && g.drawer.inView && g.drawer.belowDock, J([g.drawerBad, g.drawer]));
      t(tag + ": «Вибір режиму» і «Завдання дня» вміщаються, числа й назви не обрізані", g.cardFits && g.dtFits && !g.clipped.length, J([g.cardFits, g.dtFits, g.clipped]));
      if (noScroll) t(tag + ": «Загальна статистика» вміщається без внутрішнього гортання", g.totFits);
    }
    // досяжність усіх кнопок на цьому розмірі (без кліку)
    await fresh();
    const unreach = [];
    for (const [name, sel] of TARGETS) {
      if (EXPECT[name] === null) continue;   // сховані станом профілю (як на main)
      const r = await reach(p, sel);
      if (!r.ok) unreach.push(name + ": " + r.st);
    }
    t(w + "×" + h + ": усі кнопки меню досяжні (видимі, не перекриті)", !unreach.length, J(unreach));
    await ctx.close();
  }

  console.log(bad.length ? "❌ ПРОВАЛЕНО:\n  " + bad.join("\n  ") : "✅ " + ok.length + " перевірок пройдено");
  console.log(errs.length ? "❌ помилки консолі:\n  " + errs.join("\n  ") : "✅ 0 помилок консолі");
  await b.close();
  process.exit(bad.length || errs.length ? 1 : 0);
})();
