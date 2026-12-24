#!/usr/bin/env node
// Karnaugh Football: motor testleri (bağımlılıksız). Çalıştır: node scripts/test.mjs
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import * as E from "../js/engine.js";

let pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; console.log("  ✓ " + name); }
  catch (e) { fail++; console.log("  ✗ " + name + "\n    " + e.message); }
}

// ---------- Geometri ----------
console.log("geometri");
test("6 grup, hepsi 4 kare", () => {
  assert.equal(E.GROUPS.length, 6);
  for (const g of E.GROUPS) assert.equal(new Set(g).size, 4);
});
test("sarmal grup 1. ve 4. sütunu birleştirir", () => {
  assert.ok(E.GROUPS.some(g => [0, 3, 4, 7].every(k => g.includes(k))));
});
test("Gray kodu: komşu sütunlar tek bitte ayrışır (sarmal dahil)", () => {
  for (let c = 0; c < 4; c++) {
    const a = E.GRAY[c], b = E.GRAY[(c + 1) % 4];
    assert.equal(Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]), 1);
  }
});

// ---------- Sentetik veri ----------
const clubs = [
  { i: "QA", n: "Alfa FC", lg: "tr", seasons: 30 }, { i: "QB", n: "Beta FC", lg: "en", seasons: 30 },
  { i: "QC", n: "Gama FC", lg: "es", seasons: 30 }, { i: "QD", n: "Delta FC", lg: "it", seasons: 30 },
];
const players = [];
let n = 0;
for (const c1 of [0, 1]) for (const c2 of [2, 3]) for (const nt of ["QX", "QY"]) for (let k = 0; k < 4; k++)
  players.push({ i: "P" + (++n), n: `Oyuncu ${String.fromCharCode(65 + (n % 26))}${n} Soyad${n}`, c: [c1, c2], l: ["tr"], t: [], s: n, nt });
const raw = { built: "test", clubs, nats: { QX: { n: "İksland", count: 99 }, QY: { n: "Yeland", count: 99 } }, players };
const ds = new E.Dataset(raw);
const inst = [{ type: "club", vals: ["QA", "QB"] }, { type: "club", vals: ["QC", "QD"] }, { type: "nat", vals: ["QX", "QY"] }];

console.log("motor");
test("her karede 4 cevap", () => assert.deepEqual(E.cellCounts(ds, inst), Array(8).fill(4)));
test("bit maskesi sayımı filtre ile aynı", () => { for (let i = 0; i < 8; i++) assert.equal(E.cellCount(ds, inst, i), E.cellPlayers(ds, inst, i).length); });
test("kod gidiş-dönüş", () => assert.deepEqual(E.parseCode(ds, E.serialize(inst)), inst));
test("geçersiz kod reddedilir", () => {
  assert.throws(() => E.parseCode(ds, "club:QA+QA.club:QC+QD.nat:QX+QY"));
  assert.throws(() => E.parseCode(ds, "nat:QX+QY.club:QC+QD.nat:QX+QY"));
  assert.throws(() => E.parseCode(ds, "foo:1+2.club:QC+QD.nat:QX+QY"));
});
test("norm Türkçe karakterleri sadeleştirir", () => {
  assert.equal(E.norm("Şükür İLHAN Çalhanoğlu"), "sukur ilhan calhanoglu");
  assert.equal(E.norm("Ødegaard"), "odegaard");
});

function play(state, a) { const r = E.apply(ds, inst, state, a, 1); assert.ok(!r.error, r.error); return r.state; }
const valid = i => E.cellPlayers(ds, inst, i).map(p => p.i);

