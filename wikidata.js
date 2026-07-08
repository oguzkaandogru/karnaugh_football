// ============================================================
// Wikidata veri katmanı
// - Kulüp QID'lerini isimden çözer (wbsearchentities)
// - Her kulübün oyuncularını SPARQL ile çeker (P54 + tarihler + P27)
// - Kupaları kariyer tarihleri × şampiyonluk tablolarından türetir
// - Uluslararası kupaları P1344 (katılım) + vatandaşlıktan türetir
// - Sonucu localStorage'a önbellekler
// ============================================================

const WD_API = "https://www.wikidata.org/w/api.php";
const SPARQL = "https://query.wikidata.org/sparql";
const CACHE_KEY = "kmac_data_v1";

async function wdSearch(term) {
  const url = `${WD_API}?action=wbsearchentities&search=${encodeURIComponent(term)}&language=en&format=json&origin=*&limit=5&type=item`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Wikidata arama hatası: ${r.status}`);
  const j = await r.json();
  return j.search || [];
}

let WD_WARNINGS = [];

// true / false / null(bilinemedi — ör. hız sınırı)
async function askIsFootballClub(qid) {
  const q = `ASK { VALUES ?t { wd:Q476028 wd:Q15944511 } wd:${qid} wdt:P31/wdt:P279* ?t }`;
  try {
    const r = await fetch(`${SPARQL}?query=${encodeURIComponent(q)}&format=json`, {
      headers: { Accept: "application/sparql-results+json" },
    });
    if (!r.ok) return null;
    return (await r.json()).boolean === true;
  } catch { return null; }
}

async function resolveClubQid(club) {
  const results = await wdSearch(club.search);
  if (!results.length) throw new Error(`Arama sonucu yok: ${club.name}`);
  const ordered = [
    ...results.filter(x => /football/i.test(x.description || "")),
    ...results.filter(x => !/football/i.test(x.description || "")),
  ];
  let firstUnknown = null;
  for (const cand of ordered) {
    const ok = await askIsFootballClub(cand.id);
    if (ok === true) return cand.id;
    if (ok === null && !firstUnknown) firstUnknown = cand;
    await new Promise(res => setTimeout(res, 200));
  }
  // Doğrulama başarısızsa reddetme; en makul adayı al ve uyarı düş
  const fallback =
    ordered.find(x => /football/i.test(x.description || "")) || firstUnknown || ordered[0];
  WD_WARNINGS.push(`${club.name} → ${fallback.id} (doğrulanamadı, kontrol edin)`);
  return fallback.id;
}

async function resolveTournamentQid(t) {
  const results = await wdSearch(t.search);
  const hit =
    results.find(x => /(FIFA World Cup|UEFA European Championship|international football)/i.test((x.description||"") + " " + (x.label||""))) ||
    results[0];
  if (!hit) throw new Error(`Turnuva bulunamadı: ${t.search}`);
  return hit.id;
}

async function sparql(query, retry = 1) {
  const r = await fetch(`${SPARQL}?query=${encodeURIComponent(query)}&format=json`, {
    headers: { Accept: "application/sparql-results+json" },
  });
  if (!r.ok) {
    if ((r.status === 429 || r.status >= 500) && retry > 0) {
      await new Promise(res => setTimeout(res, 3000));
      return sparql(query, retry - 1);
    }
    throw new Error(`SPARQL hatası: ${r.status}`);
  }
  const j = await r.json();
  return j.results.bindings;
}

// Bir kulübün tüm oyuncu dönemleri
function squadQuery(qid) {
  return `SELECT ?p ?pLabel ?nat ?natLabel ?start ?end WHERE {
  ?p p:P54 ?s. ?s ps:P54 wd:${qid}.
  ?p wdt:P31 wd:Q5.
  OPTIONAL { ?s pq:P580 ?start. }
  OPTIONAL { ?s pq:P582 ?end. }
  OPTIONAL { ?p wdt:P27 ?nat. }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "tr,en". }
}`;
}

// Turnuvaya katılmış VE kazanan ülke vatandaşı olan oyuncular
function intlWinnersQuery(tQid, winnerQid) {
  return `SELECT DISTINCT ?p WHERE {
  ?p wdt:P1344 wd:${tQid}.
  ?p wdt:P27 wd:${winnerQid}.
  ?p wdt:P31 wd:Q5.
}`;
}

function yearOf(v) {
  if (!v) return null;
  const y = parseInt(v.slice(0, 4), 10);
  return Number.isFinite(y) ? y : null;
}

// Dönem [s,e] verilen sezonu (bitiş yılı Y ≈ Y-1 Ağu – Y Haz) kapsıyor mu?
function stintCoversSeason(s, e, seasonEnd) {
  const start = s ?? 1900;
  const end = e ?? new Date().getFullYear() + 1;
  return start <= seasonEnd && end >= seasonEnd; // yıl hassasiyetinde yaklaşık
}

async function buildDataset(onProgress) {
  WD_WARNINGS = [];
  const clubKeys = Object.keys(CLUBS);
  const players = new Map(); // qid → player obj
  const totalSteps = clubKeys.length + INTL.length + 1;
  let step = 0;
  const tick = msg => onProgress(++step / totalSteps, msg);

  // 1) Kulüp kadroları — bir kulüp başarısız olursa atla, durma
  const skipped = [];
  for (const key of clubKeys) {
    const club = CLUBS[key];
    tick(`${club.name} kadrosu çekiliyor…`);
    try {
      const qid = await resolveClubQid(club);
      const rows = await sparql(squadQuery(qid));
      for (const row of rows) {
        const pid = row.p.value.split("/").pop();
        const sY = yearOf(row.start?.value);
        const eY = yearOf(row.end?.value);
        // Çok eski dönemleri ele
        if (eY !== null && eY < SETTINGS.minYear) continue;
        if (sY !== null && eY === null && sY < SETTINGS.minYear - 25) continue;
        let pl = players.get(pid);
        if (!pl) {
          pl = {
            id: pid,
            n: row.pLabel?.value || pid,
            nat: row.nat ? row.nat.value.split("/").pop() : null,
            natL: row.natLabel?.value || null,
            clubs: {},
            t: new Set(),
          };
          players.set(pid, pl);
        }
        if (!pl.clubs[key]) pl.clubs[key] = [];
        pl.clubs[key].push([sY, eY]);
      }
    } catch (err) {
      console.warn("Kulüp atlandı:", club.name, err);
      skipped.push(club.name);
    }
    await new Promise(res => setTimeout(res, 250)); // endpoint'e nazik davran
  }

  // 2) Lig unvanları + Avrupa kupaları (kariyer × tablo kesişimi)
  tick("Kupalar hesaplanıyor…");
  for (const pl of players.values()) {
    for (const [clubKey, stints] of Object.entries(pl.clubs)) {
      const league = CLUBS[clubKey].league;
      const champYears = Object.entries(CHAMPIONS[league])
        .filter(([, c]) => c === clubKey)
        .map(([y]) => +y);
      for (const [s, e] of stints) {
        if (s === null && e === null) continue; // tarihsiz dönemden kupa çıkarma
        for (const y of champYears) if (stintCoversSeason(s, e, y)) pl.t.add("c_" + league);
        for (const [cup, table] of Object.entries(EURO_CUPS)) {
          for (const [y, c] of Object.entries(table)) {
            if (c === clubKey && stintCoversSeason(s, e, +y)) pl.t.add(cup);
          }
        }
      }
    }
  }

  // 3) Dünya Kupası / EURO
  for (const t of INTL) {
    tick(`${t.search} kontrol ediliyor…`);
    try {
      const tQid = await resolveTournamentQid(t);
      const rows = await sparql(intlWinnersQuery(tQid, t.winner));
      for (const row of rows) {
        const pid = row.p.value.split("/").pop();
        const pl = players.get(pid);
        if (pl) pl.t.add(t.key);
      }
    } catch (err) {
      console.warn("Turnuva atlandı:", t.search, err);
    }
    await new Promise(res => setTimeout(res, 250));
  }

  // 4) Kompakt diziye çevir
  const list = [];
  for (const pl of players.values()) {
    const clubs = Object.keys(pl.clubs);
    const leagues = [...new Set(clubs.map(c => CLUBS[c].league))];
    list.push({ id: pl.id, n: pl.n, nat: pl.nat, natL: pl.natL, c: clubs, l: leagues, t: [...pl.t] });
  }
  return { built: new Date().toISOString(), skipped, warnings: WD_WARNINGS, players: list };
}

// Veriyi dosya olarak dışa aktar — repoya players.json olarak eklerseniz
// ziyaretçilerin indirme yapması gerekmez
function exportData() {
  if (!DATA) return;
  const blob = new Blob([JSON.stringify(DATA)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "players.json";
  a.click();
  URL.revokeObjectURL(a.href);
}

function loadCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function saveCache(data) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(data));
    return true;
  } catch (err) {
    console.warn("Önbelleğe yazılamadı (boyut sınırı olabilir)", err);
    return false;
  }
}

function clearCache() { localStorage.removeItem(CACHE_KEY); }
