// ============================================================
// Karnaugh Football: arayüz ve oyun akışı
// Yerel: reducer doğrudan çalışır.
// Online: ev sahibi reducer'ı çalıştırır ve durumu yayınlar;
//         misafir yalnızca eylem gönderir ve gelen durumu çizer.
// ============================================================
import { BRAND, SETTINGS } from "./config.js";
import * as E from "./engine.js";
import { openRoom, newRoomCode, cleanCode } from "./net.js";

const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const DEV = new URLSearchParams(location.search).has("dev");
const PROTO = 3;

let ds = null;          // Dataset
let G = null;           // { mode:"local"|"daily"|"host"|"guest", inst, state, names:[a,b], me:0|1|null, link }
let sel = null;         // seçili kare
let acItems = [], acIdx = 0;
let tickTimer = null, clockSkew = 0, resultTimer = null;

// ---------- Görünümler ----------
function show(view) {
  for (const v of document.querySelectorAll(".view")) v.hidden = v.id !== view;
  document.body.dataset.view = view;
}
function toast(msg, kind = "") {
  const t = $("toast");
  t.textContent = msg; t.className = "toast " + kind; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600);
}
function homeErr(msg) { const e = $("homeErr"); e.textContent = msg || ""; e.hidden = !msg; }

// ---------- Açılış ----------
async function boot() {
  show("vLoading");
  bindStatic();
  try {
    const r = await fetch("data/players.json", { cache: "default" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    ds = new E.Dataset(await r.json());
  } catch (e) {
    $("loadMsg").textContent = "Veritabanı yüklenemedi. Sayfayı yenileyin. (" + e.message + ")";
    return;
  }
  const d = new Date(ds.built);
  $("dataLine").textContent = `${ds.players.length.toLocaleString("tr-TR")} futbolcu · ${ds.clubs.length} kulüp · 1992–93'ten bugüne · veri tarihi ${d.toLocaleDateString("tr-TR")}`;
  restorePrefs();
  renderDailyHome();
  const q = new URLSearchParams(location.search);
  if (q.get("oda")) { $("joinCode").value = cleanCode(q.get("oda")); show("vHome"); return askNick("join"); }
  if (q.has("gunluk")) { show("vHome"); return startDaily(); }
  if (q.get("g")) { show("vHome"); return openCode(q.get("g")); }
  show("vHome");
}

function restorePrefs() {
  try {
    const p = JSON.parse(localStorage.getItem("kareas_prefs") || "{}");
    if (p.me) $("nameMe").value = p.me;
    if (p.other) $("nameOther").value = p.other;
    if (p.steal != null) $("optSteal").checked = p.steal;
    if (p.unique != null) $("optUnique").checked = p.unique;
    if (p.timer != null) $("optTimer").value = String(p.timer);
    if (p.level) $("optLevel").value = p.level;
  } catch { /* yoksay */ }
}
function savePrefs() {
  try {
    localStorage.setItem("kareas_prefs", JSON.stringify({
      me: $("nameMe").value.trim(), other: $("nameOther").value.trim(),
      steal: $("optSteal").checked, unique: $("optUnique").checked, timer: +$("optTimer").value, level: $("optLevel").value,
    }));
  } catch { /* yoksay */ }
}
const optsFromForm = () => ({ steal: $("optSteal").checked, unique: $("optUnique").checked, timer: +$("optTimer").value });
// Takma ad: boşluklar sadeleşir, kontrol karakterleri atılır, en çok 16 karakter
const cleanNick = s => String(s ?? "").replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, 16);
const myName = () => cleanNick($("nameMe").value) || "Oyuncu 1";

function bindStatic() {
  $("btnLocal").onclick = () => { savePrefs(); startLocal(); };
  $("btnDaily").onclick = () => { savePrefs(); startDaily(); };
  $("btnHost").onclick = () => { savePrefs(); askNick("host"); };
  $("joinForm").onsubmit = e => {
    e.preventDefault(); savePrefs();
    if (cleanCode($("joinCode").value).length < 4) return homeErr("Davet kodunu gir.");
    askNick("join");
  };
  $("nickForm").onsubmit = e => {
    e.preventDefault();
    const n = cleanNick($("nickIn").value);
    if (!n) { $("nickErr").hidden = false; $("nickIn").focus(); return; }
    $("nameMe").value = n; savePrefs();
    const kind = $("dlgNick").dataset.kind;
    $("dlgNick").close();
    if (kind === "host") hostRoom(); else joinRoom();
  };
  $("nickIn").addEventListener("input", () => { $("nickErr").hidden = true; });
  $("nickPicks").onclick = e => { const b = e.target.closest("button"); if (b) { $("nickIn").value = b.textContent; $("nickErr").hidden = true; } };
  $("btnDraw").onclick = drawClick;
  $("btnOfferCancel").onclick = withdrawOffer;
  $("btnOfferYes").onclick = () => { $("dlgOffer").dataset.handled = "1"; $("dlgOffer").close(); answerOffer(true); };
  $("btnOfferNo").onclick = () => { $("dlgOffer").dataset.handled = "1"; $("dlgOffer").close(); answerOffer(false); };
  // Pencere başka yoldan kapanırsa (Esc, dışına tıklama) teklif reddedilmiş sayılır
  $("dlgOffer").addEventListener("close", () => {
    const d = $("dlgOffer");
    if (d.dataset.handled !== "1" && G?.offer && String(G.offer.id) === d.dataset.id && G.offer.s !== G.me) answerOffer(false);
    d.dataset.handled = "1";
  });
  $("btnCode").onclick = () => openCode($("codeIn").value);
  $("btnLobbyCancel").onclick = leave;
  $("btnCopyInvite").onclick = () => copy(inviteUrl(), "Davet linki kopyalandı.");
  if (navigator.share) { $("btnShareInvite").hidden = false; $("btnShareInvite").onclick = () => navigator.share({ title: BRAND.name, text: `${BRAND.name} oynayalım! Oda kodu: ${G?.code}`, url: inviteUrl() }).catch(() => {}); }
  $("btnPass").onclick = () => act({ t: "pass" });
  $("btnNew").onclick = newBoard;
  $("btnShareBoard").onclick = () => copy(location.origin + location.pathname + "?g=" + encodeURIComponent(G.state.code), "Tahta linki kopyalandı. Aynı kriterlerle başkaları da oynayabilir.");
  $("btnLeave").onclick = () => { if (G?.link && G.state.winner === null && !confirm("Oyundan çıkılsın mı?")) return; leave(); };
  $("btnAskClose").onclick = closeAsk;
  $("btnDailyEnd").onclick = () => {
    if (G.state.winner !== null) return showDailyResult();
    if (confirm("Günün tahtası bitirilsin mi? Kalan tahminlerin yanar.")) act({ t: "giveup" });
  };
  $("btnDailyShare").onclick = shareDaily;
  $("btnRematch").onclick = rematch;
  $("btnResultClose").onclick = () => { $("dlgResult").close(); toast("Cevapları görmek için bir kareye dokun."); };
  for (const b of document.querySelectorAll("[data-open]")) b.onclick = () => $(b.dataset.open).showModal();
  for (const d of document.querySelectorAll("dialog")) {
    d.addEventListener("click", e => { if (e.target === d || e.target.hasAttribute("data-close")) d.close(); });
  }
  const g = $("guess");
  g.addEventListener("input", () => renderAc(g.value));
  g.addEventListener("keydown", e => {
    if (e.key === "ArrowDown") { e.preventDefault(); acIdx = Math.min(acIdx + 1, acItems.length - 1); paintAc(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); acIdx = Math.max(acIdx - 1, 0); paintAc(); }
    else if (e.key === "Enter") { e.preventDefault(); if (acItems[acIdx]) choose(acItems[acIdx]); }
    else if (e.key === "Escape") closeAsk();
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !$("ask").hidden) closeAsk();
  });
}

