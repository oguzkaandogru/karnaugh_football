// ============================================================
// Karnaugh Football: oyun motoru (saf mantık, DOM yok)
// Hem tarayıcıda (ES modülü) hem Node testlerinde çalışır.
// Yerel ve online oyun aynı reducer'ı kullanır; online modda
// yalnızca ev sahibi reducer'ı çalıştırır, misafir durumu alır.
// ============================================================
import { SETTINGS, TROPHIES, LEAGUE_NAMES, LEAGUE_LOC, POSITIONS, CLUB_SHORT, NAT_SHORT, FEATURED_CLUBS, LEVEL_POOLS } from "./config.js";

// ---------- Tahta geometrisi ----------
// 2 satır × 4 sütun. Sütunlar Gray kodu sırasında: BC = 00, 01, 11, 10
export const GRAY = [[0, 0], [0, 1], [1, 1], [1, 0]];
export const CELLS = 8;
// Geçerli "kare"ler: 2 tam satır + 4 adet 2×2 (son ikisi sarmal: sütun 3 ve 0 komşu)
export const GROUPS = [
  [0, 1, 2, 3], [4, 5, 6, 7],
  [0, 1, 4, 5], [1, 2, 5, 6], [2, 3, 6, 7], [3, 0, 7, 4],
];
export const rc = i => [Math.floor(i / 4), i % 4];

// ---------- Veri ----------
export class Dataset {
  constructor(raw) {
    this.raw = raw;
    this.built = raw.built;
    this.clubs = raw.clubs;                // [{i, n, tr, lg, seasons}]
    this.clubByQ = new Map(raw.clubs.map((c, k) => [c.i, { ...c, k }]));
    this.nats = raw.nats;                  // {Q: {n, en, count}}
    this.players = raw.players.map(p => ({
      ...p,
      cq: new Set(p.c.map(k => raw.clubs[k].i)),
      key: norm(p.n),
      keys: [norm(p.n), ...(p.a || []).map(norm)],
    }));
    this.byId = new Map(this.players.map(p => [p.i, p]));
    // Birleşik Krallık belirsizdir (İngiltere/İskoçya/Galler ayrı yarışır): eksen olarak kullanılmaz
    this.natPool = Object.entries(raw.nats).filter(([q, v]) => v.count >= SETTINGS.minNatCount && q !== "Q145")
      .sort((a, b) => b[1].count - a[1].count).map(([q]) => q);  // kalabalıktan aza: seçimde öne alınır
    const featured = raw.clubs.filter(c => FEATURED_CLUBS[c.i]).map(c => c.i);
    this.clubPool = featured.length >= 8 ? featured : raw.clubs.filter(c => c.seasons >= SETTINGS.minClubSeasons).map(c => c.i);
    this.trophyPool = Object.keys(TROPHIES).filter(k => this.players.filter(p => p.t.includes(k)).length >= SETTINGS.minTrophyCount);
  }
  // Seviyeye göre kriter havuzları: kulüp, kupa, milliyet (bkz. config.js LEVEL_POOLS)
  levelPools(level) {
    const L = LEVEL_POOLS[level];
    if (!L) return null;
    (this._lvl ||= new Map());
    if (this._lvl.has(level)) return this._lvl.get(level);
    let club;
    if (Array.isArray(L.clubs)) club = L.clubs.filter(q => this.clubByQ.has(q));
    else if (L.clubs === "wide") club = [...new Set([...this.clubPool, ...this.clubs.filter(c => c.seasons >= SETTINGS.minClubSeasons).map(c => c.i)])];
    else club = this.clubPool;
    const trophy = Array.isArray(L.trophies) ? L.trophies.filter(k => this.trophyPool.includes(k))
      : L.trophies === "all-but-uecl" ? this.trophyPool.filter(k => k !== "uecl") : this.trophyPool;
    const nat = Array.isArray(L.nats) ? this.natPool.filter(q => L.nats.includes(q)) : this.natPool.slice(0, L.natTop ?? Infinity);
    const out = { club, trophy, nat };
    this._lvl.set(level, out);
    return out;
  }
  // Bir eksen değerini sağlayan oyuncuların bit maskesi (hızlı kesişim için)
  mask(type, v) {
    const key = type + ":" + v;
    let m = this._masks?.get(key);
    if (m) return m;
    (this._masks ||= new Map());
    m = new Uint32Array((this.players.length + 31) >>> 5);
    const t = AXIS[type].test;
    this.players.forEach((p, k) => { if (t(p, v)) m[k >>> 5] |= 1 << (k & 31); });
    this._masks.set(key, m);
    return m;
  }
  famousMask(min) {
    const key = "famous:" + min;
    let m = this._masks?.get(key);
    if (m) return m;
    (this._masks ||= new Map());
    m = new Uint32Array((this.players.length + 31) >>> 5);
    this.players.forEach((p, k) => { if ((p.s || 0) >= min) m[k >>> 5] |= 1 << (k & 31); });
    this._masks.set(key, m);
    return m;
  }
  clubName(q) {
    if (CLUB_SHORT[q]) return CLUB_SHORT[q];
    const c = this.clubByQ.get(q);
    return c ? cleanClubName(c.tr || c.n) : q;
  }
  natName(q) { return NAT_SHORT[q] || this.nats[q]?.n || q; }
}

