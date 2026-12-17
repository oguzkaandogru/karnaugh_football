#!/usr/bin/env node
// ============================================================
// Karnaugh Football: veri üretimi
// Wikidata + Wikipedia'dan oyuncu veritabanını üretir ve
// data/players.json olarak yazar. Ziyaretçi tarayıcısı hiçbir
// zaman Wikidata'ya gitmez; site yalnızca bu statik dosyayı okur.
//
//   node scripts/build-data.mjs            # tam üretim
//   KAREAS_CACHE_TTL_H=0 node scripts/...   # önbelleği yok say
//
// Adımlar:
//  1. Lig sezonları → hangi kulüp hangi sezon hangi ligdeydi
//     (Wikidata P1923, eksik sezonlar Wikipedia tablolarından)
//  2. Kulüp kadroları (P54 + başlangıç/bitiş tarihi, hassasiyetiyle)
//  3. Oyuncu bilgileri (isim, takma adlar, milliyet, mevki, doğum yılı, popülerlik)
//  4. Kupalar: lig şampiyonluğu + Avrupa kupaları tarih kesişiminden,
//     milli turnuvalar Wikipedia kazanan kadrolarından
//  5. Kalite raporu → data/report.json
// ============================================================
import fs from "node:fs";
import path from "node:path";
import { sparql, titlesToQids, wikitext, pool } from "./lib/net.mjs";
import * as REF from "./reference.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const OUT = path.join(ROOT, "data");
fs.mkdirSync(OUT, { recursive: true });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const report = { warnings: [], seasons: {}, trophies: {}, counts: {} };
const warn = m => { report.warnings.push(m); console.warn("  ! " + m); };

// ---------- Tarih yardımcıları ----------
// Wikidata zaman değeri + hassasiyet → [gün başlangıcı, gün sonu] (ms)
// Yalnızca yıl biliniyorsa: başlangıç 1 Temmuz, bitiş 30 Haziran
// (yaz transfer dönemi en olası an). Ay biliniyorsa ayın ortası.
function parseTime(v, prec, isEnd) {
  if (!v) return null;
  const m = /^([+-]?\d+)-(\d\d)-(\d\d)/.exec(v);
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  const p = +prec || 11;
  if (p <= 9) return Date.UTC(y, isEnd ? 5 : 6, isEnd ? 30 : 1);
  if (p === 10) return Date.UTC(y, mo - 1, 15);
  return Date.UTC(y, mo - 1, d);
}
const seasonWindow = endYear => [Date.UTC(endYear - 1, 7, 1), Date.UTC(endYear, 4, 31)];
const DAY = 864e5;

// ---------- 1. Lig sezonları ----------
async function wdSeasons() {
  const vals = Object.values(REF.LEAGUES).map(l => "wd:" + l.qid).join(" ");
  const rows = await sparql(`SELECT ?lg ?s ?st ?t ?title WHERE {
    VALUES ?lg { ${vals} } ?s wdt:P3450 ?lg; wdt:P580 ?st.
    OPTIONAL { ?s wdt:P1923 ?t. FILTER NOT EXISTS { ?t wdt:P31 wd:Q103229495 } }
    OPTIONAL { ?a schema:about ?s; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?title. }
  }`);
  const map = new Map(); // `${lg}:${endYear}` → {title, teams:Set}
  for (const r of rows) {
    const lg = Object.keys(REF.LEAGUES).find(k => REF.LEAGUES[k].qid === r.lg);
    const end = +r.st.slice(0, 4) + 1;
    const k = `${lg}:${end}`;
    if (!map.has(k)) map.set(k, { title: r.title, teams: new Set() });
    if (r.t) map.get(k).teams.add(r.t);
    if (r.title && !map.get(k).title) map.get(k).title = r.title;
  }
  return map;
}