async function copy(text, okMsg) {
  try { await navigator.clipboard.writeText(text); toast(okMsg, "ok"); }
  catch { prompt("Kopyala:", text); }
}
const inviteUrl = () => `${location.origin}${location.pathname}?oda=${G?.code || ""}`;

// ---------- Takma ad ----------
const NICK_IDEAS = ["Libero", "Golcü", "Kaptan", "Onbir", "Ofsayt", "Pivot", "Kanat", "Stoper", "Frikik", "Röveşata", "Kaleci", "Forvet"];
function askNick(kind) {
  const d = $("dlgNick");
  d.dataset.kind = kind;
  $("nickIn").value = cleanNick($("nameMe").value);
  $("nickIn").placeholder = "ör. " + NICK_IDEAS[0];
  $("nickErr").hidden = true;
  const ideas = [...NICK_IDEAS].sort(() => Math.random() - .5).slice(0, 4);
  $("nickPicks").innerHTML = ideas.map(n => `<button type="button" class="secondary">${esc(n)}</button>`).join("");
  $("btnNickOk").textContent = kind === "host" ? "Odayı kur" : "Odaya katıl";
  $("nickSub").textContent = kind === "host" ? "Rakibin seni bu adla görecek." : `${cleanCode($("joinCode").value)} odasına bu adla katılacaksın.`;
  if (!d.open) d.showModal();
  setTimeout(() => { $("nickIn").focus(); $("nickIn").select(); }, 30);
}

// ---------- Oyun kurulumları ----------
function freshInst(seed) {
  const level = $("optLevel").value;
  const inst = E.generate(ds, seed ?? (crypto.getRandomValues(new Uint32Array(1))[0]), { level }) || E.generate(ds, seed ?? Date.now());
  if (!inst) throw new Error("Uygun tahta üretilemedi, tekrar deneyin.");
  return inst;
}

function startLocal(inst) {
  stopNet();
  inst ||= freshInst();
  G = {
    mode: "local", inst, me: null,
    names: [myName(), $("nameOther").value.trim().slice(0, 16) || "Oyuncu 2"],
    state: E.newState(E.serialize(inst), optsFromForm()),
  };
  G.state.turnAt = Date.now();
  history.replaceState(null, "", location.pathname);
  enterGame();
}

// Günün tahtası: tek kişilik, günde bir kez. Tahta data/daily.json'da o güne elle seçilmiş kod varsa o,
// yoksa tarihten türetilen tohumla herkes için aynı tahta.
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
const dayLabel = d => new Date(d).toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
const loadJson = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const saveJson = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* yoksay */ } };
const savedDaily = d => { const s = loadJson("kareas_daily"); return s?.date === d ? s : null; };

function renderDailyHome() {
  const d = today(), s = savedDaily(d), streak = E.liveStreak(loadJson("kareas_daily_stats"), d);
  $("dailyDate").textContent = !s ? dayLabel(d) : s.winner !== null ? `${E.dailyFilled(s)}/8 · bitti` : `${E.dailyFilled(s)}/8 · devam et`;
  $("dailyNote").textContent = "Tek kişilik, günde bir tahta." + (streak > 1 ? ` Serin: ${streak} gün.` : "");
}

