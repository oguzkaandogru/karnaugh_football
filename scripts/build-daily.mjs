// ============================================================
// Karnaugh Football: günün tahtası takvimi → data/daily.json
// Tüm uygun tahtaları sayar, sonra her güne yakın günlerdekilere en az
// benzeyeni seçer. Mevcut günler korunur; yalnızca eksik günler eklenir.
// Çalıştır: node scripts/build-daily.mjs [başlangıç YYYY-AA-GG] [gün sayısı] [--force]
// ============================================================
import fs from "node:fs";
import * as E from "../js/engine.js";

const args = process.argv.slice(2), force = args.includes("--force");
const [start = new Date().toISOString().slice(0, 10), days = "365"] = args.filter(a => !a.startsWith("--"));
const root = new URL("../", import.meta.url);
const ds = new E.Dataset(JSON.parse(fs.readFileSync(new URL("data/players.json", root), "utf8")));
const pools = ds.levelPools("gunluk"), D = E.DIFFICULTY.gunluk;
const poolOf = t => pools[t] || E.AXIS[t].pool(ds);
const pairs = a => a.flatMap((x, i) => a.slice(i + 1).map(y => [x, y]));

const boards = E.DAILY_TEMPLATES.map(tpl => {
  const [P, Q, R] = tpl.map(t => pairs(poolOf(t))), out = [];
  for (const p of P) for (const q of Q) {
    if (tpl[0] === tpl[1] && String(p) >= String(q)) continue;
    // Erken eleme: ikili kesişim bile yetmiyorsa üçüncü eksene bakma
    if (p.some(u => q.some(v => E.pairCount(ds, tpl[0], u, tpl[1], v) < D.min))) continue;
    for (const r of R) {
      const inst = [p, q, r].map((vals, k) => ({ type: tpl[k], vals }));
      if (E.conflicts(ds, inst) || !E.dailyFits(ds, inst)) continue;
      let ok = true;
      for (let i = 0; i < E.CELLS && ok; i++) ok = E.cellCount(ds, inst, i) >= D.min && E.cellCount(ds, inst, i, D.famous) >= D.need;
      if (ok) out.push(inst);
    }
  }
  console.log(tpl.join(" × "), out.length, "uygun tahta");
  return out;
});

const file = new URL("data/daily.json", root);
const cal = force ? {} : JSON.parse(fs.readFileSync(file, "utf8"));
const lastSeen = new Map(), used = new Map();           // değer/çift → en son gün, tahta → en son gün
const keysOf = inst => inst.flatMap(a => [...a.vals.map(v => a.type + v), a.type + [...a.vals].sort().join("+")]);
const idOf = inst => inst.map(a => a.type + [...a.vals].sort().join("+")).sort().join(".");
const mark = (inst, n) => { for (const k of keysOf(inst)) lastSeen.set(k, n); used.set(idOf(inst), n); };
// Lig×ülke×kupa ile lig×lig×ülke dönüşümlü; haftada bir kulüplü (ya da iki kupalı) tahta
const has = (t, x) => t.includes(x), T = E.DAILY_TEMPLATES;
const usable = [
  boards.filter((_, k) => has(T[k], "league") && has(T[k], "trophy")).flat(),
  boards.filter((_, k) => has(T[k], "league") && !has(T[k], "trophy")).flat(),
  boards.filter((_, k) => !has(T[k], "league")).flat(),
];
const REUSE = 90; // aynı tahta en erken bu kadar gün sonra yeniden çıkabilir
for (let n = 0; n < +days; n++) {
  const d = new Date(Date.parse(start + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  if (cal[d]) { mark(E.parseCode(ds, cal[d]), n); continue; }
  const r = E.rng(+d.replaceAll("-", "")); for (let k = 0; k < 5; k++) r();
  let best = null, bs = Infinity;
  const day = Date.parse(d + "T00:00:00Z") / 864e5;
  for (const inst of usable[day % 7 === 0 ? 2 : day % 2]) {
    if (used.has(idOf(inst)) && n - used.get(idOf(inst)) < REUSE) continue;
    let s = r() * 0.3;
    for (const k of keysOf(inst)) if (lastSeen.has(k)) s += (k.includes("+") ? 3 : 1) / (n - lastSeen.get(k));
    if (s < bs) { bs = s; best = inst; }
  }
  if (!best) { console.log(d, "için yeni tahta kalmadı"); break; }
  mark(best, n);
  // Eksenlerin yeri ve sırası karışsın
  const mix = best.map(a => ({ type: a.type, vals: r() < 0.5 ? a.vals : [...a.vals].reverse() }));
  for (let k = 2; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [mix[k], mix[j]] = [mix[j], mix[k]]; }
  cal[d] = E.serialize(mix);
}
const sorted = Object.fromEntries(Object.entries(cal).sort(([a], [b]) => (a < b ? -1 : 1)));
fs.writeFileSync(file, JSON.stringify(sorted, null, 1) + "\n");
console.log(Object.keys(sorted).length, "gün yazıldı");
