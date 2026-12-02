// Запуск: node sim-balance.js [K_min K_max N_min N_max] — напр. node sim-balance.js 5 12 2 5 (сесія 79, 02.12.2026).
// Обрано BAL_K = [5, 12], BAL_N = [2, 5] (index.html, balanceModel). Параметри моделі — константи нижче.
// Симуляція балансу походу: «Знаю» (перевірки режимами) / «Вивчаю» / Нові, з межами на 30 і зміною діапазонів.
// Агрегатна модель: слоти черги розподіляються за обсягом роботи (balanceModel) у межах лімітів.
const LIM = { k: [Number(process.argv[2] || 5), Number(process.argv[3] || 10)], n: [Number(process.argv[4] || 2), Number(process.argv[5] || 5)] };
const M_PER_DAY = 58, Q = 30;                 // ~2 походи по 29 монстрів
const P_L = 0.75, P_CHK = 0.72, P_NEW = 0.55;  // нові засвоюються гірше: перша зустріч і серія s0 — нижча точність
const LV = { A1: 937, A2: 1388, B1: 3336, B2: 3993, C1: 3166, C2: 979 };
const RANGES = [["A1", "A2", "B1"], ["A2", "B1", "B2"], ["B1", "B2", "C1"], ["B2", "C1", "C2"]];
const MODES = [[1, .006], [2, .47], [3, .30], [4, .215], [5, .009]];
const avgModes = MODES.reduce((a, [m, w]) => a + m * w, 0);
let rng = 7; const rnd = () => (rng = (rng * 1103515245 + 12345) % 2147483648) / 2147483648;
// стан
let L = [0.40 * 2183, 0.35 * 2183, 0.25 * 2183];   // серії 0/1/2
let Kmodes = 1092 * avgModes, Kwords = 1092, C = 0;
let ri = 0, newByLv = { A1: 0, A2: 0, B1: 2445, B2: 0, C1: 0, C2: 0 };   // залишок нових у межах діапазону (спрощено — у B1)
const newInRange = () => RANGES[ri].reduce((a, l) => a + newByLv[l], 0);
function alloc() {
  const p = P_L, T0 = (1 - p ** 3) / ((1 - p) * p ** 3);
  const E = s => { const m = 3 - s; return (1 - p ** m) / (1 - p) + (1 - p ** m) * T0; };
  const wA = Kmodes / P_CHK, wB = L[0] * E(0) + L[1] * E(1) + L[2] * E(2), wC = newInRange();
  const W = wA + wB + wC || 1;
  let k = Math.round(Q * wA / W), n = Math.floor(Q * wC / W);
  k = Math.max(LIM.k[0], Math.min(LIM.k[1], k)); n = Math.max(LIM.n[0], Math.min(LIM.n[1], n));
  if (Kwords < 1) k = 0; if (newInRange() < 1) n = 0;
  return { k, n, l: Q - k - n };
}
const rows = []; let learnedDay = 0, closedDay = 0, newDay = 0, sw = [];
for (let day = 1; day <= 360; day++) {
  learnedDay = closedDay = newDay = 0;
  let left = M_PER_DAY;
  while (left > 0) {
    const a = alloc(), slots = Math.min(left, Q); left -= slots;
    const f = slots / Q;
    // перевірки «Знаю»
    for (let i = 0; i < Math.round(a.k * f); i++) {
      if (Kwords < 1) break;
      if (rnd() < P_CHK) { Kmodes -= 1; const closeP = 1 / Math.max(1, Kmodes / Kwords); if (rnd() < closeP) { Kwords -= 1; C += 1; closedDay++; } }
    }
    // нові: перша зустріч → «Вивчаю» (s1 якщо вгадав, s0 якщо ні)
    for (let i = 0; i < Math.round(a.n * f); i++) {
      const lv = RANGES[ri].find(l => newByLv[l] >= 1); if (!lv) break;
      newByLv[lv] -= 1; newDay++;
      if (rnd() < P_NEW) L[1] += 1; else L[0] += 1;
    }
    // «Вивчаю»
    for (let i = 0; i < Math.round(a.l * f); i++) {
      const tot = L[0] + L[1] + L[2]; if (tot < 1) break;
      const r = rnd() * tot, s = r < L[0] ? 0 : r < L[0] + L[1] ? 1 : 2;
      const p = s === 0 ? P_NEW + 0.1 : P_L;          // s0 — частіше «свіжі» й важкі
      L[s] -= 1;
      if (rnd() < p) { if (s === 2) { Kwords += 1; Kmodes += avgModes; learnedDay++; } else L[s + 1] += 1; }
      else L[0] += 1;
    }
  }
  // зміна діапазону: нових у межах < 750 → наступний діапазон (рівень, що виходить, лишає нові поза діапазоном)
  if (newInRange() < 750 && ri < RANGES.length - 1) {
    const out = RANGES[ri].find(l => !RANGES[ri + 1].includes(l)), inn = RANGES[ri + 1].find(l => !RANGES[ri].includes(l));
    newByLv[inn] = LV[inn]; ri++; sw.push("день " + day + ": → " + RANGES[ri].join("-") + " (+" + LV[inn] + " нових)");
  }
  if (day % 30 === 0 || day === 1) {
    const a = alloc();
    rows.push([day, RANGES[ri].join("-"), Math.round(newInRange()), Math.round(L[0] + L[1] + L[2]), Math.round(Kwords), Math.round(C),
      a.k + "/" + a.l + "/" + a.n, newDay, learnedDay, closedDay]);
  }
}
console.log("Межі на 30: «Знаю» " + LIM.k.join("–") + ", нові " + LIM.n.join("–") + "; " + M_PER_DAY + " монстрів/день");
console.log("день | діапазон | нових у діап. | Вивчаю | Знаю(відкр.) | 🔒 | черга К/В/Н | +нових/день | →Знаю/день | 🔒/день");
rows.forEach(r => console.log(r.join(" | ")));
console.log(sw.join("\n"));