async function startDaily() {
  const d = today();
  const saved = savedDaily(d);
  if (saved) {
    try { return enterDaily(E.parseCode(ds, saved.code), saved); } catch { /* bozuk kayıt: baştan */ }
  }
  let code = null;
  try { const r = await fetch("data/daily.json", { cache: "no-cache" }); if (r.ok) code = (await r.json())[d] || null; } catch { /* yoksa türet */ }
  let inst = null;
  if (code) { try { inst = E.parseCode(ds, code); } catch { inst = null; } }
  if (!inst) inst = E.generate(ds, +d.replaceAll("-", ""), { level: "normal" });
  if (!inst) return homeErr("Günün tahtası üretilemedi.");
  enterDaily(inst, E.newDaily(E.serialize(inst), d));
}
function enterDaily(inst, state) {
  stopNet();
  G = { mode: "daily", inst, me: 0, names: ["Sen", ""], state };
  history.replaceState(null, "", location.pathname);
  enterGame();
  if (state.winner !== null) showDailyResult();
}
function dailyAct(a) {
  const r = E.applyDaily(ds, G.inst, G.state, a);
  if (r.error) return toast(r.error, "err");
  const prev = G.state;
  G.state = r.state;
  saveJson("kareas_daily", G.state);
  if (G.state.winner !== null) saveJson("kareas_daily_stats", E.dailyStats(loadJson("kareas_daily_stats"), G.state.date, E.dailyFilled(G.state)));
  closeAsk();
  render(prev);
}
function showDailyResult() {
  const s = G.state, n = E.dailyFilled(s), st = loadJson("kareas_daily_stats") || {};
  $("dayBadge").textContent = n;
  $("dayTitle").textContent = n === 8 ? "Tahtayı tamamladın!" : `8 karenin ${n} tanesini doldurdun`;
  $("daySub").textContent = `${dayLabel(s.date)} · ${E.DAILY_GUESSES - s.left} tahmin`;
  $("dayGrid").innerHTML = s.board.map(v => `<i class="${v ? "ok" : ""}"></i>`).join("");
  $("dayStreak").textContent = E.liveStreak(st, today());
  $("dayBest").textContent = st.best || 0;
  $("dayPlayed").textContent = st.played || 0;
  if (!$("dlgDaily").open) $("dlgDaily").showModal();
}
function shareDaily() {
  const s = G.state, url = location.origin + location.pathname + "?gunluk";
  const text = E.dailyShare(s, `${BRAND.name} · ${dayLabel(s.date)}`, E.liveStreak(loadJson("kareas_daily_stats"), s.date)) + "\n" + url;
  if (navigator.share && matchMedia("(pointer: coarse)").matches) navigator.share({ text }).catch(() => {});
  else copy(text, "Sonuç kopyalandı.");
}

function openCode(code) {
  try {
    const inst = E.parseCode(ds, decodeURIComponent(String(code).trim()));
    const counts = E.cellCounts(ds, inst);
    startLocal(inst);
    const min = Math.min(...counts);
    if (min === 0) toast("Uyarı: bu tahtada cevabı olmayan kare var.", "err");
  } catch (e) { homeErr("Tahta kodu okunamadı: " + e.message); }
}

// Online'da yeni tahta ve rövanş iki tarafın onayıyla olur; aynı ekranda hemen.
function newBoard() {
  if (G.mode !== "local") return propose("new");
  if (G.state.winner === null && G.state.moves > 0 && !confirm("Bu tahta bitmeden yenisine geçilsin mi?")) return;
  startNew();
}
function startNew() {
  G.offer = null;
  if (G.state.winner !== null) return rematchNow();
  const inst = freshInst();
  const s = E.newState(E.serialize(inst), G.state.opts);
  s.score = [...G.state.score]; s.turnAt = Date.now();
  G.inst = inst; G.state = s;
  resetBoardView(); render(null); broadcast();
}

// Tahta değişince (yeni tahta, rövanş) başlıkları ve geçmişi baştan kur
function resetBoardView() {
  closeAsk();
  clearTimeout(resultTimer);
  $("feed").innerHTML = "";
  delete $("board").dataset.win;
  if ($("dlgResult").open) $("dlgResult").close();
  buildBoard();
}

function rematch() {
  if (G.mode !== "local") return propose("new");
  rematchNow();
}
function rematchNow() {
  G.offer = null;
  const inst = freshInst();
  G.inst = inst;
  G.state = E.rematch(G.state, E.serialize(inst));
  G.state.turnAt = Date.now();
  resetBoardView(); render(null); broadcast();
}

// ---------- Online ----------
async function hostRoom() {
  homeErr("");
  stopNet();
  const inst = freshInst();
  const opts = optsFromForm();
  const on = {
    message: m => { if (G?.link) onHostMsg(m); },
    "peer-left": () => setNet("Rakibin bağlantısı koptu, bekleniyor…", "warn"),
    "peer-join": () => setNet("", ""),
    error: e => setNet(e.message, "warn"),
  };
  let code, link;
  for (let i = 0; i < 4; i++) {
    code = newRoomCode();
    try { link = await withBusy($("btnHost"), "Oda açılıyor…", () => openRoom({ role: "host", code, on })); break; }
    catch (e) { if (e.code !== "taken") return homeErr(e.message); }
  }
  if (!link) return homeErr("Oda açılamadı, tekrar deneyin.");
  G = { mode: "host", code, link, inst, me: 0, names: [myName(), "Rakip"], state: E.newState(E.serialize(inst), opts), started: false, offer: null, cool: {} };
  $("lobbyCode").textContent = code;
  $("lobbyStatus").textContent = "Rakip bekleniyor…";
  history.replaceState(null, "", location.pathname);
  show("vLobby");
}

