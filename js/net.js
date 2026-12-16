// ============================================================
// Kare As: ağ katmanı
// Oyun mantığı bu dosyayı yalnızca şu arayüzle kullanır:
//   const link = await openRoom({ role: "host"|"guest", code })
//   link.send(obj) · link.on("message"|"peer-join"|"peer-left"|"error", fn) · link.close()
// İki uygulama var:
//   peer:     WebRTC (PeerJS) — sunucusuz, hesap gerektirmez
//   firebase: Realtime Database — config.js'te NET.firebase doldurulunca
// ============================================================
import { BRAND, NET } from "./config.js";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // karışan harfler (0/O, 1/I) yok
export function newRoomCode(len = 5) {
  const a = new Uint32Array(len);
  crypto.getRandomValues(a);
  return [...a].map(x => ALPHABET[x % ALPHABET.length]).join("");
}
export const cleanCode = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);

class Emitter {
  constructor() { this.h = {}; }
  on(e, f) { (this.h[e] ||= []).push(f); return this; }
  emit(e, ...a) { for (const f of this.h[e] || []) try { f(...a); } catch (err) { console.error(err); } }
}

// ---------- PeerJS (WebRTC) ----------
function peerLib() {
  const P = globalThis.Peer || globalThis.peerjs?.Peer;
  if (!P) throw new Error("WebRTC kütüphanesi yüklenemedi.");
  return P;
}
const PEER_OPTS = { debug: 0, config: { iceServers: [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:global.stun.twilio.com:3478" },
] } };

class PeerLink extends Emitter {
  constructor(role, code) {
    super(); this.role = role; this.code = code; this.conn = null; this.peer = null;
    this.guestTok = null; this.reconnTimer = null; this.retrying = false;
    // Misafirin oturum jetonu: sayfa yenilense de aynı kalır, ev sahibi "geri dönen misafiri" tanır
    try { this.tok = sessionStorage.getItem("kareas_tok") || crypto.randomUUID(); sessionStorage.setItem("kareas_tok", this.tok); }
    catch { this.tok = String(Math.random()).slice(2); }
  }

  async start() {
    const Peer = peerLib();
    const id = BRAND.peerPrefix + this.code;
    this.peer = this.role === "host" ? new Peer(id, PEER_OPTS) : new Peer(PEER_OPTS);
    try {
      await this.waitOpen(20000);
      if (this.role === "host") this.peer.on("connection", c => this.adopt(c));
      else await this.dial(id);
    } catch (e) { this.close(); throw e; }
    this.peer.on("disconnected", () => {
      if (this.closed || this.peer.destroyed || this.reconnTimer) return;
      this.reconnTimer = setTimeout(() => {
        this.reconnTimer = null;
        if (!this.closed && !this.peer.destroyed && this.peer.disconnected) { try { this.peer.reconnect(); } catch { /* yoksay */ } }
      }, 1500);
    });
    this.peer.on("error", e => { if (!this.closed) this.emit("error", mapErr(e)); });
    return this;
  }

  waitOpen(ms) {
    if (this.peer.open) return Promise.resolve();
    return new Promise((res, rej) => {
      const t = setTimeout(() => { off(); rej(Object.assign(new Error("Bağlantı sunucusuna ulaşılamadı."), { code: "network" })); }, ms);
      const ok = () => { off(); res(); };
      const bad = e => { off(); rej(mapErr(e)); };
      const off = () => { clearTimeout(t); this.peer.off("open", ok); this.peer.off("error", bad); };
      this.peer.on("open", ok); this.peer.on("error", bad);
    });
  }

  dial(id) {
    return new Promise((res, rej) => {
      const c = this.peer.connect(id, { reliable: true, serialization: "json", metadata: { tok: this.tok } });
      if (!c) return rej(new Error("Bağlantı kurulamadı."));
      let settled = false;
      const done = (err) => {
        if (settled) return; settled = true;
        clearTimeout(t); this.peer.off("error", onErr);
        if (err) { try { c.close(); } catch { /* yoksay */ } rej(err); } else { this.adopt(c); res(); }
      };
      const t = setTimeout(() => done(new Error("Odaya bağlanılamadı (zaman aşımı).")), 15000);
      const onErr = e => done(mapErr(e));
      this.peer.on("error", onErr);
      c.on("open", () => done(null));
      c.on("error", e => done(mapErr(e)));
    });
  }

  adopt(c) {
    if (this.role === "host") {
      const tok = c.metadata?.tok || null;
      if (this.conn && this.conn !== c) {
        const same = tok && tok === this.guestTok;
        if (this.conn.open && !same) {
          // Oda dolu: başka birinin bağlantısını nazikçe reddet
          c.on("open", () => { c.send({ k: "full" }); setTimeout(() => c.close(), 300); });
          return;
        }
        // Aynı misafir geri döndü (yenileme/kopma): eski bağlantıyı bırak
        const old = this.conn; this.conn = null;
        try { old.close(); } catch { /* yoksay */ }
      }
      this.guestTok = tok;
    }
    this.conn = c;
    c.on("data", d => { if (this.conn === c) this.emit("message", d); });
    c.on("close", () => {
      if (this.conn !== c || this.closed) return;
      this.conn = null; this.emit("peer-left");
      if (this.role === "guest") this.retry();
    });
    c.on("error", e => { if (this.conn === c && !this.closed) this.emit("error", mapErr(e)); });
    const joined = () => { if (this.conn === c) this.emit("peer-join", this); };
    if (c.open) joined(); else c.on("open", joined);
  }

