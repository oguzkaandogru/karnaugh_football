// Ağ yardımcıları: Wikidata SPARQL + MediaWiki API, disk önbelleği ve yeniden deneme.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const UA = "KareAsDataBuilder/2.0 (football trivia dataset builder; https://www.wikidata.org/wiki/Wikidata:Data_access)";
const CACHE_DIR = path.resolve(process.env.KAREAS_CACHE || path.join(import.meta.dirname, "..", ".cache"));
const CACHE_TTL_H = Number(process.env.KAREAS_CACHE_TTL_H || 24 * 6);

fs.mkdirSync(CACHE_DIR, { recursive: true });

const sleep = ms => new Promise(r => setTimeout(r, ms));

function cachePath(key) {
  return path.join(CACHE_DIR, crypto.createHash("sha1").update(key).digest("hex") + ".json");
}

async function cached(key, fn) {
  const f = cachePath(key);
  if (fs.existsSync(f)) {
    const age = (Date.now() - fs.statSync(f).mtimeMs) / 36e5;
    if (age < CACHE_TTL_H) return JSON.parse(fs.readFileSync(f, "utf8"));
  }
  const v = await fn();
  fs.writeFileSync(f, JSON.stringify(v));
  return v;
}

async function getJson(url, opts = {}, tries = 9) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(90000), ...opts, headers: { "User-Agent": UA, Accept: "application/json", ...(opts.headers || {}) } });
      if (r.ok) return await r.json();
      if ((r.status === 429 || r.status >= 500) && i < tries - 1) {
        const ra = Number(r.headers.get("retry-after")) || 0;
        await sleep(Math.max(ra * 1000, 2000 * 2 ** i));
        continue;
      }
      throw new Error(`HTTP ${r.status} ${url.slice(0, 120)}`);
    } catch (e) {
      if (i >= tries - 1) throw e;
      await sleep(Math.min(60000, 2000 * 2 ** i));
    }
  }
}

let lastSparql = 0;
export async function sparql(query, { tries = 9 } = {}) {
  return cached("sparql:" + query, async () => {
    const wait = lastSparql + 400 - Date.now();
    if (wait > 0) await sleep(wait);
    lastSparql = Date.now();
    const j = await getJson("https://query.wikidata.org/sparql", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/sparql-results+json" },
      body: "format=json&query=" + encodeURIComponent(query),
    }, tries);
    return j.results.bindings.map(b => {
      const o = {};
      for (const [k, v] of Object.entries(b)) o[k] = v.value.replace("http://www.wikidata.org/entity/", "");
      return o;
    });
  });
}

export async function wikiApi(params, lang = "en") {
  const qs = new URLSearchParams({ format: "json", formatversion: "2", ...params }).toString();
  return cached(`wiki:${lang}:${qs}`, () => getJson(`https://${lang}.wikipedia.org/w/api.php?${qs}`));
}

// Wikipedia sayfa başlıklarını (yönlendirmeleri izleyerek) Wikidata QID'lerine çevirir.
export async function titlesToQids(titles) {
  const out = new Map();
  const uniq = [...new Set(titles.filter(Boolean))];
  for (let i = 0; i < uniq.length; i += 50) {
    const chunk = uniq.slice(i, i + 50);
    const j = await wikiApi({ action: "query", prop: "pageprops", ppprop: "wikibase_item", redirects: "1", titles: chunk.join("|") });
    const norm = new Map();
    for (const n of j.query?.normalized || []) norm.set(n.from, n.to);
    const redir = new Map();
    for (const r of j.query?.redirects || []) redir.set(r.from, r.to);
    const byTitle = new Map();
    for (const p of j.query?.pages || []) if (p.pageprops?.wikibase_item) byTitle.set(p.title, p.pageprops.wikibase_item);
    for (const t of chunk) {
      let x = norm.get(t) || t;
      x = redir.get(x) || x;
      if (byTitle.has(x)) out.set(t, byTitle.get(x));
    }
  }
  return out;
}

export async function wikitext(title) {
  const j = await wikiApi({ action: "parse", prop: "wikitext", redirects: "1", page: title });
  return j.parse?.wikitext || "";
}

export async function pool(items, n, fn) {
  const res = new Array(items.length);
  let k = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (k < items.length) { const i = k++; res[i] = await fn(items[i], i); }
  }));
  return res;
}