function onHostMsg(m) {
  if (!m || typeof m !== "object") return;
  if (m.k === "hello") {
    if (m.proto !== PROTO) { G.link.send({ k: "bye", why: "Sürüm uyuşmuyor, sayfayı yenileyin." }); return; }
    if (m.data !== ds.built) toast("Rakibin veri sürümü farklı; sayfayı yenilemesi iyi olur.");
    G.names[1] = cleanNick(m.name) || "Rakip";
    if (!G.started) { G.started = true; G.state.turnAt = Date.now(); enterGame(); }
    else render();
    broadcast();
  } else if (m.k === "act" && m.a && typeof m.a === "object") {
    const a = { t: String(m.a.t), cell: m.a.cell, p: typeof m.a.p === "string" ? m.a.p : null, s: 1 };
    const r = E.apply(ds, G.inst, G.state, a, Date.now());
    if (r.error) { G.link.send({ k: "err", msg: r.error, act: true }); broadcast(); return; }
    commit(r.state);
  } else if (m.k === "offer") {
    if (G.started) hostOffer(String(m.o), 1);
  } else if (m.k === "answer") {
    hostAnswer(m.yes === true, 1, m.id);
  } else if (m.k === "withdraw") {
    if (G.offer?.s === 1 && G.offer.id === m.id) { G.offer = null; broadcast(); renderOffer(); }
  } else if (m.k === "emo") {
    react(1, m.e);
  }
}

let joinWatch = null;
async function joinRoom() {
  homeErr("");
  const code = cleanCode($("joinCode").value);
  if (code.length < 4) return homeErr("Davet kodunu gir.");
  stopNet();
  // G, bağlantıdan önce kurulur: el sıkışmada gelen ilk durum mesajı kaybolmaz
  const me = { mode: "guest", code, link: null, inst: null, me: 1, names: ["Rakip", myName()], state: null, offer: null };
  G = me;
  const on = {
    message: m => { if (G === me) onGuestMsg(m); },
    "peer-join": l => { if (G !== me) return; setNet("", ""); l.send({ k: "hello", proto: PROTO, name: myName(), data: ds.built }); },
    "peer-left": () => { if (G === me) setNet("Ev sahibiyle bağlantı koptu, yeniden deneniyor…", "warn"); },
    error: e => { if (G !== me) return; if (!me.state) { homeErr(e.message); leave(true); } else setNet(e.message, "warn"); },
  };
  try { me.link = await withBusy($("joinForm").querySelector("button"), "Bağlanıyor…", () => openRoom({ role: "guest", code, on })); }
  catch (e) { if (G === me) G = null; return homeErr(e.message); }
  if (G !== me) { me.link.close(); return; }
  history.replaceState(null, "", location.pathname + "?oda=" + code);
  clearTimeout(joinWatch);
  joinWatch = setTimeout(() => { if (G === me && !me.state) homeErr("Ev sahibinden yanıt gelmedi. Kod doğru mu?"); }, 9000);
}

// Uzaktan gelen durumu doğrula: biçim bozuksa ya da taraf değerleri 0/1 değilse reddet
function validState(s) {
  const side = x => x === 0 || x === 1;
  if (!s || typeof s !== "object" || typeof s.code !== "string") return false;
  if (!Array.isArray(s.board) || s.board.length !== E.CELLS || !Array.isArray(s.used) || s.used.length !== E.CELLS) return false;
  if (!side(s.turn) || !Array.isArray(s.score) || s.score.length !== 2 || !s.score.every(Number.isFinite)) return false;
  if (!(s.winner === null || side(s.winner) || s.winner === "draw")) return false;
  if (s.group != null && !(Array.isArray(s.group) && s.group.every(Number.isInteger))) return false;
  for (const c of s.board) if (c !== null && !(typeof c === "object" && side(c.s) && typeof c.p === "string")) return false;
  if (s.last != null && !(typeof s.last === "object" && side(s.last.s))) return false;
  return true;
}

function onGuestMsg(m) {
  if (!m || typeof m !== "object") return;
  if (m.k === "state") {
    if (!validState(m.state) || !Array.isArray(m.names)) return;
    clockSkew = Number.isFinite(m.now) ? Date.now() - m.now : 0;
    const first = !G.state;
    const codeChanged = G.state?.code !== m.state.code;
    try { if (codeChanged) G.inst = E.parseCode(ds, m.state.code); }
    catch (e) { toast("Tahta açılamadı: " + e.message, "err"); return; }
    G.names = [cleanNick(m.names[0]) || "Rakip", cleanNick(m.names[1]) || "Sen"];
    G.offer = validOffer(m.offer) ? m.offer : null;
    // Hamlemizden önce yola çıkmış eski bir durum geldiyse iyimser durumu koru (titreme olmasın)
    const p = G.pending;
    if (p && !codeChanged && m.state.code === p.code && m.state.moves < p.moves && Date.now() - p.at < 8000) {
      G.confirmed = m.state;
      render(G.state);
      return;
    }
    G.pending = null;
    G.confirmed = m.state;
    const prev = G.state;
    G.state = m.state;
    if (first) enterGame();
    else if (codeChanged) { resetBoardView(); render(null); }
    else render(prev);
  } else if (m.k === "err") { if (m.act) revertPending(); toast(m.msg, "err"); }
  else if (m.k === "declined") toast(declinedMsg(m.o));
  else if (m.k === "full") { homeErr("Bu oda dolu."); leave(true); }
  else if (m.k === "bye") { homeErr(m.why || "Oda kapandı."); leave(true); }
  else if (m.k === "emo") react(0, m.e);
}

function broadcast() {
  if (G?.mode !== "host") return;
  G.link.send({ k: "state", state: G.state, names: G.names, offer: G.offer || null, now: Date.now() });
}

// ---------- Teklifler (online): yeni tahta / rövanş ve beraberlik ----------
// Ev sahibi tek yetkili: teklifi o tutar ve durumla birlikte yayınlar.
// G.offer = { k: "new"|"draw", s: teklif eden taraf, id }
let offerSeq = 0;
const validOffer = o => o && typeof o === "object" && (o.k === "new" || o.k === "draw") && (o.s === 0 || o.s === 1) && Number.isInteger(o.id);
const declinedMsg = k => k === "draw" ? "Rakip beraberlik teklifini reddetti." : "Rakip yeni tahta teklifini reddetti.";