export function cleanClubName(n) {
  return n
    .replace(/\s*\((football|men's football|football club)\)$/i, "")
    .replace(/^(FC|AFC|AC|AS|SS|SSC|US|UC|ACF|RC|SV|VfL|VfB|TSG|RCD|CA|CD|UD|SD|RC|OGC|AJ|SC|FK|SK|NK|PFC|CF)\s+(?=\S{3,})/, "")
    .replace(/\s+(F\.C\.|FC|A\.F\.C\.|CF|C\.F\.|S\.K\.|J\.K\.|SK|FK|F\.K\.|Calcio|BC|CFC|HSC|OSC|SAD|S\.A\.D\.|1909|1913|1919|1907|04|05|1846|1896|1899|1900)$/g, "")
    .replace(/\s+(F\.C\.|FC|Calcio|CF)$/g, "")
    .trim();
}

// ---------- Eksen tanımları ----------
export const AXIS = {
  club: {
    pool: ds => ds.clubPool,
    test: (p, v) => p.cq.has(v),
    valid: (ds, v) => ds.clubByQ.has(v),
    long: (ds, v) => `${ds.clubName(v)} forması giydi`,
    short: (ds, v) => ds.clubName(v),
    icon: "club",
  },
  league: {
    pool: () => Object.keys(LEAGUE_NAMES),
    test: (p, v) => p.l.includes(v),
    valid: (ds, v) => !!LEAGUE_NAMES[v],
    long: (ds, v) => `${LEAGUE_LOC[v]} oynadı`,
    short: (ds, v) => LEAGUE_NAMES[v],
    icon: "league",
  },
  nat: {
    pool: ds => ds.natPool,
    test: (p, v) => p.nt === v,
    valid: (ds, v) => !!ds.nats[v],
    long: (ds, v) => `${ds.natName(v)} uyruklu`,
    short: (ds, v) => ds.natName(v),
    icon: "flag",
  },
  trophy: {
    pool: ds => ds.trophyPool,
    test: (p, v) => p.t.includes(v),
    valid: (ds, v) => !!TROPHIES[v],
    long: (ds, v) => TROPHIES[v].long,
    short: (ds, v) => TROPHIES[v].short,
    icon: "trophy",
  },
  pos: {
    pool: () => Object.keys(POSITIONS),
    test: (p, v) => !!p.p && p.p.includes(v),
    valid: (ds, v) => !!POSITIONS[v],
    long: (ds, v) => POSITIONS[v].long,
    short: (ds, v) => POSITIONS[v].short,
    icon: "pos",
  },
};

// Şablonlar: [A(satır), B, C] tipleri; sıralama üretimde karılır.
// İki milliyet ekseni aynı oyunda olmaz (ikisi birden sağlanamaz).
// Mevki ekseni ("pos") tahta üretiminde kullanılmıyor; eski tahta kodları açılabilsin diye tanımı duruyor.
export const TEMPLATES = [
  ["club", "club", "nat"],
  ["club", "nat", "trophy"],
  ["club", "club", "trophy"],
  ["club", "club", "club"],
  ["trophy", "trophy", "club"],
  ["trophy", "trophy", "nat"],
  ["league", "trophy", "club"],
  ["league", "league", "trophy"],
  ["league", "nat", "trophy"],
  ["league", "league", "nat"],
  ["league", "league", "club"],
];
// Şablon ağırlıkları: kulüp içeren şablonlar daha sık denenir (daha zor çözülürler, daha eğlencelidirler)
const WEIGHTS = TEMPLATES.map(t => 1 + 2 * t.filter(x => x === "club").length);
const WSUM = WEIGHTS.reduce((a, b) => a + b, 0);
function pickWeighted(r) {
  let x = r() * WSUM;
  for (let k = 0; k < TEMPLATES.length; k++) { x -= WEIGHTS[k]; if (x < 0) return TEMPLATES[k]; }
  return TEMPLATES[TEMPLATES.length - 1];
}
const EXCLUSIVE = new Set(["nat", "pos"]); // aynı oyuncuda iki farklı değer olmaz

// ---------- Rastgelelik (tohumlanabilir) ----------
export function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const pick = (arr, r) => arr[Math.floor(r() * arr.length)];

export function conflicts(ds, inst) {
  const all = inst.flatMap(a => a.vals.map(v => a.type + ":" + v));
  if (new Set(all).size !== all.length) return true;
  const types = inst.map(a => a.type);
  for (const t of EXCLUSIVE) if (types.filter(x => x === t).length > 1) return true;
  const clubs = inst.filter(a => a.type === "club").flatMap(a => a.vals);
  const leagues = inst.filter(a => a.type === "league").flatMap(a => a.vals);
  const trophies = inst.filter(a => a.type === "trophy").flatMap(a => a.vals);
  // Kulübün kendi ligi lig ekseninde olmasın (kare bedavaya düşer)
  for (const c of clubs) if (leagues.includes(ds.clubByQ.get(c)?.lg)) return true;
  // "X ligi şampiyonu" ile "X liginde oynadı" birlikte olmasın
  for (const t of trophies) if (t.startsWith("c_") && leagues.includes(t.slice(2))) return true;
  return false;
}

export function cellPlayers(ds, inst, i) {
  const [r, c] = rc(i);
  const [A, B, C] = inst;
  const a = A.vals[r], b = B.vals[GRAY[c][0]], cc = C.vals[GRAY[c][1]];
  const ta = AXIS[A.type].test, tb = AXIS[B.type].test, tc = AXIS[C.type].test;
  return ds.players.filter(p => ta(p, a) && tb(p, b) && tc(p, cc));
}

// İki eksen değerinin ortak oyuncu sayısı (önbellekli)
export function pairCount(ds, t1, v1, t2, v2) {
  const key = t1 < t2 || (t1 === t2 && v1 < v2) ? `${t1}:${v1}|${t2}:${v2}` : `${t2}:${v2}|${t1}:${v1}`;
  (ds._pairs ||= new Map());
  let n = ds._pairs.get(key);
  if (n !== undefined) return n;
  const a = ds.mask(t1, v1), b = ds.mask(t2, v2);
  n = 0;
  for (let k = 0; k < a.length; k++) { const x = a[k] & b[k]; if (x) n += popcount(x); }
  ds._pairs.set(key, n);
  return n;
}

function popcount(x) { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24; }
// famous: yalnızca bilinirlik eşiğini (Wikipedia dil sayısı) geçen oyuncuları say
export function cellCount(ds, inst, i, famous = 0) {
  const [r, c] = rc(i);
  const [A, B, C] = inst;
  const a = ds.mask(A.type, A.vals[r]), b = ds.mask(B.type, B.vals[GRAY[c][0]]), cc = ds.mask(C.type, C.vals[GRAY[c][1]]);
  const f = famous ? ds.famousMask(famous) : null;
  let n = 0;
  for (let k = 0; k < a.length; k++) { const x = a[k] & b[k] & cc[k] & (f ? f[k] : -1); if (x) n += popcount(x); }
  return n;
}
export function cellCounts(ds, inst) {
  return Array.from({ length: CELLS }, (_, i) => cellCount(ds, inst, i));
}

// Zorluk seviyeleri. Her karede:
//   min:  en az bu kadar doğru cevap (toplam seçenek)
//   need: bunlardan en az bu kadarı tanınmış olmalı (Wikipedia'da en az "famous" dilde sayfası olan)
// Kriter havuzları (hangi kulüp/kupa/ülke çıkabilir) config.js LEVEL_POOLS'ta.
export const DIFFICULTY = {
  kolay: { min: 12, famous: 30, need: 6 },   // her karede ≥12 cevap, ≥6 tanesi çok bilinen
  normal: { min: 8, famous: 20, need: 4 },
  zor: { min: 5, famous: 0, need: 0 },
  gunluk: { min: 7, famous: 30, need: 5 },  // günün tahtası: kolay havuzu + DAILY_TEMPLATES
};
function poolOf(ds, type, level) {
  const lp = level ? ds.levelPools(level) : null;
  if (lp && lp[type]) return lp[type];
  return AXIS[type].pool(ds);
}

// Rastgele, her karesi çözülebilir kriter üretimi
export function generate(ds, seed = Date.now(), opts = {}) {
  const r = rng(seed);
  const lvl = DIFFICULTY[opts.level] || null;
  const min = opts.minAnswers ?? lvl?.min ?? SETTINGS.minAnswersPerCell;
  const max = opts.maxAttempts ?? SETTINGS.maxGenAttempts;
  // Şablonu seçip onunla birkaç yüz kez değer dener: böylece zor çözülen (kulüplü) şablonlar
  // da ağırlıklarına yakın sıklıkta çıkar, kolay çözülenler (lig + lig + milliyet) baskın olmaz.
  const perTpl = opts.perTemplate ?? 200;
  let tpl = null;
  for (let n = 0; n < max; n++) {
    if (n % perTpl === 0) tpl = opts.templates ? pick(opts.templates, r) : pickWeighted(r);
    const inst = [];
    let ok = true;
    for (const type of tpl) {
      let pool = poolOf(ds, type, lvl ? opts.level : null);
      // Yönlendirme: önceki eksenlerin her değeriyle yeterince ortak oyuncusu olan adaylar
      if (inst.length && r() < 0.85) {
        const T = min * 3;
        pool = pool.filter(v => inst.every(ax => ax.vals.every(u => pairCount(ds, type, v, ax.type, u) >= T)));
      }
      if (pool.length < 2) { ok = false; break; }
      // Milliyette kalabalık ülkeler daha sık (havuz sayıya göre sıralı, r² ile öne kayar)
      const pk = type === "nat" ? () => pool[Math.floor(r() ** 2 * pool.length)] : () => pick(pool, r);
      const a = pk();
      let b = pk(), g = 0;
      while (b === a && g++ < 30) b = pk();
      if (a === b) { ok = false; break; }
      inst.push({ type, vals: [a, b] });
    }
    if (!ok || conflicts(ds, inst) || (opts.accept && !opts.accept(inst))) continue;
    // Eksenleri karıştır (hangisinin satır olacağı rastgele)
    for (let k = inst.length - 1; k > 0; k--) { const j = Math.floor(r() * (k + 1)); [inst[k], inst[j]] = [inst[j], inst[k]]; }
    let feasible = true;
    for (let i = 0; i < CELLS && feasible; i++) {
      if (cellCount(ds, inst, i) < min) feasible = false;
      else if (lvl?.need && cellCount(ds, inst, i, lvl.famous) < lvl.need) feasible = false;
    }
    if (feasible) return inst;
  }
  return null;
}

// ---------- Oyun kodu ----------
// "club:Q1+Q2.trophy:ucl+wc.nat:Q43+Q155" → A(satır).B.C
export const serialize = inst => inst.map(a => `${a.type}:${a.vals.join("+")}`).join(".");

export function parseCode(ds, code) {
  const parts = String(code).trim().split(".");
  if (parts.length !== 3) throw new Error("Kod 3 eksenden oluşmalı.");
  const inst = parts.map(p => {
    const [type, vs] = p.split(":");
    if (!AXIS[type]) throw new Error(`Bilinmeyen eksen: ${type}`);
    const vals = (vs || "").split("+");
    if (vals.length !== 2 || vals[0] === vals[1]) throw new Error(`Geçersiz değerler: ${p}`);
    for (const v of vals) if (!AXIS[type].valid(ds, v)) throw new Error(`Tanınmayan değer: ${v}`);
    return { type, vals };
  });
  for (const t of EXCLUSIVE) if (inst.filter(a => a.type === t).length > 1) throw new Error("Aynı tipte iki dışlayıcı eksen olamaz.");
  return inst;
}

export function describeCell(ds, inst, i) {
  const [r, c] = rc(i);
  const [A, B, C] = inst;
  return [
    AXIS[A.type].long(ds, A.vals[r]),
    AXIS[B.type].long(ds, B.vals[GRAY[c][0]]),
    AXIS[C.type].long(ds, C.vals[GRAY[c][1]]),
  ];
}

// ---------- İsim arama ----------
export function norm(s) {
  return String(s || "")
    .toLocaleLowerCase("tr")
    .replaceAll("ı", "i").replaceAll("ß", "ss").replaceAll("ø", "o").replaceAll("æ", "ae").replaceAll("đ", "d").replaceAll("ł", "l")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Otomatik tamamlama: tüm veritabanında arar (yalnızca geçerli cevaplarda değil,
// böylece öneri listesi ipucu vermez). Popülerliğe göre sıralar.
export function search(ds, q, limit = 8) {
  const x = norm(q);
  if (x.length < 2) return [];
  const words = x.split(" ");
  const scored = [];
  for (const p of ds.players) {
    let best = 0;
    for (const k of p.keys) {
      if (k === x) { best = 4; break; }
      if (k.startsWith(x)) best = Math.max(best, 3);
      else if (k.split(" ").some(w => w.startsWith(x))) best = Math.max(best, 2);
      else if (words.length > 1 && words.every(w => k.includes(w))) best = Math.max(best, 1);
    }
    if (best) scored.push([best, p.s || 0, p]);
  }
  scored.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  return scored.slice(0, limit).map(s => s[2]);
}

// ---------- Oyun durumu (reducer) ----------
export function newState(code, opts = {}) {
  return {
    code,
    opts: { steal: true, unique: false, timer: 0, ...opts },
    board: Array(CELLS).fill(null),     // null | { s: taraf(0|1), p: oyuncu QID, st: çalındı mı }
    used: Array.from({ length: CELLS }, () => []),
    global: [],
    turn: 0,
    moves: 0,
    turnAt: 0,                           // sıranın başladığı an (ms, ev sahibi saati)
    last: null,                          // son olay {kind, s, cell, p, reason}
    winner: null,                        // null | 0 | 1 | "draw"
    group: null,
    score: [0, 0],
  };
}

const clone = s => JSON.parse(JSON.stringify(s));

export function freshLeft(ds, inst, st) {
  for (let i = 0; i < CELLS; i++) {
    for (const p of cellPlayers(ds, inst, i)) {
      if (st.used[i].includes(p.i)) continue;
      if (st.opts.unique && st.global.includes(p.i)) continue;
      return true;
    }
  }
  return false;
}

// Eylemler: {t:"guess", s, cell, p} | {t:"pass", s} | {t:"timeout", s}
// Geçersiz eylem durumu değiştirmez ve {error} döner.
export function apply(ds, inst, state, a, now = Date.now()) {
  if (state.winner !== null) return { state, error: "Oyun bitti." };
  if (a.s !== state.turn) return { state, error: "Sıra sende değil." };
  if (a.t === "timeout" && state.opts.timer && now - state.turnAt < state.opts.timer * 1000 - 1500) return { state, error: "Süre dolmadı." };
  const st = clone(state);
  const next = (last) => { st.last = last; st.turn = 1 - st.turn; st.turnAt = now; st.moves++; return { state: st }; };

  if (a.t === "pass") return next({ kind: "pass", s: a.s });
  if (a.t === "timeout") return next({ kind: "timeout", s: a.s });
  if (a.t !== "guess") return { state, error: "Bilinmeyen eylem." };

  const i = a.cell;
  if (!Number.isInteger(i) || i < 0 || i >= CELLS) return { state, error: "Geçersiz kare." };
  const cur = st.board[i];
  if (cur && cur.s === a.s) return { state, error: "Bu kare zaten senin." };
  if (cur && !st.opts.steal) return { state, error: "Çalma kapalı." };
  const pl = ds.byId.get(a.p);
  if (!pl) return { state, error: "Oyuncu bulunamadı." };

  const valid = cellPlayers(ds, inst, i).some(p => p.i === pl.i);
  if (!valid) return next({ kind: "miss", s: a.s, cell: i, p: pl.i, reason: "nofit" });
  if (st.used[i].includes(pl.i)) return next({ kind: "miss", s: a.s, cell: i, p: pl.i, reason: "usedHere" });
  if (st.opts.unique && st.global.includes(pl.i)) return next({ kind: "miss", s: a.s, cell: i, p: pl.i, reason: "usedGlobal" });

  st.used[i].push(pl.i);
  if (!st.global.includes(pl.i)) st.global.push(pl.i);
  st.board[i] = { s: a.s, p: pl.i, st: !!cur };
  st.last = { kind: cur ? "steal" : "claim", s: a.s, cell: i, p: pl.i };

  const g = GROUPS.find(G => G.every(k => st.board[k]?.s === a.s));
  if (g) {
    st.winner = a.s; st.group = g; st.score[a.s]++; st.moves++;
    return { state: st };
  }
  if (st.board.every(Boolean) && (!st.opts.steal || !freshLeft(ds, inst, st))) {
    st.winner = "draw"; st.moves++;
    return { state: st };
  }
  st.turn = 1 - st.turn; st.turnAt = now; st.moves++;
  return { state: st };
}

// Anlaşmalı beraberlik: iki taraf da kabul ettiğinde oyun berabere biter, skor değişmez.
export function agreeDraw(state, now = Date.now()) {
  if (state.winner !== null) return { state, error: "Oyun bitti." };
  const st = clone(state);
  st.winner = "draw"; st.drawBy = "agreed"; st.turnAt = now; st.moves++;
  st.last = { kind: "draw", s: st.turn };
  return { state: st };
}

// ---------- Günün tahtası (tek kişilik) ----------
// Rakip ve sıra yok: 8 kareyi sınırlı tahminle doldur. Her futbolcu bir kez kullanılır.
// Bitince winner "done" olur (hepsi doldu, hak bitti ya da oyuncu bıraktı).
export const DAILY_GUESSES = 12;
// Kesişim limiti: hiçbir kare iki kulüp ya da "kulüp + başka lig" birden istemez;
// tek başına oynarken kulüp × kulüp kesişimi çok zor geliyor.
export const DAILY_TEMPLATES = [
  ["league", "nat", "trophy"],
  ["club", "nat", "trophy"],
  ["league", "league", "nat"],
  ["trophy", "trophy", "nat"],
  ["trophy", "trophy", "club"],
];
// "Inter × La Liga şampiyonu" da gizlice ikinci bir kulüp ister: kulüplü tahtada
// lig şampiyonluğu yalnızca kulüplerin kendi ligininki olabilir.
export function dailyFits(ds, inst) {
  const vals = t => inst.filter(a => a.type === t).flatMap(a => a.vals), clubs = vals("club");
  const lgs = clubs.map(q => "c_" + ds.clubByQ.get(q)?.lg);
  return clubs.length <= 2 && vals("trophy").every(t => !t.startsWith("c_") || lgs.every(l => l === t));
}
// Takvimde (data/daily.json) olmayan günler için yedek üretim
export const generateDaily = (ds, date) =>
  generate(ds, +date.replaceAll("-", ""), { level: "gunluk", templates: DAILY_TEMPLATES, accept: inst => dailyFits(ds, inst) });
export function newDaily(code, date) {
  const st = newState(code, { steal: false, unique: true, timer: 0 });
  return { ...st, date, left: DAILY_GUESSES, wrong: Array.from({ length: CELLS }, () => []) };
}
export const dailyFilled = st => st.board.filter(Boolean).length;

// Eylemler: {t:"guess", cell, p} | {t:"giveup"}. {error} dönen tahmin hak götürmez.
export function applyDaily(ds, inst, state, a) {
  if (state.winner !== null) return { state, error: "Günün tahtası bitti." };
  const st = clone(state);
  if (a.t === "giveup") {
    st.winner = "done"; st.moves++; st.last = { kind: "giveup", s: 0 };
    return { state: st };
  }
  if (a.t !== "guess") return { state, error: "Bilinmeyen eylem." };
  const i = a.cell;
  if (!Number.isInteger(i) || i < 0 || i >= CELLS) return { state, error: "Geçersiz kare." };
  if (st.board[i]) return { state, error: "Bu kareyi doldurdun." };
  const pl = ds.byId.get(a.p);
  if (!pl) return { state, error: "Oyuncu bulunamadı." };
  if (st.global.includes(pl.i)) return { state, error: "Bu futbolcuyu zaten kullandın." };
  if (st.wrong[i].includes(pl.i)) return { state, error: "Bu ismi bu karede denedin." };

  st.left--; st.moves++;
  if (cellPlayers(ds, inst, i).some(p => p.i === pl.i)) {
    st.board[i] = { s: 0, p: pl.i, st: false };
    st.used[i].push(pl.i); st.global.push(pl.i);
    st.last = { kind: "claim", s: 0, cell: i, p: pl.i };
  } else {
    st.wrong[i].push(pl.i);
    st.last = { kind: "miss", s: 0, cell: i, p: pl.i, reason: "nofit" };
  }
  if (st.left <= 0 || st.board.every(Boolean)) st.winner = "done";
  return { state: st };
}

// Seri: arka arkaya bitirilen günler. Aynı gün ikinci kez sayılmaz.
const dayBefore = d => new Date(Date.parse(d + "T00:00:00Z") - 864e5).toISOString().slice(0, 10);
export function dailyStats(stats, date, filled) {
  const s = { last: null, streak: 0, best: 0, played: 0, perfect: 0, ...(stats || {}) };
  if (s.last && s.last >= date) return s;
  s.streak = s.last === dayBefore(date) ? s.streak + 1 : 1;
  s.best = Math.max(s.best, s.streak);
  s.played++; if (filled === CELLS) s.perfect++;
  s.last = date;
  return s;
}
// Bugün itibarıyla geçerli seri (dün ya da bugün oynanmadıysa sıfır)
export const liveStreak = (s, date) => (s && (s.last === date || s.last === dayBefore(date)) ? s.streak : 0);

// Paylaşılan sonuç: isim ve kriter vermez
export function dailyShare(state, title, streak = 0) {
  const row = r => state.board.slice(r * 4, r * 4 + 4).map(v => (v ? "🟩" : "⬛")).join("");
  const tries = DAILY_GUESSES - state.left;
  return `${title}\n${dailyFilled(state)}/${CELLS} · ${tries} tahmin${streak > 1 ? ` · ${streak} günlük seri` : ""}\n${row(0)}\n${row(1)}`;
}

// Bir tarafın 4'ten 3'ünü tuttuğu ve 4. karenin alınabilir olduğu gruplar ("kare tehdidi")
export function threats(state, side) {
  const out = [];
  for (const g of GROUPS) {
    const mine = g.filter(k => state.board[k]?.s === side).length;
    if (mine !== 3) continue;
    const rest = g.find(k => state.board[k]?.s !== side);
    if (!state.board[rest] || state.opts.steal) out.push(rest);
  }
  return [...new Set(out)];
}

// Rövanş: aynı ayarlarla yeni kriter, skor korunur, ilk sıra kaybedende
export function rematch(state, code, starter) {
  const n = newState(code, state.opts);
  n.score = [...state.score];
  n.turn = starter ?? (state.winner === 0 ? 1 : 0);
  return n;
}