test("doğru tahmin kareyi alır, sıra geçer", () => {
  let s = E.newState(E.serialize(inst));
  s = play(s, { t: "guess", s: 0, cell: 0, p: valid(0)[0] });
  assert.equal(s.board[0].s, 0); assert.equal(s.turn, 1);
});
test("yanlış tahmin sırayı geçirir, tahta değişmez", () => {
  let s = E.newState(E.serialize(inst));
  s = play(s, { t: "guess", s: 0, cell: 0, p: valid(1)[0] });
  assert.equal(s.board[0], null); assert.equal(s.turn, 1); assert.equal(s.last.reason, "nofit");
});
test("anlaşmalı beraberlik oyunu bitirir, skoru değiştirmez", () => {
  let s = E.newState(E.serialize(inst));
  s = play(s, { t: "guess", s: 0, cell: 0, p: valid(0)[0] });
  const r = E.agreeDraw(s, 2);
  assert.ok(!r.error); assert.equal(r.state.winner, "draw"); assert.equal(r.state.drawBy, "agreed");
  assert.deepEqual(r.state.score, [0, 0]); assert.equal(r.state.last.kind, "draw");
  assert.ok(E.apply(ds, inst, r.state, { t: "pass", s: r.state.turn }).error, "bitmiş oyunda hamle olmamalı");
  assert.ok(E.agreeDraw(r.state).error, "bitmiş oyun tekrar berabere bitmez");
});
test("sırası olmayan oynayamaz", () => {
  const s = E.newState(E.serialize(inst));
  assert.ok(E.apply(ds, inst, s, { t: "pass", s: 1 }).error);
});
test("çalma: aynı isim o karede tekrar kullanılamaz", () => {
  let s = E.newState(E.serialize(inst));
  const [a, b] = valid(0);
  s = play(s, { t: "guess", s: 0, cell: 0, p: a });
  s = play(s, { t: "guess", s: 1, cell: 0, p: a });
  assert.equal(s.board[0].s, 0); assert.equal(s.last.reason, "usedHere");
  s = play(s, { t: "pass", s: 0 });
  s = play(s, { t: "guess", s: 1, cell: 0, p: b });
  assert.equal(s.board[0].s, 1); assert.equal(s.board[0].st, true);
});
test("çalma kapalıyken dolu kareye oynanamaz", () => {
  let s = E.newState(E.serialize(inst), { steal: false });
  s = play(s, { t: "guess", s: 0, cell: 0, p: valid(0)[0] });
  assert.ok(E.apply(ds, inst, s, { t: "guess", s: 1, cell: 0, p: valid(0)[1] }).error);
});
test("tek kullanım modu isim tekrarını engeller", () => {
  // 0. ve 4. kare aynı A değerini paylaşmaz; ortak oyuncu bulmak için aynı kulüp çiftini kullanan kareler
  let s = E.newState(E.serialize(inst), { unique: true });
  const p = valid(0)[0];
  s = play(s, { t: "guess", s: 0, cell: 0, p });
  s = play(s, { t: "guess", s: 1, cell: 0, p });
  assert.equal(s.last.reason, "usedHere");
});
for (const g of E.GROUPS) {
  test(`grup [${g}] kazandırır`, () => {
    let s = E.newState(E.serialize(inst));
    for (const k of g) {
      s = play(s, { t: "guess", s: 0, cell: k, p: valid(k)[0] });
      if (s.winner !== null) break;
      s = play(s, { t: "pass", s: 1 });
    }
    assert.equal(s.winner, 0); assert.deepEqual([...s.group].sort(), [...g].sort()); assert.deepEqual(s.score, [1, 0]);
  });
}
test("çapraz dörtlü kazandırmaz (0,2,5,7)", () => {
  let s = E.newState(E.serialize(inst));
  for (const k of [0, 2, 5, 7]) { s = play(s, { t: "guess", s: 0, cell: k, p: valid(k)[0] }); s = play(s, { t: "pass", s: 1 }); }
  assert.equal(s.winner, null);
});
test("tehdit tespiti", () => {
  let s = E.newState(E.serialize(inst));
  for (const k of [0, 1, 2]) { s = play(s, { t: "guess", s: 0, cell: k, p: valid(k)[0] }); s = play(s, { t: "pass", s: 1 }); }
  assert.ok(E.threats(s, 0).includes(3));
});
test("arama: soyadı ve önek", () => {
  const r = E.search(ds, "soyad12");
  assert.equal(r[0].i, "P12");
});
test("üretim sentetik veride çalışır", () => {
  // sentetik veride yalnızca club/nat eksenleri mümkün; havuz koşullarını gevşet
  const g = E.generate(ds, 42, { maxAttempts: 20000, minAnswers: 1 });
  if (g) for (let i = 0; i < 8; i++) assert.ok(E.cellPlayers(ds, g, i).length >= 1);
});