function propose(k) {
  if (!G || G.mode === "local") return;
  if (k === "draw" && G.state.winner !== null) return;
  if (G.offer) return toast(G.offer.s === G.me ? "Teklifin yanıt bekliyor." : "Önce rakibin teklifini yanıtla.");
  if (G.mode === "guest") { G.link.send({ k: "offer", o: k }); return; }
  hostOffer(k, 0);
}
function hostOffer(k, s) {
  if ((k !== "new" && k !== "draw") || G.offer) return;
  if (k === "draw" && G.state.winner !== null) return;
  const until = G.cool[s + k] || 0;
  if (Date.now() < until) {
    const msg = `Yeni teklif için ${Math.ceil((until - Date.now()) / 1000)} sn bekle.`;
    if (s === 1) G.link.send({ k: "err", msg }); else toast(msg);
    return;
  }
  G.offer = { k, s, id: ++offerSeq };
  broadcast(); renderOffer();
}
function answerOffer(yes) {
  if (!G?.offer || G.offer.s === G.me) return;
  if (G.mode === "guest") { G.link.send({ k: "answer", id: G.offer.id, yes }); return; }
  hostAnswer(yes, 0, G.offer.id);
}
function hostAnswer(yes, side, id) {
  const o = G.offer;
  if (!o || o.s === side || o.id !== id) return;
  G.offer = null;
  if (!yes) {
    G.cool[o.s + o.k] = Date.now() + 10000; // reddedilen teklif 10 sn tekrarlanamaz
    if (o.s === 1) G.link.send({ k: "declined", o: o.k }); else toast(declinedMsg(o.k));
    broadcast(); renderOffer();
    return;
  }
  if (o.k === "draw") {
    const r = E.agreeDraw(G.state, Date.now());
    if (r.error) { broadcast(); renderOffer(); return; }
    commit(r.state);
  } else startNew();
}
function withdrawOffer() {
  if (!G?.offer || G.offer.s !== G.me) return;
  if (G.mode === "guest") { G.link.send({ k: "withdraw", id: G.offer.id }); return; }
  G.offer = null; broadcast(); renderOffer();
}
function drawClick() {
  if (!G || G.state.winner !== null) return;
  if (G.mode !== "local") return propose("draw");
  if (!confirm(`${G.names[0]} ve ${G.names[1]} beraberlikte anlaşıyor mu?`)) return;
  const r = E.agreeDraw(G.state, Date.now());
  if (!r.error) commit(r.state);
}
function renderOffer() {
  const o = G?.mode && G.mode !== "local" ? G.offer : null;
  const ended = G?.state?.winner != null;
  const mine = !!o && o.s === G.me;
  $("offerBar").hidden = !mine;
  if (mine) $("offerText").textContent = o.k === "draw" ? "Beraberlik teklifin rakibe iletildi, yanıt bekleniyor…" : (ended ? "Rövanş teklifin rakibe iletildi, yanıt bekleniyor…" : "Yeni tahta teklifin rakibe iletildi, yanıt bekleniyor…");
  $("resWait").hidden = !(mine && o.k === "new");
  const d = $("dlgOffer");
  if (o && !mine) {
    if (!d.open || d.dataset.id !== String(o.id)) {
      const who = G.names[o.s];
      $("offerBadge").textContent = o.k === "draw" ? "=" : "↻";
      $("offerTitle").textContent = o.k === "draw" ? `${who} beraberlik teklif ediyor` : ended ? `${who} rövanş istiyor` : `${who} yeni bir tahta istiyor`;
      $("offerSub").textContent = o.k === "draw" ? "Kabul edersen oyun berabere biter. Skor değişmez."
        : ended ? "Kabul edersen yeni bir tahtada rövanş başlar. Skor korunur."
        : "Kabul edersen bu tahta bırakılır ve yeni bir tahtaya geçilir. Skor korunur.";
      d.dataset.id = String(o.id); d.dataset.handled = "0";
      if (!d.open) d.showModal();
    }
  } else if (d.open) { d.dataset.handled = "1"; d.close(); }
  const busy = !!o;
  $("btnDraw").disabled = !G || ended || busy || (G.mode === "local" && G.state.moves === 0);
  $("btnNew").disabled = busy;
  $("btnRematch").disabled = busy;
}
function setNet(msg, kind) { const n = $("netState"); n.textContent = msg; n.className = "netState " + (kind || ""); }
function stopNet() { if (G?.link) { try { G.link.close(); } catch { /* yoksay */ } } }
function leave(silent) {
  stopNet(); clearInterval(tickTimer); clearTimeout(resultTimer); clearTimeout(joinWatch);
  closeAsk(); setNet("", "");
  G = null; sel = null;
  if ($("dlgOffer").open) { $("dlgOffer").dataset.handled = "1"; $("dlgOffer").close(); }
  $("offerBar").hidden = true;
  history.replaceState(null, "", location.pathname);
  if ($("dlgResult").open) $("dlgResult").close();
  renderDailyHome();
  show("vHome");
  if (silent !== true) homeErr("");
}
async function withBusy(btn, label, fn) {
  const old = btn.textContent; btn.disabled = true; btn.textContent = label;
  try { return await fn(); } finally { btn.disabled = false; btn.textContent = old; }
}

// ---------- Eylemler ----------
function myTurn() { return G && G.state.winner === null && (G.mode === "local" || G.state.turn === G.me); }

function act(a) {
  if (!G || G.state.winner !== null) return;
  if (G.mode === "daily") return dailyAct(a);
  if (!myTurn()) return toast("Sıra rakibinde.");
  const side = G.mode === "local" ? G.state.turn : G.me;
  if (G.mode === "guest") return guestAct({ ...a, s: side });
  const r = E.apply(ds, G.inst, G.state, { ...a, s: side }, Date.now());
  if (r.error) return toast(r.error, "err");
  commit(r.state);
}

