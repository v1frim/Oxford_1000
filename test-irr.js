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
  t("плейсхолдер — «минулий час…»", /минулий/.test(q.ph), q.ph);
  t("таблиця форм: Теперішній = v1, Минулий / 3-тя — «…»", await p.evaluate(() => { const r = [...document.querySelectorAll("#irr-forms .irr-row b")].map(b => b.textContent);
    return r.length === 3 && r[0] === currentShown && r[1] === "…" && r[2] === "…"; }));
  // покроково: V2 (Enter) → у таблицю, крок 1; V3 → зараховано, наступне слово
  const step = await p.evaluate(() => { const i = [...irrVerbMap()].find(([, v]) => v.v1 === "eat")[0]; currentWordIndex = i; currentWord = WORDS[i]; currentShown = "eat"; irrStep = 0; irrGot = []; irrRender(); return i; });
  const sc0 = await p.evaluate(() => +document.getElementById("score").textContent);
  await p.fill("#answer", "ate"); await p.keyboard.press("Enter"); await p.waitForTimeout(200);
  const s1 = await p.evaluate(() => ({ step: irrStep, row: document.querySelectorAll("#irr-forms .irr-row b")[1].textContent, ph: answerEl.placeholder, aw: awaitingAfterWrong }));
  t("«ate» + Enter → у таблицю, далі 3-тя форма (без помилки)", s1.step === 1 && s1.row === "ate" && /3-тя/.test(s1.ph) && !s1.aw, JSON.stringify(s1));
  await p.fill("#answer", "eaten"); await p.waitForTimeout(200);
  t("набір без Enter нічого не зараховує", await p.evaluate(() => irrStep === 1 && answerEl.value === "eaten"));
  await p.keyboard.press("Enter"); await p.waitForTimeout(300);
  const s2 = await p.evaluate(i => ({ score: +document.getElementById("score").textContent, moved: currentWordIndex !== i, step: irrStep }), step);
  t("«eaten» → слово зараховано, нове слово з кроку 0", s2.score === sc0 + 1 && s2.moved && s2.step === 0, JSON.stringify(s2));

  const chk = await p.evaluate(() => {
    const at = v1 => [...irrVerbMap()].find(([, v]) => v.v1 === v1)[0];
    const r = (v1, inp) => { const i = at(v1); mode = "en-irr"; currentWordIndex = i; currentWord = WORDS[i]; return isCorrect(inp); };
    return { see: r("see", "saw seen"), comma: r("see", "Saw, seen"), be: r("be", "were been"), get: r("get", "got gotten") && r("get", "got got"),
      swap: r("see", "seen saw"), one: r("see", "saw"), lie: irrUa(at("lie")) };
  });
  t("приймає «saw seen», кому й регістр", chk.see && chk.comma);
  t("варіанти форм (was/were, gotten/got)", chk.be && chk.get);
  t("переставлені / одна форма — ✗", !chk.swap && !chk.one);
  t("lie → «лежати» (уточнення сенсу)", chk.lie === "лежати", chk.lie);

  await p.evaluate(() => { const i = [...irrVerbMap()].find(([, v]) => v.v1 === "see")[0]; currentWordIndex = i; currentWord = WORDS[i]; currentShown = "see"; });
  await p.fill("#answer", "seed seed"); await p.keyboard.press("Enter"); await p.waitForTimeout(400);
  const corr = await p.evaluate(() => (document.getElementById("correction-answer") || {}).textContent || "");
  t("панель помилки: see – saw – seen — бачити", /see – saw – seen/.test(corr) && /бачити/.test(corr), corr);

  await p.evaluate(() => { setMode("en-ua"); });
  t("інші режими повертають плейсхолдер «Переклад»", await p.evaluate(() => { nextWord && nextWord(); return answerEl.placeholder; }) === "Переклад");

  console.log(bad.length ? "❌ " + bad.length + " помилок:\n" + bad.map(x => "   • " + x).join("\n") : "");
  console.log("✅ " + ok.length + " перевірок пройдено");
  console.log(errs.length ? "❌ помилки сторінки:\n" + errs.join("\n") : "✅ 0 помилок сторінки");
  await b.close(); process.exit(bad.length || errs.length ? 1 : 0);
})();