// Wikipedia sezon sayfasındaki puan tablosundan takım bağlantıları
async function wikiSeasonTeams(title) {
  const w = await wikitext(title);
  if (!w) return [];
  const names = [...w.matchAll(/\|\s*name_[^\s=|]+\s*=\s*(?:\{\{[^}]*\}\}\s*)?\[\[([^\]|#]+)/g)].map(m => m[1].trim());
  if (names.length) return [...new Set(names)];
  // Eski biçim: {{Fb cl2 team |p=1 |t=[[Kulüp]] ...}}
  const old = [...w.matchAll(/\{\{\s*Fb cl2? team[^}]*?\|\s*t\s*=\s*(?:\{\{[^}]*\}\}\s*)?\[\[([^\]|#]+)/gi)].map(m => m[1].trim());
  return [...new Set(old)];
}

async function buildSeasons() {
  log("1/5 lig sezonları");
  const wd = await wdSeasons();
  const seasons = {}; // lg → endYear → Set(qid)
  const titlesToResolve = [];
  const pending = [];
  for (const [lg, L] of Object.entries(REF.LEAGUES)) {
    seasons[lg] = {};
    for (let y = REF.FIRST_SEASON_END; y <= REF.LAST_SEASON_END; y++) {
      const e = wd.get(`${lg}:${y}`);
      const teams = new Set(e?.teams || []);
      seasons[lg][y] = teams;
      if (teams.size < L.size[0]) pending.push({ lg, y, title: e?.title || L.wiki(y), have: teams.size });
    }
  }
  await pool(pending, 4, async p => {
    let names = await wikiSeasonTeams(p.title);
    if (!names.length && p.title !== REF.LEAGUES[p.lg].wiki(p.y)) names = await wikiSeasonTeams(REF.LEAGUES[p.lg].wiki(p.y));
    p.names = names;
    titlesToResolve.push(...names);
  });
  const q = await titlesToQids(titlesToResolve);
  for (const p of pending) {
    for (const n of p.names || []) if (q.get(n)) seasons[p.lg][p.y].add(q.get(n));
    const got = seasons[p.lg][p.y].size;
    report.seasons[`${p.lg}:${p.y}`] = { source: "wikipedia", wikidata: p.have, final: got };
    if (got < REF.LEAGUES[p.lg].size[0] && p.y < REF.LAST_SEASON_END) warn(`${p.lg} ${p.y}: yalnızca ${got} takım bulundu (${p.title})`);
  }
  // Devam eden sezon eksikse: kulübün güncel ligi (P118) ile tamamla
  for (const [lg, L] of Object.entries(REF.LEAGUES)) {
    const y = REF.LAST_SEASON_END;
    if (seasons[lg][y].size >= L.size[0]) continue;
    const rows = await sparql(`SELECT ?c WHERE { ?c wdt:P118 wd:${L.qid}; wdt:P31/wdt:P279* wd:Q476028. MINUS { ?c wdt:P576 [] } }`);
    for (const r of rows) seasons[lg][y].add(r.c);
    report.seasons[`${lg}:${y}`] = { ...(report.seasons[`${lg}:${y}`] || {}), currentLeagueFill: rows.length, final: seasons[lg][y].size };
  }
  return seasons;
}

// ---------- 2. Kulüp kadroları ----------
// Her kulüp ayrı sorgu: önbellek kulüp bazında kalır, kulüp eklenince yalnızca o çekilir.
async function squads(clubQids) {
  log(`2/5 kadrolar (${clubQids.length} kulüp)`);
  const stints = []; // {p, club, s, e, apps}
  let done = 0;
  await pool([...clubQids].sort(), 3, async club => {
    const rows = await sparql(`SELECT ?p ?st ?sp ?en ?ep ?apps WHERE {
      ?p p:P54 ?s. ?s ps:P54 wd:${club}.
      ?p wdt:P106 wd:Q937857.
      OPTIONAL { ?s pqv:P580 ?sv. ?sv wikibase:timeValue ?st; wikibase:timePrecision ?sp. }
      OPTIONAL { ?s pqv:P582 ?ev. ?ev wikibase:timeValue ?en; wikibase:timePrecision ?ep. }
      OPTIONAL { ?s pq:P1350 ?apps. }
    }`);
    for (const r of rows) {
      let s = parseTime(r.st, r.sp, false), e = parseTime(r.en, r.ep, true);
      // Lig katılımı için yalnızca yılı bilinen tarihler geniş okunur (1 Ocak / 31 Aralık):
      // doğru cevabı reddetmek, sınırdaki bir cevabı kabul etmekten daha kötü
      let sl = r.st && +r.sp <= 9 ? Date.UTC(+r.st.slice(0, 4), 0, 1) : null;
      let el = r.en && +r.ep <= 9 ? Date.UTC(+r.en.slice(0, 4), 11, 31) : null;
      // Aynı yıl başlayıp biten, yalnızca yılı bilinen dönem: çoğunlukla kış kiralığı (Ocak–Haziran)
      if (r.st && r.en && +r.sp <= 9 && +r.ep <= 9 && r.st.slice(0, 4) === r.en.slice(0, 4)) {
        const y = +r.st.slice(0, 4);
        s = sl = Date.UTC(y, 0, 1); e = el = Date.UTC(y, 5, 30);
      }
      stints.push({ p: r.p, club, s, e, sl, el, apps: r.apps != null ? +r.apps : null });
    }
    if (++done % 50 === 0) log(`   ${done}/${clubQids.length} kulüp`);
  });
  return stints;
}

// Oyuncu listesi üzerinden toplu sorgu. Wikidata ağır sorguyu zaman aşımında yarıda keserse
// parti ikiye bölünerek yeniden denenir; en küçük parçada da olmazsa uyarı verilip atlanır.
async function batchedSparql(ids, size, mk, label) {
  const sorted = [...ids].sort();
  const run = async b => {
    try { return await sparql(mk(b.map(q => "wd:" + q).join(" ")), { tries: 3 }); }
    catch (e) {
      if (b.length <= 10) { warn(`${label}: ${b.length} oyuncu alınamadı (${String(e.message).slice(0, 60)})`); return []; }
      const h = b.length >> 1;
      return [...await run(b.slice(0, h)), ...await run(b.slice(h))];
    }
  };
  const batches = [];
  for (let i = 0; i < sorted.length; i += size) batches.push(sorted.slice(i, i + size));
  const out = [];
  await pool(batches, 2, async b => { out.push(...await run(b)); });
  return out;
}

// Kapsam dışı kulüplerdeki dönemler (kiralıklar için): yalnızca başlangıç tarihi bilinenler
async function otherStints(qids, known) {
  log(`   diğer kulüp dönemleri (${qids.length} oyuncu)`);
  const rows = await batchedSparql(qids, 150, V => `SELECT DISTINCT ?p ?c ?st ?sp ?en ?ep WHERE { VALUES ?p { ${V} }
    ?p p:P54 ?s. ?s ps:P54 ?c. ?s pqv:P580 ?sv. ?sv wikibase:timeValue ?st; wikibase:timePrecision ?sp.
    OPTIONAL { ?s pqv:P582 ?ev. ?ev wikibase:timeValue ?en; wikibase:timePrecision ?ep. }
    FILTER EXISTS { ?c wdt:P31 ?cc. VALUES ?cc { wd:Q476028 wd:Q103229495 wd:Q847017 } } }`, "diğer dönemler");
  const out = [];
  for (const r of rows) {
    if (known.has(r.c)) continue;
    let s = parseTime(r.st, r.sp, false), e = parseTime(r.en, r.ep, true);
    if (r.en && +r.sp <= 9 && +r.ep <= 9 && r.st.slice(0, 4) === r.en.slice(0, 4)) { const y = +r.st.slice(0, 4); s = Date.UTC(y, 0, 1); e = Date.UTC(y, 5, 30); }
    out.push({ p: r.p, club: r.c, s, e, other: true });
  }
  return out;
}

// ---------- 3. Oyuncu bilgileri ----------
// Oyuncu bazında kalıcı depo (.cache/players-info.json): yalnızca eksik oyuncular sorgulanır.
const STORE = path.join(import.meta.dirname, ".cache", "players-info.json");
async function playerInfo(qids) {
  const fresh = Number(process.env.KAREAS_CACHE_TTL_H ?? 1) === 0;
  const store = !fresh && fs.existsSync(STORE) ? JSON.parse(fs.readFileSync(STORE, "utf8")) : {};
  const missing = qids.filter(q => !store[q]);
  log(`3/5 oyuncu bilgileri (${qids.length}, sorgulanacak ${missing.length})`);
  const batches = [];
  for (let i = 0; i < missing.length; i += 250) batches.push(missing.slice(i, i + 250));
  let done = 0;
  const save = () => fs.writeFileSync(STORE, JSON.stringify(store));
  await pool(batches, 3, async b => {
    const V = b.map(q => "wd:" + q).join(" ");
    const base = await sparql(`SELECT ?p ?en ?mul ?tr ?born ?sl WHERE { VALUES ?p { ${V} }
        OPTIONAL { ?p rdfs:label ?en FILTER(LANG(?en)="en") }
        OPTIONAL { ?p rdfs:label ?mul FILTER(LANG(?mul)="mul") }
        OPTIONAL { ?p rdfs:label ?tr FILTER(LANG(?tr)="tr") }
        OPTIONAL { ?p wdt:P569 ?born }
        OPTIONAL { ?p wikibase:sitelinks ?sl } }`);
    const alias = await sparql(`SELECT ?p ?a WHERE { VALUES ?p { ${V} } ?p skos:altLabel ?a FILTER(LANG(?a) IN ("en","tr","es","pt","it","de","fr")) }`);
    const nat = await sparql(`SELECT ?p ?c ?kind WHERE { VALUES ?p { ${V} }
        { ?p wdt:P1532 ?c BIND("sport" AS ?kind) } UNION { ?p wdt:P27 ?c BIND("cit" AS ?kind) }
        UNION { ?p wdt:P54 ?c. VALUES ?ntc { wd:Q6979593 wd:Q135408445 } ?c wdt:P31 ?ntc. BIND("nt" AS ?kind) }
        UNION { ?p wdt:P413 ?c BIND("pos" AS ?kind) } }`);
    const part = {};
    for (const q of b) part[q] = { en: null, tr: null, born: null, sl: 0, al: [], sport: [], cit: [], nt: [], pos: [] };
    for (const r of base) {
      const x = part[r.p]; if (!x) continue;
      x.en ||= r.en || r.mul || null; x.tr ||= r.tr || null; x.lbl = 2; x.ntv = 2;
      if (r.born && !x.born) x.born = +r.born.slice(0, 4) || null;
      x.sl = Math.max(x.sl, +r.sl || 0);
    }
    for (const r of alias) if (part[r.p] && !part[r.p].al.includes(r.a)) part[r.p].al.push(r.a);
    for (const r of nat) { const x = part[r.p]; if (x && !x[r.kind].includes(r.c)) x[r.kind].push(r.c); }
    Object.assign(store, part);
    save(); if (++done % 10 === 0) log(`   ${done}/${batches.length} parti`);
  });
  save();

  // Etiket onarımı: eski depoda "mul" etiketi sorgulanmamış kayıtlar (ör. Messi) için
  const unnamed = qids.filter(q => store[q] && !store[q].en && store[q].lbl !== 2);
  if (unnamed.length) log(`   etiket onarımı: ${unnamed.length}`);
  for (let i = 0; i < unnamed.length; i += 300) {
    const b = unnamed.slice(i, i + 300);
    const rows = await sparql(`SELECT ?p ?l ?lang WHERE { VALUES ?p { ${b.map(q => "wd:" + q).join(" ")} }
      ?p rdfs:label ?l. BIND(LANG(?l) AS ?lang) FILTER(?lang IN ("mul","en","es","pt","it","fr","de","nl","tr")) }`);
    const rank = ["mul", "en", "es", "pt", "it", "fr", "de", "nl", "tr"];
    const best = {};
    for (const r of rows) if (!best[r.p] || rank.indexOf(r.lang) < rank.indexOf(best[r.p].lang)) best[r.p] = r;
    for (const q of b) { store[q].lbl = 2; if (best[q]) store[q].en = best[q].l; }
  }
  if (unnamed.length) save();

  // Milli takım onarımı: yeni "erkek milli takımı" sınıfı (Q135408445) eski depoda yok
  const noNt = qids.filter(q => store[q] && store[q].ntv !== 2);
  if (noNt.length) log(`   milli takım onarımı: ${noNt.length}`);
  for (let i = 0; i < noNt.length; i += 300) {
    const b = noNt.slice(i, i + 300);
    const rows = await sparql(`SELECT ?p ?c WHERE { VALUES ?p { ${b.map(q => "wd:" + q).join(" ")} }
      ?p wdt:P54 ?c. VALUES ?ntc { wd:Q6979593 wd:Q135408445 } ?c wdt:P31 ?ntc. }`);
    for (const q of b) store[q].ntv = 2;
    for (const r of rows) if (!store[r.p].nt.includes(r.c)) store[r.p].nt.push(r.c);
    if ((i / 300) % 20 === 19) save();
  }
  if (noNt.length) save();

  // Mevki öğeleri → 4 ana mevki (bir kez, tüm farklı değerler için)
  const posItems = [...new Set(qids.flatMap(q => store[q]?.pos || []))];
  const posMap = new Map();
  for (let i = 0; i < posItems.length; i += 200) {
    const rows = await sparql(`SELECT ?pos ?base WHERE { VALUES ?pos { ${posItems.slice(i, i + 200).map(x => "wd:" + x).join(" ")} }
      VALUES ?base { ${Object.values(REF.POSITIONS).map(x => "wd:" + x).join(" ")} } ?pos wdt:P279* ?base. }`);
    for (const r of rows) {
      const k = Object.keys(REF.POSITIONS).find(k => REF.POSITIONS[k] === r.base);
      if (!posMap.has(r.pos)) posMap.set(r.pos, new Set());
      posMap.get(r.pos).add(k);
    }
  }
  const info = new Map();
  for (const q of qids) {
    const x = store[q]; if (!x) continue;
    const pos = new Set();
    for (const v of x.pos) for (const k of posMap.get(v) || []) pos.add(k);
    info.set(q, { ...x, al: new Set(x.al), pos });
  }
  return info;
}

// Milli takım QID → ülke QID (P1532 yoksa oyuncunun A milli takımından)
async function nationalTeamCountries() {
  const rows = await sparql(`SELECT ?t ?c ?ntc WHERE { VALUES ?ntc { wd:Q6979593 wd:Q135408445 } ?t wdt:P31 ?ntc; wdt:P17 ?c. FILTER NOT EXISTS { ?t wdt:P2094 ?cat. VALUES ?cat { wd:Q15903 wd:Q20984 } } }`);
  // Yeni "erkek A milli takımı" sınıfı (Q135408445) öncelikli; eski sınıfta B takımları da var
  const m = new Map();
  for (const r of rows) {
    const pri = r.ntc === "Q135408445" ? 2 : 1;
    if (!m.has(r.t) || m.get(r.t).pri < pri) m.set(r.t, { c: r.c, pri });
  }
  return m;
}

// ---------- 4. Milli turnuva kadroları ----------
// Başlık metnini görünen hâline indirger: [[A|B]] → B, [[A]] → A, {{...}} silinir
const headingText = h => h.replace(/\{\{[^}]*\}\}/g, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").trim();
function sectionText(w, heading) {
  const re = /^(={2,6})\s*(.*?)\s*\1\s*$/gm;
  const want = heading.toLowerCase();
  let m, start = -1, level = 0;
  while ((m = re.exec(w))) {
    if (start < 0) {
      if (headingText(m[2]).toLowerCase() === want) { start = m.index + m[0].length; level = m[1].length; }
    } else if (m[1].length <= level) return w.slice(start, m.index);
  }
  return start < 0 ? null : w.slice(start);
}

// Kadro şablonlarından oyuncu sayfa başlıkları: name=[[Başlık|...]] ya da name={{sortname|Ad|Soyad|başlık}}
function squadTitles(sec) {
  const out = [];
  for (const m of sec.matchAll(/\|\s*name\s*=\s*(\{\{\s*sortname\s*\|[^}]*\}\}|\[\[[^\]]+\]\])/gi)) {
    const v = m[1];
    if (v.startsWith("[[")) { out.push(v.slice(2, -2).split("|")[0].trim()); continue; }
    const parts = v.slice(2, -2).split("|").slice(1).filter(x => !/^\s*\w+\s*=/.test(x)).map(x => x.trim());
    const [first, last, link] = parts;
    out.push(link ? link : [first, last].filter(Boolean).join(" "));
  }
  return out.filter(Boolean);
}

async function eventWinnerName(eventTitle) {
  const q = await titlesToQids([eventTitle]);
  const qid = q.get(eventTitle);
  if (!qid) return null;
  const rows = await sparql(`SELECT ?wTitle WHERE { wd:${qid} wdt:P1346 ?w. ?a schema:about ?w; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?wTitle. }`);
  return rows[0]?.wTitle || null;
}

async function intlSquads() {
  log("4/5 milli turnuva kazanan kadroları");
  const out = []; // {key, year, qids}
  for (const t of REF.INTL_TOURNAMENTS) {
    let section = t.section;
    if (!section) {
      const w = await eventWinnerName(t.event);
      // "Spain national football team" → "Spain"
      section = w ? w.replace(/ (men's )?national (association )?football team$/i, "") : null;
      if (!section) { warn(`${t.key} ${t.year}: kazanan Wikidata'da yok, atlandı`); continue; }
      report.trophies[`${t.key}:${t.year}:winner`] = section;
    }
    const w = await wikitext(t.page);
    const sec = sectionText(w, section);
    if (!sec) { warn(`${t.page}: '${section}' bölümü bulunamadı`); continue; }
    const names = squadTitles(sec);
    const q = await titlesToQids(names);
    const qids = names.map(n => q.get(n)).filter(Boolean);
    if (qids.length < 18) warn(`${t.page} ${section}: yalnızca ${qids.length} oyuncu çözüldü`);
    report.trophies[`${t.key}:${t.year}`] = qids.length;
    out.push({ key: t.key, year: t.year, qids });
  }
  return out;
}

// Aynı ülkeyi temsil eden farklı öğeler tek QID'ye indirgenir
const NAT_CANON = {
  Q29999: "Q55",   // Hollanda Krallığı → Hollanda
  Q15180: "Q159",  // Sovyetler Birliği → Rusya (1992 sonrası kariyerlerde)
  Q2895: "Q159",   // BDT
  Q83286: "Q403",  // SFR Yugoslavya → Sırbistan
  Q838261: "Q403", // FR Yugoslavya → Sırbistan
  Q37024: "Q403",  // Sırbistan-Karadağ → Sırbistan
  Q33946: "Q213",  // Çekoslovakya → Çekya
  Q713750: "Q183", // Batı Almanya → Almanya
  Q36704: "Q403",  // Yugoslavya → Sırbistan
};
const canonNat = q => (q && NAT_CANON[q]) || q;

// Latin harfli adlara karışmış Yunanca/Kiril benzer harfleri düzelt (ör. "Αrda Güler")
const HOMO = { "Α":"A","Β":"B","Ε":"E","Ζ":"Z","Η":"H","Ι":"I","Κ":"K","Μ":"M","Ν":"N","Ο":"O","Ρ":"P","Τ":"T","Υ":"Y","Χ":"X","ο":"o","ν":"v",
  "А":"A","В":"B","Е":"E","К":"K","М":"M","Н":"H","О":"O","Р":"P","С":"C","Т":"T","Х":"X","а":"a","е":"e","о":"o","р":"p","с":"c","у":"y","х":"x","і":"i" };
function fixScript(n) {
  if (!n || !/[A-Za-z]/.test(n) || !/[\u0370-\u03FF\u0400-\u04FF]/.test(n)) return n;
  return n.replace(/[\u0370-\u03FF\u0400-\u04FF]/g, ch => HOMO[ch] || ch);
}

// ---------- Ana akış ----------
async function main() {
  const seasons = await buildSeasons();

  // Kulüp → [{lg, y}] üyelikleri
  const membership = new Map();
  for (const [lg, ys] of Object.entries(seasons))
    for (const [y, set] of Object.entries(ys))
      for (const c of set) {
        if (!membership.has(c)) membership.set(c, []);
        membership.get(c).push({ lg, y: +y });
      }

  // Kupa kulüplerini (6 lig dışı kazananlar dahil) çöz
  const cupTitles = new Set();
  for (const lg of Object.values(REF.LEAGUE_CHAMPIONS)) for (const t of Object.values(lg)) if (t) cupTitles.add(t);
  for (const comp of Object.values(REF.EURO_CUPS)) for (const [t] of Object.values(comp)) cupTitles.add(t);
  const cupQ = await titlesToQids([...cupTitles]);
  for (const t of cupTitles) if (!cupQ.get(t)) warn(`kupa kulübü çözülemedi: ${t}`);

  // Bilgi kesim tarihinden sonraki finaller
  for (const L of REF.WINNER_LOOKUPS) {
    const w = await eventWinnerName(L.winnerOf);
    if (!w) { warn(`${L.comp} ${L.year}: kazanan bulunamadı`); continue; }
    const q = await titlesToQids([w]);
    if (q.get(w)) { REF.EURO_CUPS[L.comp][L.year] = [w, L.date]; cupQ.set(w, q.get(w)); report.trophies[`${L.comp}:${L.year}:winner`] = w; }
  }

  const allClubs = new Set([...membership.keys(), ...cupQ.values()]);
  const stintsRaw = await squads([...allClubs]);

  // Dönem filtresi: maç sayısı açıkça 0 ise at; tamamen 1992 öncesi dönemleri at
  const minT = Date.UTC(REF.FIRST_SEASON_END - 1, 6, 1);
  const stints = stintsRaw.filter(s => !(s.apps === 0) && !(s.e != null && s.e < minT));

  // Oyuncuya göre grupla
  const byPlayer = new Map();
  for (const s of stints) {
    if (!byPlayer.has(s.p)) byPlayer.set(s.p, []);
    byPlayer.get(s.p).push(s);
  }

  // Tarihsiz dönemleri olan oyuncular için doğum yılı lazım → önce tüm adayların bilgisini çek
  const info = await playerInfo([...byPlayer.keys()]);
  const known = new Set(allClubs);
  const others = new Map();
  // Yalnızca kupa kazanmış kulüplerde dönemi olan oyuncular için gerekli
  const trophyClubs = new Set([...cupTitles].map(t => cupQ.get(t)).filter(Boolean));
  const needOther = [...byPlayer].filter(([, st]) => st.some(x => trophyClubs.has(x.club))).map(([pid]) => pid);
  for (const o of await otherStints(needOther, known)) {
    if (!others.has(o.p)) others.set(o.p, []);
    others.get(o.p).push(o);
  }
  const ntc = await nationalTeamCountries();
  // oyuncu → A milli takımının ülkesi. Eski sınıf (Q6979593) genç/B takımlarını da içerdiği için
  // yalnızca spor uyruğu hiç girilmemişse kullanılır.
  const ntStints = new Map();
  for (const [pid, x] of info) {
    let best = null;
    for (const t of x.nt || []) { const v = ntc.get(t); if (v && (!best || v.pri > best.pri)) best = v; }
    // İngiltere/İskoçya/Galler takımlarının ülkesi (P17) Birleşik Krallık: spor uyruğu daha doğru
    if (best && best.c !== "Q145" && (best.pri === 2 || !x.sport.length)) ntStints.set(pid, best.c);
  }
  // Birden çok ülkenin A milli takımında oynayanlar (ör. Hajrović: İsviçre → Bosna-Hersek): son başlayan
  {
    const multi = [...info].filter(([, x]) => new Set((x.nt || []).filter(t => ntc.get(t)?.pri === 2).map(t => ntc.get(t).c)).size > 1).map(([pid]) => pid).sort();
    const rows = await batchedSparql(multi, 100, V => `SELECT ?p ?t ?st WHERE { VALUES ?p { ${V} }
      ?p p:P54 ?s. ?s ps:P54 ?t; pq:P580 ?st. ?t wdt:P31 wd:Q135408445. }`, "milli takım tarihleri");
    const last = new Map();
    for (const r of rows) { const c = ntc.get(r.t)?.c; if (c && c !== "Q145" && (!last.has(r.p) || r.st > last.get(r.p).st)) last.set(r.p, { c, st: r.st }); }
    for (const [pid, v] of last) ntStints.set(pid, v.c);
    log(`   birden çok A milli takım: ${multi.length}`);
  }

  // Birleşik Krallık vatandaşlarını doğum yerinden İngiltere/İskoçya/Galler/K. İrlanda'ya ayır
  const ukHome = new Map();
  {
    const uk = [...info].filter(([pid, x]) => !x.sport.length && !ntStints.has(pid) && x.cit.includes("Q145")).map(([pid]) => pid).sort();
    const rows = await batchedSparql(uk, 100, V => `SELECT ?p ?h WHERE { VALUES ?p { ${V} }
      VALUES ?h { wd:Q21 wd:Q22 wd:Q25 wd:Q26 } ?p wdt:P19 ?pl. ?pl wdt:P131* ?h. }`, "doğum yeri");
    for (const r of rows) if (!ukHome.has(r.p)) ukHome.set(r.p, r.h);
    log(`   Birleşik Krallık ayrıştırması: ${ukHome.size}/${uk.length}`);
  }

  // Lig katılımı: dönem, kulübün o ligdeki bir sezonuyla ≥45 gün örtüşüyorsa.
  // Kulüp listesi ("formasını giydi"): 1992 sonrası tarihli her dönem, lig fark etmez.
  const ERA = Date.UTC(1992, 7, 1);
  function leaguesOf(st, born) {
    const ls = new Set(), clubs = new Set();
    for (const s of st) {
      const mem = membership.get(s.club);
      if ((s.s != null || s.e != null) && (s.e != null ? s.e >= ERA : s.s >= Date.UTC(1985, 0, 1))) clubs.add(s.club);
      if (!mem) continue;
      let sT = s.sl ?? s.s, eT = s.el ?? s.e;
      if (sT == null && eT == null) {
        // Tarihsiz: yalnızca 1975+ doğumlularda, 18-36 yaş aralığıyla tahmin
        if (!born || born < 1975) continue;
        sT = Date.UTC(born + 18, 6, 1); eT = Date.UTC(born + 36, 5, 30);
        s.approx = true;
      }
      if (sT == null) sT = eT - 365 * DAY;
      if (eT == null) eT = Date.now();
      let hit = false;
      for (const { lg, y } of mem) {
        const [a, b] = seasonWindow(y);
        const ov = Math.min(b, eT) - Math.max(a, sT);
        if (ov >= 45 * DAY) { ls.add(lg); hit = true; }
      }
      if (hit) clubs.add(s.club);
    }
    return { ls, clubs };
  }

  // Kadroda mıydı? (verilen günde dönem açık mı) — tarihsiz dönemler sayılmaz
  // Birden çok dönem açıksa en son başlayan geçerli: kiralık, ana kulüp sözleşmesinden sonra başlar
  const onDate = (st, club, t, oth = []) => {
    let best = null;
    for (const s of st.concat(oth)) {
      if (s.approx || s.s == null || s.s > t || (s.e != null && s.e < t)) continue;
      // Eşit başlangıçta kısa olan (kiralık) kazanır
      if (!best || s.s > best.s || (s.s === best.s && (s.e ?? Infinity) < (best.e ?? Infinity))) best = s;
    }
    return !!best && best.club === club;
  };

  const intl = await intlSquads();
  const intlBy = new Map();
  for (const t of intl) for (const q of t.qids) {
    if (!intlBy.has(q)) intlBy.set(q, new Set());
    intlBy.get(q).add(t.key);
  }

  log("5/5 birleştirme");
  const champQ = {};
  for (const [lg, ys] of Object.entries(REF.LEAGUE_CHAMPIONS)) {
    champQ[lg] = {};
    for (const [y, t] of Object.entries(ys)) if (t && cupQ.get(t)) champQ[lg][y] = cupQ.get(t);
  }

  const players = [];
  const clubIndex = new Map(); // qid → index
  const clubList = [];
  const natCounts = new Map();
  for (const [pid, st] of byPlayer) {
    const inf = info.get(pid);
    if (!inf || !inf.en) continue;
    const { ls, clubs } = leaguesOf(st, inf.born);
    if (!ls.size) continue; // 6 ligde hiç oynamamış
    const t = new Set();
    const oth = others.get(pid) || [];
    for (const [lg, ys] of Object.entries(champQ))
      for (const [y, club] of Object.entries(ys))
        if (onDate(st, club, Date.UTC(+y, 4, 1), oth)) t.add("c_" + lg);
    for (const [comp, ys] of Object.entries(REF.EURO_CUPS))
      for (const [y, [title, date]] of Object.entries(ys)) {
        const club = cupQ.get(title);
        if (club && onDate(st, club, Date.parse(date + "T12:00:00Z"), oth)) t.add(comp);
      }
    for (const k of intlBy.get(pid) || []) t.add(k);

    const cit = [...inf.cit].sort((a, b) => (a === "Q145") - (b === "Q145"));
    const nt = ntStints.get(pid);
    const nat = canonNat(nt || inf.sport[0] || ukHome.get(pid) || cit[0] || null);
    if (nat) natCounts.set(nat, (natCounts.get(nat) || 0) + 1);
    const ci = [...clubs].map(q => {
      if (!clubIndex.has(q)) { clubIndex.set(q, clubList.length); clubList.push(q); }
      return clubIndex.get(q);
    });
    const name = fixScript(inf.en);
    const aliases = [...new Set([inf.tr, ...inf.al].filter(a => a && a !== name && a.length <= 40 && /\p{L}/u.test(a) && a.split(/\s+/).length <= 4))].slice(0, 6);
    const P = { i: pid, n: name, c: ci, l: [...ls].sort(), t: [...t].sort(), s: inf.sl };
    if (aliases.length) P.a = aliases;
    if (nat) P.nt = nat;
    if (inf.born) P.b = inf.born;
    if (inf.pos.size) P.p = [...inf.pos].sort();
    players.push(P);
  }
  players.sort((a, b) => b.s - a.s);

  // Kulüp ve ülke adları (tr önce, yoksa en)
  log("   adlar");
  const labelOf = async qids => {
    const m = new Map();
    for (let i = 0; i < qids.length; i += 300) {
      const rows = await sparql(`SELECT ?x ?tr ?en ?cty WHERE { VALUES ?x { ${qids.slice(i, i + 300).map(q => "wd:" + q).join(" ")} }
        OPTIONAL { ?x rdfs:label ?tr FILTER(LANG(?tr)="tr") } OPTIONAL { ?x rdfs:label ?en FILTER(LANG(?en)="en") }
        OPTIONAL { ?x wdt:P17 ?cty } }`);
      for (const r of rows) if (!m.has(r.x)) m.set(r.x, { tr: r.tr, en: r.en, cty: r.cty });
    }
    return m;
  };
  const clubLabels = await labelOf(clubList);
  const natLabels = await labelOf([...natCounts.keys()]);

  const clubLeague = q => {
    const mem = membership.get(q) || [];
    const c = {};
    for (const { lg } of mem) c[lg] = (c[lg] || 0) + 1;
    return Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  };
  const clubs = clubList.map(q => {
    const L = clubLabels.get(q) || {};
    return { i: q, n: L.en || q, tr: L.tr && L.tr !== L.en ? L.tr : undefined, lg: clubLeague(q), seasons: (membership.get(q) || []).length };
  });
  const nats = {};
  for (const [q, n] of natCounts) {
    const L = natLabels.get(q) || {};
    nats[q] = { n: L.tr || L.en || q, en: L.en, count: n };
  }

  const trophyCount = {};
  for (const p of players) for (const k of p.t) trophyCount[k] = (trophyCount[k] || 0) + 1;
  const leagueCount = {};
  for (const p of players) for (const k of p.l) leagueCount[k] = (leagueCount[k] || 0) + 1;

  const data = {
    v: 2,
    built: new Date().toISOString(),
    source: "Wikidata (CC0) + Wikipedia (CC BY-SA) kadro sayfaları",
    seasons: [REF.FIRST_SEASON_END, REF.LAST_SEASON_END],
    clubs, nats, players,
  };
  report.counts = { players: players.length, clubs: clubs.length, nats: Object.keys(nats).length, trophies: trophyCount, leagues: leagueCount };
  fs.writeFileSync(path.join(OUT, "players.json"), JSON.stringify(data));
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 1));
  const kb = Math.round(fs.statSync(path.join(OUT, "players.json")).size / 1024);
  log(`bitti: ${players.length} oyuncu, ${clubs.length} kulüp, ${kb} KB`);
  log("kupalar:", JSON.stringify(trophyCount));
  log("ligler:", JSON.stringify(leagueCount));
}

main().catch(e => { console.error(e); process.exit(1); });