// İyimser hamle (misafir): kurallar ve veri misafirde de var. Hamle önce yerelde uygulanır
// ve hemen çizilir; ev sahibinin onayı gelince onun durumu esas alınır. Ev sahibi
// reddederse (nadir: ör. süre o arada dolduysa) son onaylı duruma dönülür.
function guestAct(a) {
  const r = E.apply(ds, G.inst, G.state, a, Date.now() - clockSkew);
  if (r.error) return toast(r.error, "err");
  G.link.send({ k: "act", a });
  if (!G.pending) G.confirmed = G.state;
  G.pending = { moves: r.state.moves, code: r.state.code, at: Date.now() };
  const prev = G.state;
  G.state = r.state;
  closeAsk();
  render(prev);
}
function revertPending() {
  if (!G?.pending) return;
  G.pending = null;
  if (G.confirmed) { G.state = G.confirmed; render(G.state); }
}

function commit(state) {
  const prev = G.state;
  G.state = state;
  if (state.winner !== null && G.offer?.k === "draw") G.offer = null;
  closeAsk();
  render(prev);
  broadcast();
}

// ---------- Çizim ----------
function enterGame() {
  show("vGame");
  const daily = G.mode === "daily";
  document.body.dataset.mode = G.mode;
  for (const id of ["btnNew", "btnPass", "btnDraw", "btnShareBoard"]) $(id).hidden = daily;
  $("btnDailyEnd").hidden = !daily;
  $("dailyRule").hidden = !daily;
  $("devPanel").hidden = !DEV;
  $("feed").innerHTML = "";
  buildBoard();
  render(null);
  clearInterval(tickTimer);
  tickTimer = setInterval(tick, 250);
}

function axisLabel(ax, v, long = false) { return long ? E.AXIS[ax.type].long(ds, v) : E.AXIS[ax.type].short(ds, v); }

function buildBoard() {
  const [A, B, C] = G.inst;
  const b = $("board");
  let h = `<div class="corner"><span class="ax a">${typeName(A.type)}</span><span class="ax bc">${typeName(B.type)} · ${typeName(C.type)}</span></div>`;
  // Üst başlık: B değeri iki sütuna yayılır (Gray: 0,0,1,1)
  h += `<div class="hB b0">${chip(B, B.vals[0])}</div>`;
  h += `<div class="hB b1">${chip(B, B.vals[1])}</div>`;
  // Alt başlık: C değeri (Gray: 0,1,1,0)
  for (let c = 0; c < 4; c++) h += `<div class="hC k${c}${c === 0 ? " wrapL" : ""}${c === 3 ? " wrapR" : ""}">${chip(C, C.vals[E.GRAY[c][1]])}</div>`;
  for (let r = 0; r < 2; r++) {
    h += `<div class="hA a${r}">${chip(A, A.vals[r])}</div>`;
    for (let c = 0; c < 4; c++) {
      const i = r * 4 + c;
      h += `<button class="cell r${r} k${c}" id="cell${i}" data-i="${i}" aria-label="Kare ${i + 1}"></button>`;
    }
  }
  h += `<div class="wrapHint" aria-hidden="true">↺ 1. ve 4. sütun komşu</div>`;
  b.innerHTML = h;
  b.onclick = e => { const c = e.target.closest(".cell"); if (c) pickCell(+c.dataset.i); };
}
const TYPE_NAMES = { club: "Kulüp", league: "Lig", nat: "Milliyet", trophy: "Kupa", pos: "Mevki" };
const typeName = t => TYPE_NAMES[t] || t;
function chip(ax, v) {
  return `<span class="chip t-${ax.type}"><i class="ico ico-${ax.type}"></i><span>${esc(axisLabel(ax, v))}</span></span>`;
}

function surname(n) {
  const p = n.split(" ");
  if (p.length <= 1) return n;
  const parts = p.filter(x => !/^(da|de|dos|das|do|van|von|der|den|di|del|la|le|el|al|bin)$/i.test(x));
  const last = parts[parts.length - 1];
  const i = p.indexOf(last);
  // "van Persie", "De Bruyne" gibi önekleri koru
  return i > 0 && /^(van|von|de|di|da|der|den|del|dos|la|le|el)$/i.test(p[i - 1]) ? p.slice(i - 1).join(" ") : last;
}

function jersey(side) {
  side = side === 1 ? 1 : 0;
  return `<svg class="jersey j${side}" viewBox="0 0 40 36" aria-hidden="true"><path d="M13 2 L6 5 L1 13 L7 16 L9 13 L9 34 L31 34 L31 13 L33 16 L39 13 L34 5 L27 2 Q20 8 13 2 Z"/></svg>`;
}