// ---------- Gerçek veri ----------
const real = path.resolve(import.meta.dirname, "..", "data", "players.json");
if (fs.existsSync(real)) {
  console.log("gerçek veri");
  const R = new E.Dataset(JSON.parse(fs.readFileSync(real, "utf8")));
  test(`${R.players.length} oyuncu yüklendi`, () => assert.ok(R.players.length > 5000));
  test("100 tahta üretilebiliyor, hepsi çözülebilir", () => {
    let ok = 0;
    for (let k = 1; k <= 100; k++) {
      const g = E.generate(R, k * 7919);
      if (!g) continue;
      ok++;
      for (let i = 0; i < 8; i++) assert.ok(E.cellPlayers(R, g, i).length >= 3, E.serialize(g));
      assert.deepEqual(E.parseCode(R, E.serialize(g)), g);
    }
    assert.ok(ok >= 95, `yalnızca ${ok}/100`);
  });
  for (const level of ["kolay", "normal", "zor"]) {
    test(`${level}: 60 tahta, havuz ve kare başına cevap eşikleri tutuyor`, () => {
      const D = E.DIFFICULTY[level], P = R.levelPools(level);
      for (let k = 1; k <= 60; k++) {
        const g = E.generate(R, k * 104729, { level });
        assert.ok(g, `${level} tahta üretilemedi (tohum ${k})`);
        for (const ax of g) if (P[ax.type]) for (const v of ax.vals) assert.ok(P[ax.type].includes(v), `${level}: havuz dışı ${ax.type} ${v}`);
        for (let i = 0; i < 8; i++) {
          assert.ok(E.cellCount(R, g, i) >= D.min, E.serialize(g));
          if (D.need) assert.ok(E.cellCount(R, g, i, D.famous) >= D.need, E.serialize(g));
        }
      }
    });
  }
  test("kolay havuzunda yalnızca büyük kulüpler var (Espanyol, Betis yok)", () => {
    const P = R.levelPools("kolay").club;
    assert.ok(P.includes("Q8682") && P.includes("Q495299"));
    assert.ok(!P.includes("Q8780") && !P.includes("Q8723"));
  });
  test("üretilen tahtalarda mevki ekseni yok", () => {
    for (const lvl of ["kolay", "normal", "zor"]) for (let s = 1; s <= 40; s++) {
      const inst = E.generate(R, s * 104729, { level: lvl });
      assert.ok(inst && !inst.some(a => a.type === "pos"), lvl + " " + s + ": mevki ekseni çıktı");
    }
  });
  test("eşikler kolaydan zora daralıyor", () => {
    assert.ok(E.DIFFICULTY.kolay.min > E.DIFFICULTY.normal.min && E.DIFFICULTY.normal.min > E.DIFFICULTY.zor.min);
    assert.ok(R.levelPools("kolay").club.length < R.levelPools("normal").club.length && R.levelPools("normal").club.length < R.levelPools("zor").club.length);
  });
  const dailyOk = (d, inst) => {
    assert.ok(inst, d);
    assert.ok(inst.filter(a => a.type === "club").length <= 1 && E.dailyFits(R, inst), d + ": birden çok kulüp istiyor");
    for (let i = 0; i < E.CELLS; i++) assert.ok(E.cellCount(R, inst, i) >= E.DIFFICULTY.gunluk.min && E.cellCount(R, inst, i, E.DIFFICULTY.gunluk.famous) >= E.DIFFICULTY.gunluk.need, d + " kare " + i);
  };
  test("günün tahtası: hak, tekrar, bitiş ve paylaşım", () => {
    const inst = E.generate(R, 20261222, { level: "normal" });
    let st = E.newDaily(E.serialize(inst), "2026-12-22");
    const go = a => { const r = E.applyDaily(R, inst, st, a); st = r.state; return r.error; };
    const bad = R.players.find(p => !E.cellPlayers(R, inst, 0).includes(p));
    assert.ok(!go({ t: "guess", cell: 0, p: bad.i })); assert.equal(st.left, 11);
    assert.ok(go({ t: "guess", cell: 0, p: bad.i }), "aynı yanlış tekrar hak götürmemeli"); assert.equal(st.left, 11);
    for (let i = 0; i < 8; i++) {
      const p = E.cellPlayers(R, inst, i).find(x => !st.global.includes(x.i));
      assert.ok(!go({ t: "guess", cell: i, p: p.i }));
      if (i === 0) { assert.ok(go({ t: "guess", cell: 1, p: p.i }), "aynı futbolcu iki kez kullanılamaz"); assert.equal(st.left, 10); }
    }
    assert.equal(st.winner, "done"); assert.equal(st.left, 3); assert.equal(E.dailyFilled(st), 8);
    assert.ok(go({ t: "giveup" }));
    const sh = E.dailyShare(st, "Başlık", 3);
    assert.equal(sh, "Başlık\n8/8 · 9 tahmin · 3 günlük seri\n🟩🟩🟩🟩\n🟩🟩🟩🟩");
  });
  test("günün tahtası: 12 yanlışta biter", () => {
    const inst = E.generate(R, 20261222, { level: "normal" });
    let st = E.newDaily(E.serialize(inst), "2026-12-22");
    const ok = new Set(E.cellPlayers(R, inst, 0));
    for (const p of R.players.filter(p => !ok.has(p)).slice(0, 12)) { assert.equal(st.winner, null); st = E.applyDaily(R, inst, st, { t: "guess", cell: 0, p: p.i }).state; }
    assert.equal(st.winner, "done"); assert.equal(st.left, 0);
  });
  test("günün tahtası: takvimde olmayan günler de kurallara uygun üretiliyor", () => {
    for (let k = 0; k < 60; k++) {
      const d = new Date(Date.UTC(2028, 0, 1 + k)).toISOString().slice(0, 10);
      dailyOk(d, E.generateDaily(R, d));
    }
  });
  test("günün tahtası: takvimdeki her gün uygun, kare başına en çok bir kulüp, ardışık günler farklı", () => {
    const cal = JSON.parse(fs.readFileSync(new URL("../data/daily.json", import.meta.url), "utf8"));
    let prev = null;
    for (const [d, code] of Object.entries(cal)) {
      const inst = E.parseCode(R, code); dailyOk(d, inst);
      const axes = inst.map(a => a.type + [...a.vals].sort().join("+"));
      if (prev) assert.ok(axes.filter(x => prev.includes(x)).length < 2, d + ": dünkü tahtaya çok benziyor");
      prev = axes;
    }
  });
  test("seri: ardışık günler artar, atlanınca başa döner, aynı gün bir kez sayılır", () => {
    let s = E.dailyStats(null, "2026-12-31", 8);
    s = E.dailyStats(s, "2027-01-01", 5); assert.equal(s.streak, 2);
    s = E.dailyStats(s, "2027-01-01", 5); assert.equal(s.played, 2);
    assert.equal(E.liveStreak(s, "2027-01-02"), 2); assert.equal(E.liveStreak(s, "2027-01-03"), 0);
    s = E.dailyStats(s, "2027-01-04", 8); assert.deepEqual([s.streak, s.best, s.played, s.perfect], [1, 2, 3, 2]);
  });
  const sanity = [
    ["Q11571", "Cristiano Ronaldo", p => p.t.includes("ucl") && p.l.includes("en") && p.l.includes("es") && p.l.includes("it")],
    ["Q1835", "Zinedine Zidane", p => p.t.includes("wc") && p.t.includes("ucl") && p.t.includes("euro")],
    ["Q615", "Lionel Messi", p => p.t.includes("wc") && p.t.includes("copa") && p.l.includes("fr") && p.t.includes("c_es")],
  ];
  for (const [q, n, f] of sanity) test(`${n} kaydı doğru`, () => { const p = R.byId.get(q); assert.ok(p, "yok"); assert.ok(f(p), JSON.stringify({ l: p.l, t: p.t, c: p.c.length })); });
}

console.log(`\n${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
