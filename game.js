// ============================================================
// K-Maç oyun mantığı
// Eksen tipleri: club (kulüp), league (lig), nat (milliyet), trophy (kupa)
// Şablonlardan rastgele kriter üretilir; her karede en az
// SETTINGS.minAnswersPerCell geçerli cevap yoksa yeniden üretilir.
// ============================================================

let DATA = null;          // { players: [...] }
let NAT_POOL = [];        // yeterli oyuncusu olan milliyetler [{qid,label,count}]
let axes = null;          // [A(satır), B, C]
let board, names, cellUsed, globalUsed, turn, over, selCell, stealMode;

const GRAY = [[0,0],[0,1],[1,1],[1,0]];
const GROUPS = (() => {
  const g = [];
  [0,4].forEach(r => g.push([r, r+1, r+2, r+3]));
  [[0,1],[1,2],[2,3],[3,0]].forEach(p => g.push([p[0], p[1], p[0]+4, p[1]+4]));
  return g;
})();

// ---------- Eksenler ----------
const AXIS_DEFS = {
  club: {
    pool: () => Object.keys(CLUBS),
    test: (p, v) => p.c.includes(v),
    long: v => `${CLUBS[v].name} forması giydi`,
    short: v => CLUBS[v].name,
  },
  league: {
    pool: () => Object.keys(LEAGUES),
    test: (p, v) => p.l.includes(v),
    long: v => ({en:"Premier League'de",es:"La Liga'da",it:"Serie A'da",de:"Bundesliga'da",fr:"Ligue 1'de",tr:"Süper Lig'de"}[v]) + " oynadı",
    short: v => LEAGUES[v],
  },
  nat: {
    pool: () => NAT_POOL.map(x => x.qid),
    test: (p, v) => p.nat === v,
    long: v => natLabel(v),
    short: v => natLabel(v),
  },
  trophy: {
    pool: () => Object.keys(TROPHY_LABELS),
    test: (p, v) => p.t.includes(v),
    long: v => TROPHY_LABELS[v].long,
    short: v => TROPHY_LABELS[v].short,
  },
};

function natLabel(qid) {
  const hit = NAT_POOL.find(x => x.qid === qid);
  return hit ? hit.label : qid;
}

// Şablonlar: her eleman bir eksen tipi. İki nat asla birlikte olmaz.
const TEMPLATES = [
  ["club", "club", "nat"],
  ["club", "nat", "trophy"],
  ["club", "club", "trophy"],
  ["trophy", "trophy", "club"],
  ["trophy", "trophy", "nat"],
  ["league", "trophy", "club"],
  ["league", "league", "trophy"],
  ["league", "nat", "trophy"],
  ["league", "league", "nat"],
  ["league", "league", "club"],
];