function render(prev) {
  const s = G.state;
  // Kenar kartları
  for (const k of [0, 1]) {
    const el = $("side" + k);
    el.querySelector(".nm").textContent = G.names[k] + (G.me === k ? " (sen)" : "");
    el.querySelector(".sc").textContent = s.score[k];
    el.classList.toggle("on", s.winner === null && s.turn === k);
  }
  const who = s.winner === null ? (G.mode === "local" ? `Sıra: ${G.names[s.turn]}` : (s.turn === G.me ? "Sıra sende" : `Sıra: ${G.names[s.turn]}`)) : (s.winner === "draw" ? "Berabere" : `${G.names[s.winner]} kazandı`);
  $("turnText").textContent = who;
  document.body.dataset.turn = s.turn;
  if (G.mode === "daily") {
    $("side0").querySelector(".nm").textContent = "Dolu kare";
    $("side0").querySelector(".sc").textContent = `${E.dailyFilled(s)}/8`;
    $("side1").querySelector(".nm").textContent = "Kalan tahmin";
    $("side1").querySelector(".sc").textContent = s.left;
    $("turnText").textContent = dayLabel(s.date);
    $("btnDailyEnd").textContent = s.winner === null ? "Bitir" : "Sonucum";
  }

  // Kareler
  const threatsMine = s.winner === null ? E.threats(s, 1 - s.turn) : [];
  for (let i = 0; i < E.CELLS; i++) {
    const el = $("cell" + i), v = s.board[i];
    el.className = `cell r${i >> 2} k${i % 4}` + (v ? " own s" + v.s : "") + (s.group?.includes(i) ? " win" : "") + (sel === i ? " sel" : "") + (threatsMine.includes(i) ? " danger" : "");
    if (v) {
      const p = ds.byId.get(v.p);
      el.innerHTML = `${jersey(v.s)}<span class="pn" title="${esc(p?.n)}">${esc(p ? surname(p.n) : v.p)}</span>${v.st ? '<span class="stl" title="Çalındı">⇄</span>' : ""}${s.used[i].length > 1 ? `<span class="uses" title="Bu karede kullanılan isim sayısı">${s.used[i].length}</span>` : ""}`;
    } else {
      el.innerHTML = `<span class="plus">+</span>`;
    }
    el.disabled = false;
    el.classList.toggle("done", s.winner !== null);
    if (s.group?.includes(i)) el.style.setProperty("--d", (s.group.indexOf(i) * 0.15) + "s"); else el.style.removeProperty("--d");
    const crit = E.describeCell(ds, G.inst, i).join(", ");
    const owner = v ? `${G.names[v.s]}: ${ds.byId.get(v.p)?.n || ""}` : "boş";
    el.setAttribute("aria-label", `${cellName(i)} · ${crit} · ${owner}`);
  }
  if (s.group) markGroup(s.group);

  // Olay akışı
  if (s.last && (!prev || prev.moves !== s.moves)) feed(s.last);
  // Sonuç
  if (s.winner !== null && prev && prev.winner === null) { clearTimeout(resultTimer); resultTimer = setTimeout(() => { if (!G || G.state.winner === null) return; if (G.mode === "daily") showDailyResult(); else showResult(); }, s.winner === "draw" || s.winner === "done" ? 900 : 2600); }
  if (s.winner === null && $("dlgResult").open) $("dlgResult").close();
  $("btnPass").disabled = !myTurn();
  renderOffer();
  tick();
}

function markGroup(g) {
  const isRow = g[0] + 1 === g[1] && g[1] + 1 === g[2];
  const wrap = g.includes(0) && g.includes(3) && !isRow;
  $("board").dataset.win = wrap ? "wrap" : isRow ? "row" : "block";
}

const REASON = { nofit: "şartları sağlamıyor", usedHere: "bu karede zaten kullanıldı", usedGlobal: "bu oyunda zaten kullanıldı" };
function feed(ev) {
  ev = { ...ev, s: ev.s === 1 ? 1 : 0, cell: Number.isInteger(ev.cell) && ev.cell >= 0 && ev.cell < E.CELLS ? ev.cell : null };
  const nm = G.names[ev.s];
  const p = ev.p ? ds.byId.get(ev.p)?.n : "";
  let t = "";
  if (ev.kind === "claim") t = `<b class="c${ev.s}">${esc(nm)}</b> ${cellTag(ev.cell)} karesini <b>${esc(p)}</b> ile aldı.`;
  else if (ev.kind === "steal") t = `<b class="c${ev.s}">${esc(nm)}</b> ${cellTag(ev.cell)} karesini <b>${esc(p)}</b> ile çaldı!`;
  else if (ev.kind === "miss") t = `<b class="c${ev.s}">${esc(nm)}</b>: ${esc(p)} ${REASON[ev.reason] || "geçersiz"}. Sıra geçti.`;
  else if (ev.kind === "pass") t = `<b class="c${ev.s}">${esc(nm)}</b> pas geçti.`;
  else if (ev.kind === "draw") t = `Taraflar beraberlikte anlaştı.`;
  else if (ev.kind === "timeout") t = `<b class="c${ev.s}">${esc(nm)}</b> süresini doldurdu.`;
  if (G.mode === "daily") {
    if (ev.kind === "claim") t = `${cellTag(ev.cell)} <b>${esc(p)}</b> doğru.`;
    else if (ev.kind === "miss") t = `${cellTag(ev.cell)} ${esc(p)} ${REASON[ev.reason] || "geçersiz"}.`;
    else return;
  }
  if (!t) return;
  const li = document.createElement("li");
  li.innerHTML = t;
  li.className = ev.kind;
  $("feed").prepend(li);
  while ($("feed").children.length > 8) $("feed").lastChild.remove();
  if (ev.kind === "miss" && (G.mode === "local" || ev.s === G.me)) toast(`${p}: ${REASON[ev.reason] || "geçersiz"}`, "err");
  if (ev.cell != null) { const c = $("cell" + ev.cell); c?.classList.add(ev.kind === "miss" ? "shake" : "pop"); setTimeout(() => c?.classList.remove("shake", "pop"), 600); }
}
const cellName = i => `${["A", "B", "C", "D"][i % 4]}${Math.floor(i / 4) + 1}`;
const cellTag = i => `<span class="ctag">${["A", "B", "C", "D"][i % 4]}${Math.floor(i / 4) + 1}</span>`;