  async retry() {
    // Misafir koptuysa birkaç kez yeniden bağlanmayı dene
    if (this.retrying) return;
    this.retrying = true;
    try {
      for (let i = 0; i < 6; i++) {
        await new Promise(r => setTimeout(r, 1500 * (i + 1)));
        if (this.closed || this.conn) return;
        try {
          if (this.peer.disconnected) { this.peer.reconnect(); await this.waitOpen(8000); }
          await this.dial(BRAND.peerPrefix + this.code);
          return;
        } catch { /* tekrar dene */ }
      }
      if (!this.closed) this.emit("error", new Error("Bağlantı koptu. Odaya yeniden katılmayı dene."));
    } finally { this.retrying = false; }
  }

  send(obj) { if (this.conn?.open) this.conn.send(obj); }
  close() {
    this.closed = true;
    clearTimeout(this.reconnTimer);
    try { this.peer?.removeAllListeners?.(); this.conn?.close(); this.peer?.destroy(); } catch { /* yoksay */ }
  }
}

function mapErr(e) {
  const t = e?.type;
  if (t === "unavailable-id") return Object.assign(new Error("Bu oda kodu kullanımda."), { code: "taken" });
  if (t === "peer-unavailable") return Object.assign(new Error("Oda bulunamadı. Kodu kontrol et; ev sahibinin sayfası açık olmalı."), { code: "notfound" });
  if (t === "network" || t === "server-error" || t === "socket-error") return Object.assign(new Error("Bağlantı sunucusuna ulaşılamadı."), { code: "network" });
  if (t === "browser-incompatible") return new Error("Tarayıcın WebRTC desteklemiyor.");
  return e instanceof Error ? e : new Error(String(e?.message || e));
}

// ---------- Firebase Realtime Database ----------
// Yapı: rooms/{code}/host (varlık), rooms/{code}/toHost/*, rooms/{code}/toGuest/*
const FB_VER = "10.12.2";
class FirebaseLink extends Emitter {
  constructor(role, code) { super(); this.role = role; this.code = code; this.unsubs = []; }
  async start() {
    const app = await import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-app.js`);
    const db = await import(`https://www.gstatic.com/firebasejs/${FB_VER}/firebase-database.js`);
    this.db = db;
    const fa = app.getApps().length ? app.getApp() : app.initializeApp(NET.firebase);
    const d = db.getDatabase(fa);
    this.root = db.ref(d, `rooms/${this.code}`);
    const hostRef = db.child(this.root, "host");
    if (this.role === "host") {
      const snap = await db.get(hostRef);
      if (snap.exists() && Date.now() - (snap.val().at || 0) < 6 * 36e5) throw Object.assign(new Error("Bu oda kodu kullanımda."), { code: "taken" });
      await db.set(this.root, { host: { at: Date.now() } });
      db.onDisconnect(this.root).remove();
    } else {
      const snap = await db.get(hostRef);
      if (!snap.exists()) throw Object.assign(new Error("Oda bulunamadı."), { code: "notfound" });
      const g = db.child(this.root, "guest");
      const cur = await db.get(g);
      const tok = (() => { try { const t = sessionStorage.getItem("kareas_tok") || crypto.randomUUID(); sessionStorage.setItem("kareas_tok", t); return t; } catch { return "x"; } })();
      if (cur.exists() && cur.val().tok !== tok) throw Object.assign(new Error("Bu oda dolu."), { code: "full" });
      await db.set(g, { at: Date.now(), tok });
      this.guestRef = g;
      db.onDisconnect(g).remove();
    }
    const inbox = db.child(this.root, this.role === "host" ? "toHost" : "toGuest");
    this.out = db.child(this.root, this.role === "host" ? "toGuest" : "toHost");
    this.unsubs.push(db.onChildAdded(inbox, s => { this.emit("message", s.val()); db.remove(s.ref); }));
    if (this.role === "host") {
      let had = false;
      this.unsubs.push(db.onValue(db.child(this.root, "guest"), s => {
        if (s.exists()) { had = true; this.emit("peer-join", this); } else if (had) this.emit("peer-left");
      }));
    } else {
      this.unsubs.push(db.onValue(hostRef, s => { if (!s.exists()) this.emit("peer-left"); }));
      setTimeout(() => this.emit("peer-join", this), 0);
    }
    return this;
  }
  send(obj) { this.db.push(this.out, JSON.parse(JSON.stringify(obj))); }
  close() {
    this.unsubs.forEach(u => u());
    if (!this.db) return;
    if (this.role === "host") this.db.remove(this.root);
    else if (this.guestRef) this.db.remove(this.guestRef);
  }
}

// on: { message, "peer-join", "peer-left", error } — bağlantı kurulmadan ÖNCE bağlanır,
// böylece el sıkışma sırasında gelen hiçbir olay kaçmaz.
export async function openRoom({ role, code, on = {} }) {
  const useFb = NET.provider === "firebase" && NET.firebase;
  const L = useFb ? new FirebaseLink(role, code) : new PeerLink(role, code);
  for (const [ev, fn] of Object.entries(on)) L.on(ev, fn);
  return L.start();
}
