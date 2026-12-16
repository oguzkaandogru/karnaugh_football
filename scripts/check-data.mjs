#!/usr/bin/env node
// Kare As: veri kalite kontrolü. Yapı bozuksa ya da bilinen gerçekler
// tutmuyorsa sıfırdan farklı kodla çıkar (CI ve haftalık güncelleme bunu kullanır).
import fs from "node:fs";
import path from "node:path";

const file = path.resolve(import.meta.dirname, "..", "data", "players.json");
const D = JSON.parse(fs.readFileSync(file, "utf8"));
const errs = [], warns = [];
const byId = new Map(D.players.map(p => [p.i, p]));

// ---------- Yapı ----------
if (D.v !== 2) errs.push("sürüm 2 değil");
if (!Array.isArray(D.players) || D.players.length < 10000) errs.push(`oyuncu sayısı düşük: ${D.players?.length}`);
const ids = new Set();
for (const p of D.players) {
  if (!/^Q\d+$/.test(p.i)) errs.push(`geçersiz id ${p.i}`);
  if (ids.has(p.i)) errs.push(`tekrar eden id ${p.i}`);
  ids.add(p.i);
  if (!p.n) errs.push(`isimsiz ${p.i}`);
  if (!p.l?.length) errs.push(`ligsiz ${p.i}`);
  for (const k of p.c) if (!D.clubs[k]) errs.push(`kulüp indeksi yok ${p.i}:${k}`);
}

// ---------- Kapsam ----------
const leagues = ["en", "es", "it", "de", "fr", "tr"];
for (const lg of leagues) {
  const n = D.players.filter(p => p.l.includes(lg)).length;
  if (n < 2500) errs.push(`${lg} liginde yalnızca ${n} oyuncu`);
}
const trophyMin = { ucl: 400, uel: 300, uecl: 40, wc: 120, euro: 120, copa: 100, afcon: 60, c_en: 300, c_es: 300, c_it: 300, c_de: 300, c_fr: 300, c_tr: 300 };
for (const [k, min] of Object.entries(trophyMin)) {
  const n = D.players.filter(p => p.t.includes(k)).length;
  if (n < min) errs.push(`${k} kupası: ${n} oyuncu (beklenen ≥ ${min})`);
}

// ---------- Bilinen gerçekler (Wikidata QID → beklenen) ----------
const FACTS = [
  ["Q11571", "Cristiano Ronaldo", { l: ["en", "es", "it"], t: ["ucl", "euro", "c_en", "c_es", "c_it"] }],
  ["Q615", "Lionel Messi", { l: ["es", "fr"], t: ["ucl", "wc", "copa", "c_es", "c_fr"] }],
  ["Q1835", "Zinedine Zidane", { l: ["fr", "it", "es"], t: ["ucl", "wc", "euro", "c_it", "c_es"] }],
  ["Q189892", "Gheorghe Hagi", { l: ["es", "tr"], t: ["uel", "c_tr"] }],
  ["Q48892", "Didier Drogba", { l: ["en", "fr", "tr"], t: ["ucl", "c_en", "c_tr"] }],
  ["Q124086", "Wesley Sneijder", { l: ["es", "it", "tr"], t: ["ucl", "c_it", "c_es", "c_tr"] }],
  ["Q43926", "Andrea Pirlo", { l: ["it"], t: ["ucl", "wc", "c_it"] }],
  ["Q2339", "Robin van Persie", { l: ["en", "tr"], t: ["c_en"] }],
  ["Q45901", "Thierry Henry", { l: ["en", "es", "fr", "it"], t: ["ucl", "wc", "euro", "c_en", "c_es"] }],
  ["Q39444", "Ronaldinho", { l: ["es", "it", "fr"], t: ["ucl", "wc", "copa", "c_es"] }],
  ["Q487459", "Arda Turan", { l: ["tr", "es"], t: ["c_tr", "uel", "c_es"] }],
  ["Q203749", "Fernando Muslera", { l: ["it", "tr"], t: ["c_tr", "copa"] }],
];
for (const [q, n, exp] of FACTS) {
  const p = byId.get(q);
  if (!p) { warns.push(`${n} (${q}) veride yok`); continue; }
  for (const lg of exp.l || []) if (!p.l.includes(lg)) warns.push(`${n}: ${lg} ligi eksik (var: ${p.l})`);
  for (const t of exp.t || []) if (!p.t.includes(t)) warns.push(`${n}: ${t} kupası eksik (var: ${p.t})`);
}

// ---------- Ters gerçekler: olmaması gerekenler ----------
const NOT = [
  ["Q11571", "Cristiano Ronaldo", { t: ["wc", "c_tr"] }],
  ["Q615", "Lionel Messi", { l: ["en", "it", "tr"] }],
];
for (const [q, n, exp] of NOT) {
  const p = byId.get(q);
  if (!p) continue;
  for (const lg of exp.l || []) if (p.l.includes(lg)) errs.push(`${n}: ${lg} ligi YANLIŞLIKLA var`);
  for (const t of exp.t || []) if (p.t.includes(t)) errs.push(`${n}: ${t} kupası YANLIŞLIKLA var`);
}

for (const w of warns) console.log("uyarı: " + w);
for (const e of errs) console.log("HATA: " + e);
const factMiss = warns.filter(w => /eksik|yok/.test(w)).length;
console.log(`${D.players.length} oyuncu · ${D.clubs.length} kulüp · ${errs.length} hata · ${warns.length} uyarı`);
// Bilinen gerçeklerin %20'sinden fazlası tutmuyorsa veri şüphelidir
if (errs.length || factMiss > FACTS.length * 0.6) process.exit(1);