function rand(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function pick2(arr) {
  const a = rand(arr);
  let b = rand(arr);
  let guard = 0;
  while (b === a && guard++ < 50) b = rand(arr);
  return b === a ? null : [a, b];
}

function templateConflicts(instAxes) {
  const clubVals = [], leagueVals = [], trophyVals = [];
  for (const ax of instAxes) {
    if (ax.type === "club") clubVals.push(...ax.vals);
    if (ax.type === "league") leagueVals.push(...ax.vals);
    if (ax.type === "trophy") trophyVals.push(...ax.vals);
  }
  // Aynı değer iki eksende olmasın
  const all = instAxes.flatMap(a => a.vals.map(v => a.type + ":" + v));
  if (new Set(all).size !== all.length) return true;
  // Lig ekseni, şablondaki bir kulübün kendi ligiyle çakışmasın (bariz kare)
  for (const c of clubVals) if (leagueVals.includes(CLUBS[c].league)) return true;
  // Lig ekseni + aynı ligin şampiyonluk kupası birlikte olmasın
  for (const t of trophyVals) {
    if (t.startsWith("c_") && leagueVals.includes(t.slice(2))) return true;
  }
  return false;
}

function cellPlayers(r, c, ax = axes) {
  const [A, B, C] = ax;
  const av = A.vals[r], bv = B.vals[GRAY[c][0]], cv = C.vals[GRAY[c][1]];
  return DATA.players.filter(p => A.def.test(p, av) && B.def.test(p, bv) && C.def.test(p, cv));
}

function generateCriteria() {
  const min = SETTINGS.minAnswersPerCell;
  for (let i = 0; i < SETTINGS.maxGenAttempts; i++) {
    const tpl = rand(TEMPLATES);
    const inst = [];
    let ok = true;
    for (const type of tpl) {
      const vals = pick2(AXIS_DEFS[type].pool());
      if (!vals) { ok = false; break; }
      inst.push({ type, vals, def: AXIS_DEFS[type] });
    }
    if (!ok || templateConflicts(inst)) continue;
    // Satır eksenini rastgele seç
    inst.sort(() => Math.random() - 0.5);
    let feasible = true;
    for (let r = 0; r < 2 && feasible; r++)
      for (let c = 0; c < 4 && feasible; c++)
        if (cellPlayers(r, c, inst).length < min) feasible = false;
    if (feasible) return inst;
  }
  return null;
}

// ---------- İsim eşleştirme ----------
function norm(s) {
  return s
    .toLowerCase()
    .replaceAll("ı", "i")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z ]/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function findMatch(input, list) {
  const raw = norm(input);
  if (raw.length < 3) return null;
  let best = null;
  for (const p of list) {
    const n = norm(p.n);
    if (n === raw) return p;                                   // tam eşleşme
    const parts = n.split(" ");
    if (raw === parts[parts.length - 1] && raw.length >= 4) best = best || p; // soyad
    if (raw.length >= 5 && n.includes(raw)) best = best || p;  // parça
  }
  return best;
}

// ---------- Oyun kodu (seed) ----------
// Kod, kriterlerin kendisini taşır: "club:gs+fb.trophy:ucl+wc.nat:Q43+Q155"
// Sıra: A(satır).B.C — veri değişse bile aynı kod aynı oyunu açar.
function serializeGame() {
  return axes.map(ax => `${ax.type}:${ax.vals.join("+")}`).join(".");
}

function parseGameCode(code) {
  const parts = code.trim().split(".");
  if (parts.length !== 3) throw new Error("Kod 3 eksenden oluşmalı.");
  const inst = parts.map(p => {
    const [type, valStr] = p.split(":");
    const def = AXIS_DEFS[type];
    if (!def) throw new Error(`Bilinmeyen eksen tipi: ${type}`);
    const vals = (valStr || "").split("+");
    if (vals.length !== 2 || vals[0] === vals[1]) throw new Error(`Geçersiz değerler: ${p}`);
    for (const v of vals) {
      const okVal =
        (type === "club" && CLUBS[v]) ||
        (type === "league" && LEAGUES[v]) ||
        (type === "trophy" && TROPHY_LABELS[v]) ||
        (type === "nat" && DATA.players.some(pl => pl.nat === v));
      if (!okVal) throw new Error(`Tanınmayan değer: ${v}`);
    }
    return { type, vals, def };
  });
  if (inst.filter(a => a.type === "nat").length > 1) throw new Error("İki milliyet ekseni olamaz.");
  return inst;
}

function loadCodeFromInput() {
  const raw = el("codeIn").value;
  if (!raw.trim()) return;
  try {
    const inst = parseGameCode(raw);
    // Fizibilite: zayıf kareler varsa uyar ama yine de aç (kürasyon için)
    let weakest = Infinity;
    for (let r = 0; r < 2; r++)
      for (let c = 0; c < 4; c++)
        weakest = Math.min(weakest, cellPlayers(r, c, inst).length);
    startGame(inst);
    if (weakest === 0) showCodeMsg("Uyarı: bu kodda cevabı OLMAYAN kare var!", true);
    else if (weakest < SETTINGS.minAnswersPerCell)
      showCodeMsg(`Uyarı: en dar karede yalnızca ${weakest} cevap var.`, true);
    else showCodeMsg("Kod yüklendi.", false);
  } catch (err) {
    showCodeMsg("Kod okunamadı: " + err.message, true);
  }
}

function showCodeMsg(t, isErr) {
  const m = el("codeMsg");
  m.textContent = t;
  m.className = isErr ? "error" : "muted";
  m.style.display = "block";
  setTimeout(() => { m.style.display = "none"; }, 4000);
}

function copyCode() {
  const url = location.origin + location.pathname + "?g=" + encodeURIComponent(serializeGame());
  navigator.clipboard?.writeText(url).then(
    () => showCodeMsg("Paylaşım linki kopyalandı.", false),
    () => showCodeMsg(url, false)
  );
}

// ---------- Oyun akışı ----------
function el(id) { return document.getElementById(id); }

function startGame(inst) {
  axes = inst;
  el("genError").style.display = "none";
  board = Array(8).fill(null);
  names = Array(8).fill("");
  cellUsed = Array.from({ length: 8 }, () => new Set());
  globalUsed = new Set();
  turn = "X"; over = false; selCell = null;
  buildGrid();
  updateBadge();
  el("gameCode").value = serializeGame();
  el("answerBox").style.display = "none";
  el("winBox").style.display = "none";
  el("devPanel").style.display = "none";
  el("gameArea").style.display = "block";
}

function newGame() {
  const inst = generateCriteria();
  if (!inst) {
    el("genError").style.display = "block";
    return;
  }
  startGame(inst);
}

function buildGrid() {
  const [A, B, C] = axes;
  let h = "<div></div>";
  for (let c = 0; c < 4; c++) {
    h += `<div class="colH">${B.def.short(B.vals[GRAY[c][0]])} · ${C.def.short(C.vals[GRAY[c][1]])}<br><span class="gc">BC=${GRAY[c][0]}${GRAY[c][1]}</span></div>`;
  }
  for (let r = 0; r < 2; r++) {
    h += `<div class="rowH">${A.def.long(A.vals[r])}<br><span class="gc">A=${r}</span></div>`;
    for (let c = 0; c < 4; c++) {
      const i = r * 4 + c;
      h += `<div class="cell" id="c${i}" onclick="pick(${i})"></div>`;
    }
  }
  el("grid").innerHTML = h;
}

function descOf(i) {
  const [A, B, C] = axes;
  const r = Math.floor(i / 4), c = i % 4;
  return `${A.def.long(A.vals[r])} + ${B.def.long(B.vals[GRAY[c][0]])} + ${C.def.long(C.vals[GRAY[c][1]])}`;
}

function updateBadge() {
  const b = el("turnBadge");
  b.textContent = "Sıra: " + turn;
  b.className = "badge " + (turn === "X" ? "bx" : "bo");
}

function pick(i) {
  if (over) return;
  const stealOn = el("optSteal").checked;
  if (board[i] === turn) return;
  if (board[i] !== null && !stealOn) return;
  stealMode = board[i] !== null;
  if (selCell !== null) el("c" + selCell).classList.remove("sel");
  selCell = i;
  el("c" + i).classList.add("sel");
  el("cellDesc").textContent =
    (stealMode ? "Çalma girişimi — bu karede daha önce kullanılmamış yeni bir isim gerekiyor. Şart: " : "Kare şartı: ") + descOf(i);
  el("feedback").style.display = "none";
  el("answerBox").style.display = "block";
  renderDevList(i);
  const g = el("guess"); g.value = ""; g.focus();
}

// Geliştirme yardımcısı: tıklanan kare için geçerli oyuncu listesi
function renderDevList(i) {
  const r = Math.floor(i / 4), c = i % 4;
  const list = cellPlayers(r, c).slice().sort((a, b) => a.n.localeCompare(b.n, "tr"));
  el("devCellName").textContent = descOf(i);
  el("devCount").textContent = list.length + " geçerli oyuncu";
  el("devList").innerHTML = list.map(p => {
    const key = p.id || norm(p.n);
    const used = cellUsed[i].has(key) ? " devUsed" : "";
    return `<span class="devP${used}">${p.n.replace(/</g, "&lt;")}</span>`;
  }).join("");
  el("devPanel").style.display = "block";
}

function cancelPick() {
  if (selCell !== null) el("c" + selCell).classList.remove("sel");
  selCell = null;
  el("answerBox").style.display = "none";
}

function showFb(t) { const f = el("feedback"); f.textContent = t; f.style.display = "block"; }

function submitGuess() {
  if (selCell === null || over) return;
  const i = selCell, r = Math.floor(i / 4), c = i % 4;
  const match = findMatch(el("guess").value, cellPlayers(r, c));
  const fail = msg => { showFb(msg); setTimeout(() => { cancelPick(); switchTurn(); }, 1600); };
  if (!match) return fail("Şartı sağlayan bir oyuncu bulunamadı — sıra rakibe geçti.");
  const key = match.id || norm(match.n);
  if (cellUsed[i].has(key)) return fail("Bu isim bu karede zaten kullanıldı — çalmak için yeni bir isim gerekiyor. Sıra rakibe geçti.");
  if (el("optUnique").checked && globalUsed.has(key)) return fail("Bu oyuncu bu oyunda zaten kullanıldı (tek kullanım modu). Sıra rakibe geçti.");
  cellUsed[i].add(key);
  globalUsed.add(key);
  claim(i, turn, match.n, stealMode);
  cancelPick();
  const w = checkWin();
  if (w) return endGame(turn, w);
  if (board.every(v => v !== null)) {
    const stealOn = el("optSteal").checked;
    if (!stealOn || noFreshNames()) return endGame(null, null);
  }
  switchTurn();
}

function noFreshNames() {
  for (let i = 0; i < 8; i++) {
    const r = Math.floor(i / 4), c = i % 4;
    const fresh = cellPlayers(r, c).some(p => {
      const key = p.id || norm(p.n);
      if (cellUsed[i].has(key)) return false;
      if (el("optUnique").checked && globalUsed.has(key)) return false;
      return true;
    });
    if (fresh) return false;
  }
  return true;
}

function claim(i, pl, name, stolen) {
  board[i] = pl;
  names[i] = name;
  const c = el("c" + i);
  c.classList.remove("sel", "x", "o");
  c.classList.add(pl === "X" ? "x" : "o");
  c.innerHTML = `<span class="mark">${pl}</span><span class="pname">${name.replace(/</g, "&lt;")}</span>` +
    (stolen ? `<span class="stealtag">↔ çalındı</span>` : "");
}

function switchTurn() { turn = turn === "X" ? "O" : "X"; updateBadge(); }
function passTurn() { if (over) return; cancelPick(); switchTurn(); }

function checkWin() {
  for (const g of GROUPS) if (g.every(i => board[i] === turn)) return g;
  return null;
}

function endGame(winner, g) {
  over = true;
  el("winBox").style.display = "block";
  if (winner) {
    g.forEach(i => el("c" + i).classList.add("winner"));
    el("winText").textContent = winner + " kazandı!";
    const isRow = g[0] + 1 === g[1] && g[1] + 1 === g[2];
    el("winSub").textContent = isRow
      ? "Tam satır grubu (1×4) tamamlandı."
      : "2×2 K-Map grubu tamamlandı" + (g.includes(0) && g.includes(3) ? " — sarmal bitişiklikle kenar sütunlar birleşti." : ".");
  } else {
    el("winText").textContent = "Berabere";
    el("winSub").textContent = "Kareler doldu ve oynanabilecek yeni isim kalmadı.";
  }
}

// ---------- Veri kurulumu ----------
function computeNatPool() {
  const counts = new Map();
  for (const p of DATA.players) {
    if (!p.nat || !p.natL) continue;
    const e = counts.get(p.nat) || { qid: p.nat, label: p.natL, count: 0 };
    e.count++;
    counts.set(p.nat, e);
  }
  NAT_POOL = [...counts.values()].filter(x => x.count >= SETTINGS.minNatCount);
}

function activateData(data) {
  DATA = data;
  computeNatPool();
  el("setup").style.display = "none";
  const notes = [
    ...(data.skipped?.length ? [`atlanan: ${data.skipped.join(", ")}`] : []),
    ...(data.warnings?.length ? [`doğrulanamayan: ${data.warnings.join("; ")}`] : []),
  ];
  el("dataInfo").textContent =
    `${DATA.players.length} oyuncu · ${new Date(DATA.built).toLocaleDateString("tr-TR")} tarihli Wikidata verisi` +
    (notes.length ? " · " + notes.join(" · ") : "");
  el("btnExport").style.display = "inline";
  // URL'de oyun kodu varsa onu aç
  const urlCode = new URLSearchParams(location.search).get("g");
  if (urlCode) {
    el("codeIn").value = urlCode;
    loadCodeFromInput();
    if (axes) return;
  }
  newGame();
}

async function downloadData() {
  const btn = el("btnFetch");
  btn.disabled = true;
  const bar = el("progressBar"), txt = el("progressText");
  el("progressWrap").style.display = "block";
  try {
    const data = await buildDataset((frac, msg) => {
      bar.style.width = Math.round(frac * 100) + "%";
      txt.textContent = msg;
    });
    if (!saveCache(data)) {
      txt.textContent = "Uyarı: veri önbelleğe sığmadı, bu oturum için bellekte tutulacak.";
    }
    activateData(data);
  } catch (err) {
    txt.textContent = "Hata: " + err.message + " — tekrar deneyin.";
    console.error(err);
  } finally {
    btn.disabled = false;
  }
}

function refreshData() {
  clearCache();
  el("gameArea").style.display = "none";
  el("setup").style.display = "block";
}

window.addEventListener("DOMContentLoaded", async () => {
  el("guess")?.addEventListener("keydown", e => { if (e.key === "Enter") submitGuess(); });
  // 1) Repoda players.json varsa onu kullan (ziyaretçi indirme yapmaz)
  try {
    const r = await fetch("players.json");
    if (r.ok) {
      const data = await r.json();
      if (data.players?.length) { activateData(data); return; }
    }
  } catch { /* yoksa devam */ }
  // 2) Daha önce indirilmiş yerel önbellek
  const cached = loadCache();
  if (cached && cached.players?.length) activateData(cached);
});