function showResult() {
  const s = G.state;
  const d = $("dlgResult");
  $("resWait").hidden = true;
  if (s.winner === "draw") {
    $("resBadge").className = "resultBadge draw"; $("resBadge").textContent = "=";
    $("resTitle").textContent = "Berabere";
    $("resSub").textContent = s.drawBy === "agreed" ? "İki taraf beraberlikte anlaştı." : "Kareler doldu ve kullanılabilecek yeni isim kalmadı.";
  } else {
    const g = s.group, isRow = g[0] + 1 === g[1] && g[1] + 1 === g[2];
    $("resBadge").className = "resultBadge w" + s.winner; $("resBadge").textContent = "4";
    const me = G.mode !== "local" && s.winner === G.me;
    $("resTitle").textContent = G.mode === "local" ? `${G.names[s.winner]} kareyi kurdu!` : me ? "Kareyi kurdun, kazandın!" : `${G.names[s.winner]} kazandı`;
    $("resSub").textContent = isRow ? "Tam satır: dört kare yan yana." : (g.includes(0) && g.includes(3) ? "Kenarlardan dolanan 2×2 blok: 1. ve 4. sütun komşudur." : "2×2 blok tamamlandı.");
  }
  $("btnRematch").textContent = G.mode === "local" ? "Rövanş" : "Rövanş teklif et";
  if (!d.open) d.showModal();
}

// ---------- Süre ----------
function tick() {
  if (!G?.state) return;
  const s = G.state, T = s.opts.timer;
  const bar = $("timerBar");
  for (const k of [0, 1]) $("side" + k).querySelector(".tm").textContent = "";
  if (!T || s.winner !== null) { bar.hidden = true; return; }
  const now = G.mode === "guest" ? Date.now() - clockSkew : Date.now();
  const left = Math.max(0, T * 1000 - (now - s.turnAt));
  bar.hidden = false;
  bar.firstElementChild.style.width = (left / (T * 10)) + "%";
  bar.className = "timerBar t" + s.turn + (left < 10000 ? " low" : "");
  $("side" + s.turn).querySelector(".tm").textContent = Math.ceil(left / 1000) + " sn";
  if (left <= 0 && G.mode !== "guest") {
    const r = E.apply(ds, G.inst, G.state, { t: "timeout", s: s.turn }, Date.now());
    if (!r.error) commit(r.state);
  }
}

// ---------- Kare seçimi ve tahmin ----------
function pickCell(i) {
  if (!G) return;
  if (G.state.winner !== null) return reveal(i);
  if (!myTurn()) return toast("Sıra rakibinde.");
  const v = G.state.board[i];
  if (v && G.mode === "daily") return toast("Bu kareyi doldurdun.");
  const side = G.mode === "local" ? G.state.turn : G.me;
  if (v && v.s === side) return toast("Bu kare zaten senin.");
  if (v && !G.state.opts.steal) return toast("Çalma kapalı.");
  sel = i;
  const crit = E.describeCell(ds, G.inst, i);
  $("askCrit").innerHTML = crit.map(c => `<li>${esc(c)}</li>`).join("");
  $("askHint").textContent = v ? `Çalma: bu karede kullanılmış ${G.state.used[i].length} isim dışında biri gerekiyor.` : G.mode === "daily" ? "Listeden seç ya da Enter'a bas. Her tahmin bir hak götürür." : "Listeden seç ya da Enter'a bas. Yanlış cevapta sıra rakibe geçer.";
  $("ask").hidden = false;
  $("ask").classList.toggle("steal", !!v);
  $("guess").value = ""; renderAc("");
  render(G.state);
  setTimeout(() => { $("guess").focus(); $("ask").scrollIntoView({ block: "nearest", behavior: "smooth" }); }, 30);
  if (DEV) devList(i);
}
// Oyun bitince: karenin en bilinen cevaplarını göster (öğrenme için)
function reveal(i) {
  const list = E.cellPlayers(ds, G.inst, i).sort((a, b) => b.s - a.s);
  const used = new Set(G.state.used[i]);
  $("revealTitle").textContent = `${cellName(i)} · ${list.length} doğru cevap`;
  $("revealCrit").innerHTML = E.describeCell(ds, G.inst, i).map(c => `<li>${esc(c)}</li>`).join("");
  $("revealList").innerHTML = list.slice(0, 30).map(p => `<li class="${used.has(p.i) ? "used" : ""}">${esc(p.n)}</li>`).join("") +
    (list.length > 30 ? `<li class="more">+${list.length - 30} daha</li>` : "");
  $("dlgReveal").showModal();
}

function closeAsk() {
  sel = null; $("ask").hidden = true; $("acList").innerHTML = ""; acItems = [];
  if (G?.state) for (const el of document.querySelectorAll(".cell.sel")) el.classList.remove("sel");
}

function renderAc(q) {
  acItems = E.search(ds, q, 8); acIdx = 0; paintAc();
}
function paintAc() {
  const ul = $("acList");
  ul.innerHTML = acItems.map((p, k) => {
    const meta = [p.b, p.nt ? ds.natName(p.nt) : null].filter(Boolean).join(" · ");
    return `<li role="option" data-k="${k}" class="${k === acIdx ? "on" : ""}" aria-selected="${k === acIdx}"><span>${esc(p.n)}</span><small>${esc(meta)}</small></li>`;
  }).join("");
  ul.onmousedown = e => { const li = e.target.closest("li"); if (li) { e.preventDefault(); choose(acItems[+li.dataset.k]); } };
}
function choose(p) {
  if (sel === null || !p) return;
  act({ t: "guess", cell: sel, p: p.i });
}

// ---------- Tepki emojileri (online) ----------
function react(side, e) { toast(`${G.names[side]}: ${e}`); }

// ---------- Geliştirici paneli (?dev) ----------
function devList(i) {
  const list = E.cellPlayers(ds, G.inst, i).sort((a, b) => b.s - a.s);
  $("devTitle").textContent = `Kare ${i + 1}: ${list.length} geçerli cevap`;
  $("devList").innerHTML = list.map(p => `<span class="${G.state.used[i].includes(p.i) ? "used" : ""}"><a href="https://www.wikidata.org/wiki/${p.i}" target="_blank" rel="noopener">${esc(p.n)}</a></span>`).join("");
  $("devPanel").hidden = false;
}

boot();
