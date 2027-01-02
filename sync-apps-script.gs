/**
 * Oxford_1000 — сервер синхронізації ПК ↔ телефон (Google Apps Script при Google-таблиці).
 *
 * Що робить:
 *   1) зберігає ОДИН знімок прогресу гри (ті самі дані, що й файл копії) у файлі на Google Диску власника;
 *   2) у аркуш «Англійська» цієї таблиці пише, скільки ПЛАНІВ виконано за кожен день
 *      (план = 4 пункти термометра в грі = 1 раз вивчення англійської). Рядок на дату оновлюється, не дублюється.
 *
 * Як поставити (один раз):
 *   1. Створити НОВУ ОКРЕМУ Google-таблицю (напр. «Англійська — Oxford_1000»; НЕ робочу таблицю з накладними —
 *      англійська й робота не змішуються) → у ній Розширення → Apps Script.
 *   2. Вставити цей код замість вмісту Code.gs, у SECRET вписати свій довгий випадковий ключ. Зберегти.
 *   3. Розгорнути → Нове розгортання → тип «Веб-застосунок»:
 *        Виконувати як: «Я»;  Доступ: «Будь-хто».  → Розгорнути → дозволити доступ.
 *   4. Скопіювати URL веб-застосунку (…/exec).
 *   5. На сайті на ПК: кнопка ☁ у доці → вставити URL і той самий ключ.
 *      Потім ☁ → «2 — посилання для телефону» → відкрити це посилання на телефоні.
 *
 * ⚠️ Після ЗМІНИ коду — Розгорнути → Керувати розгортаннями → ✎ → Версія: «Нова» (URL лишається той самий).
 */
const SECRET = 'ЗАМІНИ_НА_СВІЙ_ДОВГИЙ_КЛЮЧ';
const FILE_NAME = 'oxford_1000_sync.json';
const SHEET_NAME = 'Англійська';

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.key !== SECRET) return out_({ ok: false, error: 'bad key' });
  const st = readState_();
  if (p.op === 'meta') return out_({ ok: true, ts: st.ts || 0, device: st.device || '' });
  return out_({ ok: true, ts: st.ts || 0, device: st.device || '', data: st.data || null });
}

function doPost(e) {
  let b;
  try { b = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false, error: 'bad json' }); }
  if (!b || b.key !== SECRET) return out_({ ok: false, error: 'bad key' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const st = readState_();
    // захист від перезапису: пристрій мусить бачити поточну версію (інакше — конфлікт, сайт спитає власника)
    if (!b.force && (st.ts || 0) !== (b.base || 0)) return out_({ ok: false, conflict: true, ts: st.ts || 0, device: st.device || '' });
    const ts = Date.now();
    writeState_({ ts: ts, device: b.device || '', data: b.data || {} });
    if (b.plans) writePlans_(b.plans);
    return out_({ ok: true, ts: ts });
  } finally {
    lock.releaseLock();
  }
}

function file_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('fileId');
  if (id) { try { return DriveApp.getFileById(id); } catch (x) {} }
  const it = DriveApp.getFilesByName(FILE_NAME);
  const f = it.hasNext() ? it.next() : DriveApp.createFile(FILE_NAME, '{}', 'application/json');
  props.setProperty('fileId', f.getId());
  return f;
}
function readState_() {
  try { return JSON.parse(file_().getBlob().getDataAsString('UTF-8') || '{}'); } catch (x) { return {}; }
}
function writeState_(st) {
  file_().setContent(JSON.stringify(st));
}

// { "2027-01-02": 3, ... } → рядки «Дата | Планів | Оновлено» (дата — текстом, щоб не плуталась із форматами)
function writePlans_(plans) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange('A:A').setNumberFormat('@');
    sh.appendRow(['Дата', 'Разів вивчення англійської (виконаних планів)', 'Оновлено']);
    sh.setFrozenRows(1);
  }
  sh.getRange('A:A').setNumberFormat('@');   // і в уже наявному аркуші — дата текстом, щоб рядок знаходився, а не дублювався
  const n = Math.max(0, sh.getLastRow() - 1);
  const dates = n ? sh.getRange(2, 1, n, 1).getDisplayValues().map(function (r) { return r[0]; }) : [];
  const now = new Date();
  Object.keys(plans).sort().forEach(function (d) {
    const v = Number(plans[d]) || 0;
    const i = dates.indexOf(d);
    if (i >= 0) {
      const cell = sh.getRange(i + 2, 2);
      if (Number(cell.getValue()) !== v) { cell.setValue(v); sh.getRange(i + 2, 3).setValue(now); }
    } else if (v > 0) {
      sh.appendRow([d, v, now]);
      dates.push(d);
    }
  });
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
