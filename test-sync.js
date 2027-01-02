// test-sync.js — ☁ синхронізація ПК ↔ телефон на ІМІТОВАНОМУ сервері Apps Script (маршрути Playwright): перше надсилання,
// налаштування телефону з посилання #sync=, автопідтягування без змін, конфлікт із питанням, знімок перед заміною.
const fs = require("fs"), path = require("path");
const PAGE = "file://" + path.join(__dirname, "index.html");
function chromium(){ for (const t of [process.env.PW_CORE,"playwright-core"].filter(Boolean)) { try { return require(t).chromium; } catch(e){} }
  console.log("⚠️  npm i playwright-core"); process.exit(2); }
function exe(){ const d=fs.readdirSync("/opt/pw-browsers").find(x=>/^chromium-\d/.test(x));
  if(!d){console.log("⚠️  немає Chromium");process.exit(2);} return "/opt/pw-browsers/"+d+"/chrome-linux/chrome"; }

const URL = 'https://script.google.com/macros/s/TEST/exec';
let server = { ts: 0, device: '', data: null }, plansSeen = null, puts = 0;
async function route(ctx) {
  await ctx.route('https://script.google.com/**', async r => {
    const req = r.request();
    if (req.method() === 'GET') { const u = new URL_(req.url()); if (u.searchParams.get('key') !== 'K') return r.fulfill({ body: JSON.stringify({ ok: false, error: 'bad key' }) });
      return r.fulfill({ contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ok: true, ...server }) }); }
    const b = JSON.parse(req.postData());
    if (b.key !== 'K') return r.fulfill({ body: JSON.stringify({ ok: false, error: 'bad key' }) });
    if (!b.force && server.ts !== b.base) return r.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ok: false, conflict: true, ts: server.ts }) });
    server = { ts: Date.now() + (++puts), device: b.device, data: b.data }; plansSeen = b.plans;
    r.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ ok: true, ts: server.ts }) });
  });
}
const URL_ = URL.constructor === String ? globalThis.URL : globalThis.URL;
(async () => {
  const b = await chromium().launch({ executablePath: process.env.PW_CHROME || exe(), args: ["--no-sandbox"] });
  const mk = async (ua) => { const ctx = await b.newContext({ userAgent: ua }); await route(ctx); const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { p._dlg = (p._dlg || []).concat(d.message().slice(0, 60)); d.accept(); }); p.errs = errs; return p; };
  let bad = 0; const ok = (n, c, x) => { if (!c) bad++; console.log((c ? '✅ ' : '❌ ') + n + (c ? '' : ' — ' + JSON.stringify(x))); };
  const pc = await mk('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120');
  await pc.goto(PAGE); await pc.waitForTimeout(800);
  await pc.evaluate(() => { localStorage.setItem('oxford_xp_v1', '4042'); localStorage.setItem('oxford_sync_v1', JSON.stringify({ url: 'https://script.google.com/macros/s/TEST/exec', key: 'K', lastTs: 0, lastHash: '' })); });
  await pc.reload(); await pc.waitForTimeout(3500);
  ok('ПК: перше надсилання на порожній сервер', server.data && server.data.oxford_xp_v1 === '4042' && /ПК/.test(server.device), server);
  ok('ПК: плани для таблиці передано', plansSeen && typeof plansSeen === 'object', plansSeen);
  const st = await pc.evaluate(() => document.getElementById('sync-btn').dataset.st); ok('ПК: статус ok', st === 'ok', st);
  // посилання для телефону
  const link = await pc.evaluate(() => { const c = JSON.parse(localStorage.getItem('oxford_sync_v1')); return location.origin + location.pathname + '#sync=' + encodeURIComponent(c.url) + '|' + encodeURIComponent(c.key); });
  const ph = await mk('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Mobile');
  await ph.goto(link.replace('file://', 'file://')); await ph.waitForTimeout(4500);
  const phx = await ph.evaluate(() => [localStorage.getItem('oxford_xp_v1'), location.hash, !!localStorage.getItem('oxford_sync_v1')]);
  ok('Телефон: з посилання налаштувався, спитав і завантажив прогрес ПК', phx[0] === '4042' && phx[1] === '' && phx[2], [phx, ph._dlg]);
  // телефон грає: міняємо дані → надсилає
  await ph.evaluate(() => localStorage.setItem('oxford_xp_v1', '4100'));
  await ph.evaluate(() => syncNow(false)); await ph.waitForTimeout(1500);
  ok('Телефон: зміни пішли на сервер', server.data.oxford_xp_v1 === '4100' && /телефон/.test(server.device), server.device);
  // ПК без змін — підтягує сам, без питань
  pc._dlg = [];
  await pc.evaluate(() => syncNow(false)); await pc.waitForTimeout(3000);
  const pcx = await pc.evaluate(() => localStorage.getItem('oxford_xp_v1'));
  ok('ПК: без локальних змін підтягнув прогрес телефону сам (без діалогів)', pcx === '4100' && !(pc._dlg || []).length, [pcx, pc._dlg]);
  // конфлікт: обидва змінили
  await pc.evaluate(() => localStorage.setItem('oxford_xp_v1', '4200'));
  await ph.evaluate(() => localStorage.setItem('oxford_xp_v1', '4300'));
  await ph.evaluate(() => syncNow(false)); await ph.waitForTimeout(1500);
  pc._dlg = [];
  await pc.evaluate(() => syncNow(true)); await pc.waitForTimeout(3000);
  const c2 = await pc.evaluate(() => localStorage.getItem('oxford_xp_v1'));
  ok('Конфлікт: ПК спитав (діалог) і після ОК узяв новіше з телефону', c2 === '4300' && (pc._dlg || []).some(m => /новіший/.test(m)), [c2, pc._dlg]);
  const prev = await pc.evaluate(async () => (await idbGet('sync_prev')).data.oxford_xp_v1);
  ok('Знімок перед заміною збережено (4200 можна повернути)', prev === '4200', prev);
  ok('Без помилок сторінки', !pc.errs.length && !ph.errs.length, [pc.errs, ph.errs]);
  await b.close();
  console.log(bad ? '❌ ПРОВАЛЕНО: ' + bad : '✅ синхронізація — усе гаразд'); process.exit(bad ? 1 : 0);
})();
