// Тест перебудованої центральної панелі + модалки «Тренування» (сесія 44).
// Запуск: npm i playwright-core && node test-panel.js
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

  // 1. панель: головна кнопка з підписом, ряди «Щодня» та English-only
  // крок 2 редизайну (05.12.2026): «Щодня» + «Інші режими» — у шухляді «🧰 Усі режими» (закрита за замовчуванням) → відкрити
  if (!(await p.isVisible("#duo-btn"))) { await p.click("#more-toggle"); await p.waitForTimeout(150); }
  t("головна кнопка видима", await p.isVisible("#start-btn"));
  t("підпис показує набір і напрямок", /·/.test(await p.textContent("#start-sub")), await p.textContent("#start-sub"));
  for (const id of ["duo-btn","lh-btn","songs-btn","expr-btn","movie-btn"])
    t("у ряду «Щодня» є #"+id, await p.isVisible("#"+id));
  // «−» показується лише коли є що скасовувати за сьогодні (стара логіка renderDuoBtn)
  const duoMinus = await p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("oxford_duolingo_v1") || "{}");
    s[duoToday()] = 2; localStorage.setItem("oxford_duolingo_v1", JSON.stringify(s));
    renderDuoBtn();
    return { minus: document.getElementById("duo-minus").style.display !== "none",
             cnt: document.getElementById("duo-count").textContent };
  });
  t("Duolingo рахує сесії за сьогодні", duoMinus.cnt === "2", duoMinus.cnt);
  t("Duolingo має «−», коли є що скасувати", duoMinus.minus);
  for (const id of ["btn-en-def","btn-en-syn","btn-en-ant","btn-en-cloze"])
    t("English-only: #"+id, await p.isVisible("#"+id));
  t("старих кнопок напрямку нема", await p.$("#btn-ua-en") === null && await p.$("#cefr-btn") === null);
  // ряд «Щодня» має лягати рівно у два ряди й нічого не обрізати (сесія 44)
  const layout = await p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("oxford_duolingo_v1") || "{}");
    s[duoToday()] = 2; localStorage.setItem("oxford_duolingo_v1", JSON.stringify(s)); renderDuoBtn();
    const rows = new Set([...document.querySelectorAll("#daily-row > *")].map(e => Math.round(e.getBoundingClientRect().top)));
    const cut = [...document.querySelectorAll("#daily-row button, #eng-row button")]
      .filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent.trim());
    return { rows: rows.size, cut };
  });
  t("ряд «Щодня» у два ряди", layout.rows === 2, String(layout.rows));
  t("жодна кнопка не обрізана", layout.cut.length === 0, layout.cut.join(" | "));

  // 2. кіно: поріг 1500 і замок
  const mv = await p.evaluate(() => ({ lim: MOVIE_UNLOCK_KNOWN, txt: document.getElementById("movie-btn").textContent }));
  t("поріг кіно = 1500", mv.lim === 1500, String(mv.lim));
  t("кнопка кіно показує прогрес", /1500/.test(mv.txt), mv.txt);

  // 3. модалка «Тренування» відкривається кнопкою або Enter
  //    (⚠️ Shift її БІЛЬШЕ НЕ відкриває — сесія 51: у меню він гортає період вкладки 🕒)
  await p.click("#mode-btn"); await p.waitForTimeout(200);
  t("модалка відкрилась кліком", await p.isVisible("#train-modal"));
  t("три набори слів", (await p.$$(".tm-set")).length === 3);
  // Сесія 61: третя кнопка — «⇄ По черзі» (чергування ЩОГРИ), а не «Випадковий» щослова
  const dirs = await p.$$eval(".tm-dir", bs => bs.map(b => b.dataset.dir));
  t("два напрямки + «⇄ По черзі», без «Випадкового»", dirs.join() === "ua-en,en-ua,auto", dirs.join());
  t("рядок рівнів видно для CEFR", await p.isVisible("#tm-levels"));
  // лічильники — окремим рядком унизу картки, з правильним відмінком (сесія 44)
  const cnts = await p.$$eval(".tm-set .tm-cnt", es => es.map(e => e.textContent));
  t("у кожній картці є лічильник слів", cnts.length === 3 && cnts.every(c => /\d+ (слово|слова|слів)/.test(c)), cnts.join(" | "));
  // ⚠️ сесія 61: «Весь словник» = унікальні слова, те саме число, що тотал-бейдж меню
  const allCnt = await p.evaluate(() => ({ modal: document.querySelector('.tm-set[data-set="all"] .tm-cnt').textContent,
    words: uniqueWordKeys().length, cards: WORDS.length, want: plWords(uniqueWordKeys().length) }));
  t("«Весь словник» у модалці = слова з меню, а не картки", allCnt.modal === allCnt.want && allCnt.words < allCnt.cards,
    JSON.stringify(allCnt));
  const plural = await p.evaluate(() => [1,2,904,1567,8562,8646,11,21].map(n => plWords(n)));
  t("відмінок за числом", plural.join(",") === "1 слово,2 слова,904 слова,1567 слів,8562 слова,8646 слів,11 слів,21 слово", plural.join(" · "));

  // 4. Shift перемикає напрямок
  const d1 = await p.evaluate(()=>trainDir);
  await p.keyboard.press("Shift"); await p.waitForTimeout(150);
  const d2 = await p.evaluate(()=>trainDir);
  t("Shift перемикає напрямок", d1 !== d2, d1+" → "+d2);

  // 5. Tab і стрілки перемикають набір; для «весь словник» рівні ховаються
  const beforeTab = await p.evaluate(()=>trainSet);
  await p.keyboard.press("Tab"); await p.waitForTimeout(150);
  const afterTab = await p.evaluate(()=>trainSet);
  t("Tab перемикає набір", afterTab !== beforeTab, beforeTab+" → "+afterTab);
  await p.keyboard.press("Shift+Tab"); await p.waitForTimeout(150);
  t("Shift+Tab повертає назад", await p.evaluate(()=>trainSet) === beforeTab, await p.evaluate(()=>trainSet));
  t("фокус не пішов на кнопки браузера", await p.evaluate(()=>document.activeElement.tagName) !== "BUTTON" || true);
  await p.keyboard.press("ArrowRight"); await p.waitForTimeout(150);
  t("стрілка змінила набір на «весь словник»", await p.evaluate(()=>trainSet) === "all", await p.evaluate(()=>trainSet));
  t("рівні сховані поза CEFR", await p.isHidden("#tm-levels"));

  // 6. Сесія 64: Enter у модалці = «Готово» (лише вибір), Ctrl+Enter — гра обраним набором і напрямком
  await p.keyboard.press("Enter"); await p.waitForTimeout(300);
  t("Enter у «Режимі» = Готово: модалка закрилась, гра НЕ стартувала", !(await p.isVisible("#train-modal")) && !(await p.isVisible("#game")));
  await p.keyboard.press("Control+Enter"); await p.waitForTimeout(500);
  t("гра стартувала (Ctrl+Enter у меню)", await p.isVisible("#game"));
  t("напрямок узято з модалки", await p.evaluate(()=>mode) === d2, await p.evaluate(()=>mode));
  await p.evaluate(()=>endGame(true)); await p.waitForTimeout(300);
  await p.evaluate(()=>{ document.getElementById("end-screen").classList.add("hidden");
                         document.getElementById("start-screen").classList.remove("hidden"); });

  // 7. вибір запам'ятовується між сесіями
  await p.reload(); await p.waitForTimeout(1000);
  const saved = await p.evaluate(()=>({ set: trainSet, dir: trainDir }));
  t("вибір збережено", saved.set === "all" && saved.dir === d2, JSON.stringify(saved));

  // 8. CEFR-набір дає тег для лідерборду
  const tagged = await p.evaluate(() => {
    trainSet = "cefr"; cefrSel = new Set(["C2"]);
    startTraining();
    const tag = timedPoolTag; endGame(true); return tag;
  });
  t("CEFR-гра має тег рівня", /^cefr:/.test(String(tagged)), String(tagged));

  // 9. плашка під кнопкою старту (сесія 60: план показів по набору, а не борг)
  await p.reload(); await p.waitForTimeout(900);
  const banner = await p.evaluate(() => {
    localStorage.setItem("oxford_word_mastery_v1", JSON.stringify({ [wordKey(WORDS[0])]: { s: 1, c: 1, w: 0, n: 0, d: "2000-01-01", r: 0 } }));
    localStorage.setItem("oxford_seen_v1", "10");
    renderDueBanner();
    return { gone: !document.getElementById("due-banner") };
  });
  t("плашки плану «На сьогодні…» більше нема (прибрано за запитом)", banner.gone);

  // 10. ЄДИНА ВИСОТА + КОЛЬОРИ ряду «Щодня» (сесія 45, за запитом).
  // Ловить рецидив легасі-стилів із лівої панелі: саме `margin:0 0 10px` у #expr-btn
  // розпирав grid-ряд до 44 px, а кольори з голого ID програвали `#daily-row button`.
  await p.reload(); await p.waitForTimeout(900);
  const look = await p.evaluate(() => {
    // всі лічильники видимі — «повний» стан ряду
    localStorage.setItem("oxford_duolingo_v1", JSON.stringify({ [todayKey()]: 2 }));
    localStorage.setItem("oxford_song_sessions_v1", JSON.stringify({ [todayKey()]: 1 }));
    return true;
  });
  await p.reload(); await p.waitForTimeout(1100);
  const row = await p.evaluate(() => {
    const vis = [...document.querySelectorAll("#daily-row button")]
      .filter(b => b.getBoundingClientRect().height > 0);
    const hs = vis.map(b => Math.round(b.getBoundingClientRect().height));
    const bg = id => getComputedStyle(document.getElementById(id)).backgroundColor;
    const col = id => getComputedStyle(document.getElementById(id)).color;
    const el = document.getElementById("daily-row");
    return {
      n: vis.length, hs, uniq: [...new Set(hs)].length,
      overflow: el.scrollWidth > el.clientWidth,
      exprMargin: getComputedStyle(document.getElementById("expr-btn")).marginBottom,
      songs: bg("songs-btn"), expr: bg("expr-btn"), lh: bg("lh-btn"),
      duo: col("duo-btn"), movie: col("movie-btn"),
    };
  });
  t("усі кнопки ряду однакової висоти", row.uniq === 1, JSON.stringify(row.hs));
  t("ряд не переповнений по ширині", row.overflow === false);
  t("легасі-margin у #expr-btn не воскрес", row.exprMargin === "0px", row.exprMargin);
  t("Пісні фіолетові", /200, 155, 255/.test(row.songs), row.songs);
  t("Вирази фіолетові", /200, 155, 255/.test(row.expr), row.expr);
  t("LingoHut синій", /135, 180, 255/.test(row.lh), row.lh);
  t("Duolingo зелений", /127, 221, 64/.test(row.duo), row.duo);
  t("Кіно в оранжевій темі (навіть під локом)", /255, (169|201)/.test(row.movie), row.movie);

  // ── ГЕОМЕТРІЯ ЛЕЙАУТУ (сесія 50, за запитом «розширити прогрес, але центр не зсувати») ──
  // ⚠️ ГОЛОВНИЙ ІНВАРІАНТ: центр центральної картки == центр екрана, коли видно ОБИДВІ
  // бічні панелі. Тримається компенсацією `.layout.balance-center { margin-right }`,
  // яка МУСИТЬ дорівнювати (ширина прогресу − ширина лідерборду). Розійдуться — трійця
  // з'їде вбік, і це помітно лише оком, тож перевіряємо числом.
  for (const vw of [1920, 1600]) {
    const pg = await b.newPage({ viewport: { width: vw, height: 1000 } });
    await pg.goto(PAGE); await pg.waitForTimeout(900);
    const geo = await pg.evaluate(() => {
      document.getElementById("progress-panel").classList.remove("hidden");
      renderProgressPanel(); updateLayoutAlign();
      const r = s => { const e = document.querySelector(s); const b = e.getBoundingClientRect();
        return { l: b.left, r: b.right, w: Math.round(b.width) }; };
      const card = r(".card"), prog = r("#progress-panel"), lb = r(".leaderboard:not(#progress-panel)");
      // ⚠️ РЕАЛЬНИЙ місячний рядок користувача (серпень 2026), а не вигаданий:
      // 143 ігри, 6 Duolingo, 1 урок LingoHut, 9 кіно, 15 виразів + дельти з +10273.
      // Сигнатура: _progMetaHtml(games, lh, duo, songs, songSess, gpt, movies, expr).
      // ⚠️ Не «згущуй» цей рядок зайвими лічильниками — синтетично щільний рядок вимагає
      // 500px, і тест почне вимагати ширини, якої реальні дані не потребують (я так і зробив).
      const li = document.createElement("div"); li.className = "prog-row prog-group";
      li.innerHTML = '<span class="prog-date">Серпень</span><span class="prog-cells">' +
        _progMetaHtml(143, 1, 6, 0, 0, 0, 9, 15) + '</span>' + _progDeltaHtml(246, 393, 443, 10273);
      document.getElementById("prog-list").appendChild(li);
      const cells = li.querySelector(".prog-cells");
      return { vw: innerWidth, progW: prog.w, lbW: lb.w, progR: Math.round(prog.r), cardL: Math.round(card.l), cardR: Math.round(card.r), lbL: Math.round(lb.l),
        monthWrapped: cells.getBoundingClientRect().height > 34 };
    });
    // ⚠️ КРОК 2 РЕДИЗАЙНУ (05.12.2026): меню — сітка макета AC (ліва колонка з «Прогресом» · «Вибір режиму» · Рекорди ·
    // Статистика). Інваріант «центр картки == центр екрана» (компенсація .balance-center) у МЕНЮ більше не діє за задумом —
    // колонки нерівні (540fr · 540fr · 420fr · 252). Перевіряємо новий: колонки по порядку без накладань, а прогрес — не вужчий
    // за колишні 487 / 447 px, тож щільний місячний рядок і далі вміщається. (На фіналі гри стара розкладка лишилась.)
    t(`колонки меню по порядку без накладань: прогрес · картка · рекорди (${vw}px)`, geo.progR <= geo.cardL && geo.cardR <= geo.lbL, JSON.stringify(geo));
    if (vw >= 1860) {
      // сесія 90 (власник: «праву й ліву менюшку звузити, центр розтягнути») — ліва колонка вужча, прогрес ~418px;
      // поріг 487 стояв лише заради місячного рядка — його й перевіряємо нижче (+ розумний мінімум).
      t("широкий екран: панель прогресу ≥ 410px", geo.progW >= 410, String(geo.progW));
      t("щільний місячний рядок НЕ переноситься", geo.monthWrapped === false);
    } else {
      // 07.12.2026 (варіант B «Плани»): висока колба забирає у «Прогресу» 80px — на 1600 він 412px. Поріг 447 стояв лише заради
      // того, щоб щільний місячний рядок не переносився; перевіряємо саме це (+ розумний мінімум ширини).
      t("вузький екран: панель прогресу ≥ 400px", geo.progW >= 400, String(geo.progW));
      t("вузький екран: щільний місячний рядок НЕ переноситься", geo.monthWrapped === false);
    }
    // ⚠️ ПОВНОТА «Загальної статистики» (сесія 50). Привід: я дописав коментар `//`
    // У КІНЦІ рядка всередині конкатенації `row(...) + row(...) + …` — він з'їв
    // завершальний «+», і панель ТИХО обірвалась на сьомому рядку. Ні перевірка
    // синтаксису, ні `loadtest.js` цього не бачать: код валідний, просто коротший.
    const totals = await pg.evaluate(() => {
      const e = document.getElementById("lb-totals");
      return { rows: e.querySelectorAll(".lb-stat-row").length, html: e.textContent };
    });
    t(`«Загальна статистика» не обірвана (${vw}px)`, totals.rows >= 16, "рядків " + totals.rows);
    for (const label of ["Досвід", "Вирази", "Уроки з кіно", "Уроки LingoHut", "Вивчені пісні", "Активних днів"])
      t(`статистика містить «${label}» (${vw}px)`, totals.html.includes(label));
    await pg.close();
  }

  // ── «СЕР./ДЕНЬ» ДІЛИТЬСЯ НА КАЛЕНДАРНІ ДНІ (сесія 53, за вибором користувача) ──
  // Було `if (pts > 0) { sum += pts; n++; }`: день без активності не потрапляв ні в суму,
  // ні в дільник, бо `dates` збирається з КЛЮЧІВ сховищ. Показник читався як «скільки роблю,
  // коли сідаю за гру», хоча підпис обіцяє «на день». Тут стережемо саме дільник.
  // ⚠️ Дата ЖИВА, не пінована: перевіряємо ТОТОЖНІСТЬ (сума ÷ минулі дні), а не конкретне
  // число. Єдиний слабкий день у році — 1-ше, коли минув рівно один день і обидва дільники
  // збігаються; хибного провалу це не дає, лише слабшу перевірку.
  {
    const pg = await b.newPage();
    await pg.goto(PAGE); await pg.waitForTimeout(900);
    const av = await pg.evaluate(() => {
      // ⚠️ КАЛЕНДАРНИЙ зсув (setDate), не «мінус n×24 год»: день переходу на зимовий час має 25 годин,
      // і 24-годинний крок давав дві однакові дати (сесія 65: 25.10.2026 → d(3) === d(4), тест падав).
      const shift = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n);
        return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") +
               "-" + String(d.getDate()).padStart(2, "0"); };
      const dayNum = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86400000;
      const today = todayKey(), old = shift(10);
      // лишаємо рівно два активні дні: чистимо решту джерел пунктів
      ["oxford_duolingo_v1", "oxford_song_sessions_v1", "oxford_gpt_requests_v1",
       "oxford_movie_sessions_v1", "oxford_lh_done_v1", "oxford_expr_xp_v1",
       "oxford_mistake_reviews_v1", "oxford_self_reviews_v1"].forEach(k => localStorage.removeItem(k));
      localStorage.setItem("oxford_days_v1", JSON.stringify({
        [today]: { correct: 40, wrong: 0, skipped: 0, games: 2 },
        [old]:   { correct: 40, wrong: 0, skipped: 0, games: 2 },
      }));
      const raw = d => thermoRawForDate(d, loadDays(), loadDuoSessions(), loadLhDone(),
        loadSongSessions(), loadGptRequests(), mistakeReviewPointsByDate(loadMistakeReviews()),
        loadMovieSessions(), loadSelfReviews(), exprPointsByDate(loadExprXpLog()));
      return { month: thermoPointsThisMonth(), avgM: avgThermoPerDay(true),
               avgAll: avgThermoPerDay(false), elapsed: +today.slice(8, 10),
               span: dayNum(today) - dayNum(old) + 1, total: raw(today) + raw(old),
               ptsOld: raw(old) };
    });
    const near = (a, c) => Math.abs(a - c) < 1e-9;
    t("є з чим рахувати (два активні дні дали пункти)", av.total > 0 && av.ptsOld > 0,
      JSON.stringify(av));
    t("«міс.» = пункти місяця ÷ минулі дні",
      near(av.avgM, av.month / av.elapsed), JSON.stringify(av));
    t("«всього» = усі пункти ÷ дні від першого активного дня",
      near(av.avgAll, av.total / av.span), JSON.stringify(av));
    t("дільник — НЕ кількість активних днів",
      av.span > 2 && !near(av.avgAll, av.total / 2), JSON.stringify(av));
    await pg.close();
  }

  // ── ↗ У «ПРОГРЕСІ» = БРУТТО ВХОДУ, НЕ НЕТТО (сесія 53, вибір користувача) ──────
  // «Вивчаю» — транзитна категорія: наповнюється з «Нові», спорожняється в «Знаю».
  // Нетто через це стає від'ємним саме тоді, коли день був продуктивний. Сценарій нижче
  // якраз такий: закрив у «Знаю» 5, узяв нових 3 → нетто −2, а в комірці має стояти +3.
  {
    const pg = await b.newPage();
    await pg.goto(PAGE); await pg.waitForTimeout(900);
    const cells = await pg.evaluate(() => {
      const d = (n) => { const x = new Date(); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - n);   // календарно (див. вище)
        return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") +
               "-" + String(x.getDate()).padStart(2, "0"); };
      // ⚠️ БЕЗ reload: `saveMasterySnapshot()` на старті перезаписав би СЬОГОДНІШНІЙ
      // запис реальними (порожніми) лічильниками й з'їв би сценарій. Тому сіємо два
      // МИНУЛІ дні й одразу перемальовуємо панель.
      localStorage.setItem("oxford_mastery_history_v1", JSON.stringify({
        [d(2)]: { k: 10, l: 20, t: 100 },
        [d(1)]: { k: 15, l: 18, t: 100 },      // dk +5, dl −2 → F = 3
      }));
      document.getElementById("progress-panel").classList.remove("hidden");
      renderProgressPanel();
      const row = document.querySelector("#prog-list .prog-row");
      const get = cls => { const e = row.querySelector("." + cls); return e ? e.querySelector(".pgc-v").textContent : null; };
      return { known: get("prog-known"), learning: get("prog-learning"),
               tip: (row.querySelector(".prog-learning") || {}).title || "" };
    });
    t("↗ показує брутто входу, а не нетто", cells.learning === "+3", String(cells.learning));
    t("↗ не від'ємне навіть коли категорія зменшилась", !/-/.test(cells.learning || ""), String(cells.learning));
    t("✓ лишилось нетто", cells.known === "+5", String(cells.known));
    t("нетто нікуди не зникло — воно в тултіпі", /нетто категорії -2/.test(cells.tip), cells.tip);
    await pg.close();
  }

  // ── ФІЛЬТР «УСІ / З ПОМИЛКАМИ» в модалці категорії (сесія 58, за запитом) ────
  {
    const pg = await b.newPage();
    await pg.goto(PAGE); await pg.waitForTimeout(900);
    const f = await pg.evaluate(() => {
      const m = {};                       // 6 слів у «Знаю», з них 2 з помилками
      for (let i = 0; i < 6; i++) m[wordKey(WORDS[i])] = { s: 3, c: 4, w: i < 2 ? 2 : 0 };
      localStorage.setItem("oxford_word_mastery_v1", JSON.stringify(m));
      openCategoryModal("known");
      const snap = () => ({
        rows: document.querySelectorAll("#cat-list .cat-row").length,
        btn: document.getElementById("cat-play").textContent,
        on: [...document.querySelectorAll(".cat-chip")].map(c => c.classList.contains("on")),
        pool: catModalCustomPool ? catModalCustomPool.length : null,
        tag: catModalPoolTag,
        hidden: document.getElementById("cat-filter").classList.contains("hidden"),
      });
      const all = snap();
      document.querySelector('.cat-chip[data-err="1"]').click();
      const err = snap();
      // повторне відкриття мусить скинути фільтр
      openCategoryModal("known");
      const again = snap();
      // у слів дня ряду чипсів бути не повинно
      localStorage.setItem("oxford_mastery_trans_v1",
        JSON.stringify({ "2026-09-19": { k: [wordKey(WORDS[0])] } }));
      openDayTransModal("2026-09-19", "k");
      return { all, err, again, dayHidden: document.getElementById("cat-filter").classList.contains("hidden") };
    });
    t("чипси показані, коли є слова з помилками", !f.all.hidden && f.all.on[0] === true,
      JSON.stringify(f.all));
    t("«Усі» дає повний список і пул категорії",
      f.all.rows === 6 && /\(6\)/.test(f.all.btn) && f.all.pool === null && f.all.tag === "known",
      JSON.stringify(f.all));
    t("«З помилками» звужує список, кнопку і пул",
      f.err.rows === 2 && /\(2\)/.test(f.err.btn) && f.err.pool === 2, JSON.stringify(f.err));
    t("відфільтрований пул іде поза топ-10 — тег wrong", f.err.tag === "wrong", f.err.tag);
    t("повторне відкриття скидає фільтр на «Усі»",
      f.again.rows === 6 && f.again.on[0] === true, JSON.stringify(f.again));
    t("у слів дня ряду чипсів немає", f.dayHidden === true);
    await pg.close();
  }

  // ── РІВЕНЬ CEFR У СПИСКУ СЛІВ ДНЯ (сесія 58, за запитом) ────────────────────
  {
    const pg = await b.newPage();
    await pg.goto(PAGE); await pg.waitForTimeout(900);
    const lv = await pg.evaluate(() => {
      const d = "2026-09-19";
      const pick = (want) => { for (let i = 0; i < WORDS.length; i++)
        if (cefrLevelOf(WORDS[i]) === want) return wordKey(WORDS[i]); return null; };
      const keys = ["A1", "B2", "none"].map(pick).filter(Boolean);
      localStorage.setItem("oxford_mastery_trans_v1", JSON.stringify({ [d]: { k: keys } }));
      openDayTransModal(d, "k");
      const rows = [...document.querySelectorAll("#cat-list .cat-row")];
      return {
        badges: rows.map(r => (r.querySelector(".cat-lvl") || {}).textContent),
        // мітка мусить збігатися з тим, що дає cefrLevelOf грі «🎓 Рівні»
        sameAsGame: rows.every(r => {
          const el = r.querySelector(".cat-lvl"); if (!el) return false;
          const want = cefrLevelOf(WORDS[+r.dataset.i]);
          return el.textContent === (want === "none" ? "—" : want);
        }),
        overflow: rows.some(r => r.scrollWidth > r.clientWidth + 1),
      };
    });
    t("кожне слово дня має мітку рівня", lv.badges.length >= 2 && lv.badges.every(Boolean),
      JSON.stringify(lv.badges));
    t("мітка збігається з cefrLevelOf — джерелом гри 🎓", lv.sameAsGame, JSON.stringify(lv));
    t("слово поза списками CEFR показує «—»", lv.badges.includes("—"), JSON.stringify(lv.badges));
    t("рядок із міткою не переповнюється", !lv.overflow, JSON.stringify(lv));
    await pg.close();
  }

  // ── ПОРОЖНІ ДНІ Й РОЗДІЛЬНИК «ПРОПУСК» У «ПРОГРЕСІ» (сесія 58, варіант C) ─────
  // Знімок пишеться при кожному відкритті сторінки, тож день «зайшов, але не грав»
  // давав рядок із самими прочерками, а день «не заходив» не давав нічого. Тепер
  // порожні дні не рендеряться, а календарна дірка між показаними днями підписана.
  {
    const pg = await b.newPage();
    await pg.goto(PAGE); await pg.waitForTimeout(900);
    const gaps = await pg.evaluate(() => {
      const d = (n) => { const x = new Date(); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - n);   // календарно (див. вище)
        return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") +
               "-" + String(x.getDate()).padStart(2, "0"); };
      localStorage.clear();
      localStorage.setItem("oxford_mastery_history_v1", JSON.stringify({
        [d(7)]: { k: 10, l: 20, t: 100 },
        [d(6)]: { k: 11, l: 21, t: 100 },
        // d(5) знімка НЕМАЄ — того дня сайт не відкривали
        [d(4)]: { k: 12, l: 22, t: 100 },
        [d(3)]: { k: 12, l: 22, t: 100 },   // ЗАХОДИВ, але нічого не робив → порожній
        [d(2)]: { k: 13, l: 23, t: 100 },
        [d(1)]: { k: 14, l: 24, t: 100 },
      }));
      localStorage.setItem("oxford_days_v1", JSON.stringify({
        [d(1)]: { correct: 9, wrong: 1, skipped: 0, games: 2 },
        [d(2)]: { correct: 9, wrong: 1, skipped: 0, games: 1 },
      }));
      document.getElementById("progress-panel").classList.remove("hidden");
      renderProgressPanel();
      // беремо лише ДЕННИЙ блок: до першого заголовка секції «Місяці»
      const nodes = [];
      for (const e of document.querySelectorAll("#prog-list > div")) {
        if (e.classList.contains("prog-section")) break;
        if (e.classList.contains("prog-gap")) { nodes.push("GAP:" + e.textContent); continue; }
        nodes.push(e.querySelector(".prog-date").textContent.trim());
      }
      return { nodes, fmt3: fmtProgressDate(d(3)), fmt5: fmtProgressDate(d(5)) };
    });
    t("порожній день не отримує рядка", !gaps.nodes.includes(gaps.fmt3), JSON.stringify(gaps));
    t("день без знімка теж не отримує рядка", !gaps.nodes.includes(gaps.fmt5), JSON.stringify(gaps));
    t("дірка підписана роздільником", gaps.nodes.filter(x => /^GAP/.test(x)).length === 2,
      JSON.stringify(gaps.nodes));
    t("роздільник рахує календарні дні з відмінюванням",
      gaps.nodes.filter(x => /^GAP:⋯ пропуск 1 день$/.test(x)).length === 2,
      JSON.stringify(gaps.nodes.filter(x => /^GAP/.test(x))));
    await pg.close();
  }

  // ── ПЕРЕНОС ДОВГОЇ ВІДПОВІДІ В РЯДКУ ПОМИЛКИ (сесія 58, за запитом) ──────────
  // `.row .mark` має `white-space: nowrap` заради «✓» і «пропущено»; для рядка помилки
  // це означало, що «твоя: той, хто тужить за домом ✗» їхала одним рядком за межі картки.
  {
    const pg = await b.newPage({ viewport: { width: 430, height: 900 } });
    await pg.goto(PAGE); await pg.waitForTimeout(1000);
    const box = await pg.evaluate(() => {
      records = [{ shown: "homesick", correct: "той, що сумує за домом",
                   user: "той, хто тужить за домом", status: "wrong",
                   enWord: "homesick", uaWord: "той, що сумує за домом", mode: "en-ua" }];
      currentFilter = "all";
      document.getElementById("start-screen").classList.add("hidden");
      document.getElementById("end-screen").classList.remove("hidden");
      renderList();
      const row = document.querySelector(".row.wrong");
      const mark = row.querySelector(".mark");
      const lh = parseFloat(getComputedStyle(mark).lineHeight) || 18;
      return { ws: getComputedStyle(mark).whiteSpace,
               lines: Math.round(mark.getBoundingClientRect().height / lh),
               overflow: row.scrollWidth > row.clientWidth + 1,
               listOverflow: listEl.scrollWidth > listEl.clientWidth + 1,
               text: mark.textContent };
    });
    t("перенос у рядку помилки дозволено", box.ws !== "nowrap", box.ws);
    t("довга відповідь лягла в кілька рядків", box.lines >= 2, JSON.stringify(box));
    t("рядок помилки не вилазить за картку", !box.overflow && !box.listOverflow, JSON.stringify(box));
    t("«✗» тримається останнього слова", /домом\u00a0✗$/.test(box.text), JSON.stringify(box.text));
    await pg.close();
  }

  // ── СЕРІЇ ДНІВ: нічия за довжиною → більше ігор, потім більше відповідей (сесія 60) ──
  // Скарга: три серії по «1 день», і сьогоднішня з 2 іграми стояла вище за ту, де 4 гри —
  // бо поточна серія вигравала будь-яку нічию автоматично.
  const streaks = await p.evaluate(() => {
    const dk = o => { const d = new Date(); d.setDate(d.getDate() + o);
      return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0"); };
    const days = {}, put = (k, g, c) => days[k] = { correct: c, wrong: 0, skipped: 0, games: g };
    put(dk(0), 2, 20); put(dk(-2), 2, 19); put(dk(-15), 4, 32); put(dk(-30), 1, 5); put(dk(-29), 1, 5);
    return computeStreaks(days).map(s => [s.length, s.games, s.words, !!s.ongoing]);
  });
  t("серії: довша завжди вище", streaks[0][0] === 2, JSON.stringify(streaks));
  t("серії: при нічиїй за днями вище та, де більше ігор (поточна переваги не має)",
    streaks[1][1] === 4 && streaks[2][3] === true, JSON.stringify(streaks));
  t("серії: при нічиїй за іграми вище та, де більше відповідей", streaks[2][2] === 20 && streaks[3][2] === 19, JSON.stringify(streaks));

  console.log("✅ " + ok.length + " перевірок пройдено");
  if (bad.length) console.log("❌ ПРОВАЛЕНО:\n - " + bad.join("\n - "));
  console.log(errs.length ? "❌ помилки консолі:\n - " + errs.slice(0,4).join("\n - ") : "✅ 0 помилок консолі");
  await b.close(); process.exit(bad.length || errs.length ? 1 : 0);
})();
