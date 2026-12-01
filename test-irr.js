// Тест режиму «🔤 Irr — неправильні дієслова» (сесія 79): пул, показ, перевірка двох форм, панель помилки.
// Запуск: npm i playwright-core && node test-irr.js   (у хмарі — PW_CHROME / PW_CORE, див. handoff «📌 СЕСІЯ 79»)
const fs = require("fs"), path = require("path");
const PAGE = "file://" + path.join(__dirname, "index.html");
function chromium(){ for (const t of [process.env.PW_CORE,"playwright-core"].filter(Boolean)) { try { return require(t).chromium; } catch(e){} }
  console.log("⚠️  npm i playwright-core"); process.exit(2); }
function exe(){ const d=fs.readdirSync("/opt/pw-browsers").find(x=>/^chromium-\d/.test(x));
  if(!d){console.log("⚠️  немає Chromium");process.exit(2);} return "/opt/pw-browsers/"+d+"/chrome-linux/chrome"; }

(async () => {
  const b = await chromium().launch({ executablePath: process.env.PW_CHROME || exe(), args:["--no-sandbox"] });
  const p = await b.newPage({ viewport:{width:1500,height:950} }); const errs=[];
  p.on("pageerror", e=>errs.push(e.message));
  await p.goto(PAGE); await p.evaluate(()=>localStorage.clear()); await p.reload(); await p.waitForTimeout(1200);
  const ok=[],bad=[]; const t=(n,c,x="")=>(c?ok:bad).push(n+(x?" — "+x:""));

  const d = await p.evaluate(() => ({ verbs: IRREGULAR_VERBS.length, pool: buildEnIrrPool().length,
    allVerbCards: buildEnIrrPool().every(i => /(ти|тися|тись|ться)(\s*\(.*\))?$/.test(irrUa(i)) || /^to /.test(getEn(WORDS[i])[0])) }));
  t("дані IRREGULAR_VERBS є (≥140)", d.verbs >= 140, String(d.verbs));
  t("пул режиму ≥ 110 дієслів з карткою", d.pool >= 110, String(d.pool));
  t("кожне дієслово пулу — картка-дієслово", d.allVerbCards);

  await p.click("#more-toggle"); await p.waitForTimeout(200);
  t("кнопка 🔤 Irr в «Інших режимах»", await p.isVisible("#btn-en-irr"));
  await p.click("#btn-en-irr"); await p.waitForTimeout(500);
  const q = await p.evaluate(() => ({ mode, shown: currentShown, v: irrVerbOf(currentWordIndex), ua: document.getElementById("word-trans").textContent, ph: answerEl.placeholder }));
  t("гра в режимі en-irr, показано 1-шу форму", q.mode === "en-irr" && q.v && q.shown === q.v.v1, JSON.stringify(q).slice(0, 120));
  t("під словом — укр. переклад", !!q.ua.trim(), q.ua);
  t("плейсхолдер — «минулий або 3-тя форма…»", /минулий/.test(q.ph), q.ph);
  // 01.12: форми без Enter і в будь-якому порядку; біля форм — переклад; транскрипція й 🔊 — коли форма відкрита
  const step = await p.evaluate(() => { const i = [...irrVerbMap()].find(([, v]) => v.v1 === "eat")[0]; currentWordIndex = i; currentWord = WORDS[i]; currentShown = "eat"; irrGot = []; irrRender(); return i; });
  const tr = await p.evaluate(() => [...document.querySelectorAll("#irr-forms .irr-row em")].map(e => e.textContent));
  t("переклад біля кожної форми (їсти / їв / з'їдений)", tr.join("|") === "їсти|їв|з'їдений", tr.join("|"));
  const sc0 = await p.evaluate(() => +document.getElementById("score").textContent);
  await p.type("#answer", "eaten"); await p.waitForTimeout(200);   // спершу 3-тя форма — без Enter
  const s1 = await p.evaluate(() => { const r = document.querySelectorAll("#irr-forms .irr-row")[2]; return { got: irrGot.join(","), val: answerEl.value, ipa: (r.querySelector("i") || {}).textContent, say: !!r.querySelector(".irr-say"), ph: answerEl.placeholder }; });
  t("«eaten» набрано без Enter → у рядок 3-тя форма, з транскрипцією й 🔊", s1.got === ",eaten" && s1.val === "" && s1.ipa === "/ˈitən/" && s1.say && /минулий/.test(s1.ph), JSON.stringify(s1));
  await p.keyboard.press("Enter"); await p.waitForTimeout(150);   // звичка «слово + Enter» — не має пропустити
  t("Enter одразу після автозарахування — ігнор (не пропуск)", await p.evaluate(i => currentWordIndex === i && !awaitingAfterWrong, step));
  await p.type("#answer", "ate"); await p.waitForTimeout(300);
  const s2 = await p.evaluate(i => ({ score: +document.getElementById("score").textContent, moved: currentWordIndex !== i, got: irrGot.length }), step);
  t("«ate» → слово зараховано, нове слово з порожньою таблицею", s2.score === sc0 + 1 && s2.moved && s2.got === 0, JSON.stringify(s2));

  const chk = await p.evaluate(() => {
    const at = v1 => [...irrVerbMap()].find(([, v]) => v.v1 === v1)[0];
    const r = (v1, inp) => { const i = at(v1); if (!inp.startsWith("gotten")) irrGot = []; mode = "en-irr"; currentWordIndex = i; currentWord = WORDS[i]; return isCorrect(inp); };
    return { see: r("see", "saw seen"), comma: r("see", "Saw, seen"), be: r("be", "were been"), get: r("get", "got gotten") && r("get", "got got"),
      swap: r("see", "seen saw"), one: r("see", "saw"), dive: (irrGot = ["got"], r("get", "gotten")), lie: irrUa(at("lie")) };
  });
  t("приймає «saw seen», кому й регістр", chk.see && chk.comma);
  t("варіанти форм (was/were, gotten/got)", chk.be && chk.get);
  t("порядок довільний («seen saw» ✓), одна форма без таблиці — ✗", chk.swap && !chk.one);
  t("get: «got» у таблиці, далі «gotten» — ✓", chk.dive);
  t("lie → «лежати» (уточнення сенсу)", chk.lie === "лежати", chk.lie);

  await p.evaluate(() => { const i = [...irrVerbMap()].find(([, v]) => v.v1 === "see")[0]; currentWordIndex = i; currentWord = WORDS[i]; currentShown = "see"; });
  await p.fill("#answer", "seed seed"); await p.keyboard.press("Enter"); await p.waitForTimeout(400);
  const corr = await p.evaluate(() => (document.getElementById("correction-answer") || {}).textContent || "");
  t("панель помилки: 3 форми з підписами й перекладом", /Теперішній/.test(corr) && /saw/.test(corr) && /seen/.test(corr) && /бачив/.test(corr), corr);

  await p.evaluate(() => { setMode("en-ua"); });
  t("інші режими повертають плейсхолдер «Переклад»", await p.evaluate(() => { nextWord && nextWord(); return answerEl.placeholder; }) === "Переклад");

  // 01.12: прогрес форм — окремо (oxford_irr_v1); помилка у формах НЕ викидає картку зі «Знаю»
  const sep = await p.evaluate(() => {
    const i = [...irrVerbMap()].find(([, v]) => v.v1 === "go")[0];
    for (let k = 0; k < 3; k++) updateMastery(i, true);
    setMode("en-irr"); currentWordIndex = i; currentWord = WORDS[i]; currentShown = "go"; irrGot = []; awaitingAfterWrong = false;
    recordAnswer("goed goed", "wrong");
    return { known: isKnownIdx(i), irr: loadIrr().go, backup: BACKUP_KEYS.includes("oxford_irr_v1") };
  });
  t("помилка у формах: картка лишається у «Знаю», серія форм — 0", sep.known && sep.irr && sep.irr.s === 0 && sep.irr.w === 1, JSON.stringify(sep));
  t("ключ oxford_irr_v1 — у бекапі", sep.backup);

  console.log(bad.length ? "❌ " + bad.length + " помилок:\n" + bad.map(x => "   • " + x).join("\n") : "");
  console.log("✅ " + ok.length + " перевірок пройдено");
  console.log(errs.length ? "❌ помилки сторінки:\n" + errs.join("\n") : "✅ 0 помилок сторінки");
  await b.close(); process.exit(bad.length || errs.length ? 1 : 0);
})();
