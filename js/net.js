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
  constructor(role, code) { super(); this.role = role; this.code = code; this.conn = null; this.peer = null; }

  async start() {
    const Peer = peerLib();
    const id = BRAND.peerPrefix + this.code;
    if (this.role === "host") {
      this.peer = new Peer(id, PEER_OPTS);
      await new Promise((res, rej) => {
        this.peer.on("open", res);
        this.peer.on("error", e => rej(mapErr(e)));
      });
      this.peer.on("connection", c => this.adopt(c));
    } else {
      this.peer = new Peer(PEER_OPTS);
      await new Promise((res, rej) => { this.peer.on("open", res); this.peer.on("error", e => rej(mapErr(e))); });
      await this.dial(id);
    }
    this.peer.on("disconnected", () => { try { this.peer.reconnect(); } catch { /* yoksay */ } });
    this.peer.on("error", e => this.emit("error", mapErr(e)));
    return this;
  }

  dial(id) {
    return new Promise((res, rej) => {
      const c = this.peer.connect(id, { reliable: true, serialization: "json" });
      const t = setTimeout(() => rej(new Error("Odaya bağlanılamadı (zaman aşımı).")), 15000);
      const onErr = e => { clearTimeout(t); rej(mapErr(e)); };
      this.peer.once?.("error", onErr);
      c.on("open", () => { clearTimeout(t); this.peer.off?.("error", onErr); this.adopt(c); res(); });
    });
  }

  adopt(c) {
    if (this.role === "host" && this.conn && this.conn.open && this.conn !== c) {
      // Oda dolu: ikinci misafiri nazikçe reddet
      c.on("open", () => { c.send({ k: "full" }); setTimeout(() => c.close(), 300); });
      return;
    }
    this.conn = c;
    c.on("data", d => this.emit("message", d));
    c.on("close", () => { if (this.conn === c) { this.conn = null; this.emit("peer-left"); if (this.role === "guest") this.retry(); } });
    c.on("error", e => this.emit("error", mapErr(e)));
    if (c.open) this.emit("peer-join"); else c.on("open", () => this.emit("peer-join"));
  }

  async retry() {
    // Misafir koptuysa birkaç kez yeniden bağlanmayı dene
    for (let i = 0; i < 6 && !this.closed; i++) {
      await new Promise(r => setTimeout(r, 1500 * (i + 1)));
      try { if (this.peer.disconnected) this.peer.reconnect(); await this.dial(BRAND.peerPrefix + this.code); return; } catch { /* tekrar */ }
    }
    this.emit("error", new Error("Bağlantı koptu."));
  }

  send(obj) { if (this.conn?.open) this.conn.send(obj); }
  close() { this.closed = true; try { this.conn?.close(); this.peer?.destroy(); } catch { /* yoksay */ } }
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
      await db.set(g, { at: Date.now() });
      db.onDisconnect(g).remove();
    }
    const inbox = db.child(this.root, this.role === "host" ? "toHost" : "toGuest");
    this.out = db.child(this.root, this.role === "host" ? "toGuest" : "toHost");
    this.unsubs.push(db.onChildAdded(inbox, s => { this.emit("message", s.val()); db.remove(s.ref); }));
    if (this.role === "host") {
      this.unsubs.push(db.onValue(db.child(this.root, "guest"), s => this.emit(s.exists() ? "peer-join" : "peer-left")));
    } else {
      this.unsubs.push(db.onValue(hostRef, s => { if (!s.exists()) this.emit("peer-left"); }));
      setTimeout(() => this.emit("peer-join"), 0);
    }
    return this;
  }
  send(obj) { this.db.push(this.out, JSON.parse(JSON.stringify(obj))); }
  close() { this.unsubs.forEach(u => u()); if (this.role === "host") this.db.remove(this.root); }
}

export async function openRoom({ role, code }) {
  const useFb = NET.provider === "firebase" && NET.firebase;
  const L = useFb ? new FirebaseLink(role, code) : new PeerLink(role, code);
  return L.start();
}
