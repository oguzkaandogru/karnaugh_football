# Online Oyun Altyapısı

Kare As, statik bir sitede sunucu kodu çalıştırmadan iki oyuncuyu eşleştirmek için `js/net.js` içinde soyutlanmış iki farklı ağ sağlayıcısını destekler:

1. **`peer` (varsayılan):** PeerJS üzerinden tarayıcıdan tarayıcıya doğrudan **WebRTC** veri kanalı. Hesap veya kurulum gerektirmez.
2. **`firebase` (isteğe bağlı):** **Firebase Realtime Database** üzerinden mesaj kuyruğu. Güvenlik duvarı / NAT engellerine takılmaz ve üretim ortamı için daha kararlıdır.

Oyun motoru ve arayüz (`js/app.js`), hangi sağlayıcının seçildiğini bilmez; yalnızca `openRoom({ role: "host" | "guest", code })` arayüzünü (`send`, `on`, `close`) kullanır.

---

## Online Oyun Nasıl Çalışır?

### Oda Kodları ve Davet Bağlantısı

- Ev sahibi (**Online oda kur**) yeni bir oda açtığında, birbiriyle karışabilen `0/O` ve `1/I` karakterlerinin çıkarıldığı 32 karakterlik alfabeden (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`) kriptografik rastgele **5 karakterli** bir davet kodu üretilir (`newRoomCode`).
- Misafir ana ekrandan kodu yazarak ya da `?oda=KOD` davet bağlantısını açarak odaya katılır.

### Ev Sahibi Yetkili (Host-Authoritative) Model

Online oyunda oyun kuralları (`js/engine.js` içindeki `apply` reducer'ı) **yalnızca ev sahibinin tarayıcısında** çalışır:

1. **El sıkışma (`hello`):** Misafir bağlandığında protokol sürümünü (`PROTO = 3`), takma adını ve yerel veritabanının üretim tarihini (`ds.built`) gönderir. Protokol uyuşmuyorsa ev sahibi `{ k: "bye" }` ile bağlantıyı kapatır; veri tarihleri farklıysa uyarı gösterir.
2. **Eylem gönderimi (`act`):** Misafir bir kareye tahmin yaptığında veya pas geçtiğinde durumu kendi tarafında değiştirmez; yalnızca `{ k: "act", a: { t: "guess" | "pass", ... } }` mesajını ev sahibine iletir.
3. **Doğrulama ve yayın (`state`):** Ev sahibi eylemi `E.apply` ile doğrular, yeni durumu hesaplar ve `{ k: "state", state, names, offer, now }` paketiyle misafire yayınlar. Geçersiz bir hamle gelirse `{ k: "err", msg }` döner.
4. **Saat senkronizasyonu:** Süreli oyunlarda misafir, ev sahibinin gönderdiği `now` damgasıyla kendi saati arasındaki farkı (`clockSkew`) hesaplayarak geri sayım çubuğunu doğru çizer; süre aşımı (`timeout`) kararını yine yalnızca ev sahibi verir.
5. **Takma ad:** Oda kurarken ve odaya katılırken (davet linkiyle gelince de) bir takma ad penceresi açılır. Ad en çok 16 karakterdir; boşluklar sadeleşir, kontrol karakterleri atılır.
6. **Teklifler (yeni tahta, rövanş, beraberlik):** Hiçbir taraf tek başına yeni tahta açamaz ya da oyunu bitiremez. Teklif eden `{ k: "offer", o: "new" | "draw" }` gönderir (ev sahibi kendi teklifini doğrudan kaydeder). Ev sahibi bekleyen teklifi `offer: { k, s, id }` olarak durumla birlikte yayınlar; karşı taraf `{ k: "answer", id, yes }` ile yanıtlar, teklif eden `{ k: "withdraw", id }` ile geri alabilir. Kabul edilen `new`, oyun sürüyorsa yeni tahtaya, bittiyse rövanşa geçer; kabul edilen `draw`, `E.agreeDraw` ile oyunu berabere bitirir (`drawBy: "agreed"`, skor değişmez). Teklif penceresi Esc veya dışına tıklamayla kapanırsa ret sayılır. Reddedilen bir teklif 10 saniye tekrarlanamaz; reddedilen taraf `{ k: "declined", o }` bildirimi alır.
7. **Oda kapasitesi:** PeerJS modunda dolu bir odaya üçüncü bir bağlantı gelirse ev sahibi `{ k: "full" }` yanıtı dönüp bağlantıyı kapatır.

---

## Varsayılan Sağlayıcı: PeerJS (WebRTC) ve Sınırlamaları

`js/config.js` içinde `NET.provider = "peer"` seçiliyken:

- Ev sahibi, PeerJS genel sinyal sunucusuna `BRAND.peerPrefix + code` (varsayılan `kareas-v2-KOD`) kimliğiyle kaydolur.
- Sinyal sunucusu yalnızca ilk el sıkışmayı (SDP/ICE adaylarını) aracılar; ardından Google (`stun:stun.l.google.com:19302`) ve Twilio (`stun:global.stun.twilio.com:3478`) STUN sunucuları yardımıyla iki tarayıcı arasında doğrudan WebRTC veri kanalı açılır.

### PeerJS Sınırlamaları

- **SLA (hizmet seviyesi garantisi) yoktur:** PeerJS'in ücretsiz genel sinyal sunucusu (`0.peerjs.com`) topluluk tarafından sağlanan bir hizmettir. Yoğun saatlerde gecikebilir veya geçici kesintiler yaşanabilir.
- **TURN aktarıcı sunucusu yoktur (Simetrik NAT / Güvenlik Duvarı):** Yalnızca STUN kullanıldığı için kurumsal ağlar, üniversite/yurt ağları veya katı mobil CGNAT arkasındaki iki oyuncu doğrudan UDP bağlantısı kuramayabilir (15 saniye sonunda bağlantı zaman aşımına uğrar).
- **Ev sahibi sekmesine bağımlılık:** Oyun durumu ev sahibinin tarayıcı belleğinde tutulduğundan ev sahibi sekmeyi kapatırsa oda sona erer. Mobil tarayıcılarda ekran kilitlendiğinde WebRTC bağlantısı askıya alınabilir (misafir tarafı kopma durumunda artan aralıklarla 6 kez yeniden bağlanmayı dener).

---

## Firebase Realtime Database Kurulumu (Adım Adım)

NAT ve genel sinyal sunucusu kısıtlamalarını ortadan kaldırmak için Firebase Realtime Database kullanabilirsiniz. `FirebaseLink` etkinleştirildiğinde Firebase JS SDK (`10.12.2`) yalnızca online oda açılırken `gstatic.com` CDN'inden dinamik olarak yüklenir.

`js/net.js` veritabanında yalnızca şu geçici yapıyı kullanır:

- `rooms/{code}/host`: `{ at: <zaman_damgası> }` — ev sahibi varlık kaydı (`onDisconnect` ile ev sahibi ayrıldığında tüm `rooms/{code}` düğümü otomatik silinir; olası kalıntılar için 6 saatten eski odaların üzerine yazılabilir).
- `rooms/{code}/guest`: `{ at: <zaman_damgası> }` — misafir varlık kaydı (`onDisconnect` ile misafir ayrıldığında silinir).
- `rooms/{code}/toHost/{msgId}`: misafirden ev sahibine giden mesaj kuyruğu (ev sahibi okuduğu anda siler).
- `rooms/{code}/toGuest/{msgId}`: ev sahibinden misafire giden mesaj kuyruğu (misafir okuduğu anda siler).

### 1. Firebase Projesi ve Web Uygulaması Oluşturun

1. [Firebase Console](https://console.firebase.google.com/) adresine gidin ve **Create a project** (Proje oluştur) düğmesine tıklayın (Google Analytics zorunlu değildir, kapatabilirsiniz).
2. Proje ana sayfasında **Web (`</>`)** simgesine tıklayarak yeni bir Web uygulaması kaydedin (Firebase Hosting açmanıza gerek yoktur).
3. Ekranda gösterilen `firebaseConfig` nesnesindeki değerleri (`apiKey`, `authDomain`, `projectId`, `appId`) not edin.

### 2. Realtime Database Oluşturun ve Bölge Seçin

1. Sol menüden **Build → Realtime Database → Create Database** adımlarını izleyin.
2. **Veritabanı konumu (Location):** Oyuncu kitlenize en yakın bölgeyi seçin. Türkiye ve Avrupa için **`europe-west1` (Belgium)** en düşük gecikmeyi sağlar.
3. Güvenlik kuralları başlangıç adımında **Start in locked mode** seçip oluşturmayı tamamlayın. Veritabanı ekranının üst kısmındaki `https://...-default-rtdb....firebasedatabase.app` biçimindeki **`databaseURL`** adresini kopyalayın.

### 3. Güvenlik Kurallarını (Security Rules) Yapılandırın

Realtime Database ekranında **Rules** sekmesine geçin ve aşağıdaki JSON kurallarını yapıştırıp **Publish** düğmesine basın.

Bu kurallar:
- Kök dizinin ve `/rooms` listesinin okunmasını kapatır (aktif oda kodları dışarıdan listelenemez).
- Okuma ve yazmayı yalnızca geçerli oda kodu biçimindeki (`4–8` karakter büyük harf/rakam) `rooms/$code` altına kısıtlar.
- Tanımsız alanları (`$other`) reddeder ve her mesaj alanına tip ile boyut sınırları uygular.

```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "rooms": {
      "$code": {
        ".read": "$code.matches(/^[A-Z0-9]{4,8}$/)",
        ".write": "$code.matches(/^[A-Z0-9]{4,8}$/)",
        ".validate": "newData.hasChild('host')",
        "host": {
          ".validate": "newData.hasChildren(['at']) && newData.child('at').isNumber()",
          "at": { ".validate": "newData.isNumber()" },
          "$other": { ".validate": false }
        },
        "guest": {
          ".validate": "newData.hasChildren(['at']) && newData.child('at').isNumber()",
          "at": { ".validate": "newData.isNumber()" },
          "tok": { ".validate": "newData.isString() && newData.val().length <= 64" },
          "$other": { ".validate": false }
        },
        "toHost": {
          "$msg": {
            ".validate": "newData.hasChild('k') && newData.child('k').isString() && newData.child('k').val().matches(/^(hello|act|rematch|emo)$/)",
            "k": { ".validate": "newData.isString() && newData.val().length <= 16" },
            "proto": { ".validate": "newData.isNumber()" },
            "name": { ".validate": "newData.isString() && newData.val().length <= 32" },
            "data": { ".validate": "newData.isString() && newData.val().length <= 40" },
            "e": { ".validate": "newData.isString() && newData.val().length <= 16" },
            "a": {
              ".validate": "newData.hasChild('t') && newData.child('t').isString()",
              "t": { ".validate": "newData.isString() && newData.val().length <= 16" },
              "s": { ".validate": "newData.isNumber()" },
              "cell": { ".validate": "newData.isNumber() && newData.val() >= 0 && newData.val() < 8" },
              "p": { ".validate": "newData.isString() && newData.val().length <= 16" },
              "$other": { ".validate": false }
            },
            "$other": { ".validate": false }
          }
        },
        "toGuest": {
          "$msg": {
            ".validate": "newData.hasChild('k') && newData.child('k').isString() && newData.child('k').val().matches(/^(state|err|bye|emo|full)$/)",
            "k": { ".validate": "newData.isString() && newData.val().length <= 16" },
            "msg": { ".validate": "newData.isString() && newData.val().length <= 200" },
            "why": { ".validate": "newData.isString() && newData.val().length <= 200" },
            "e": { ".validate": "newData.isString() && newData.val().length <= 16" },
            "now": { ".validate": "newData.isNumber()" },
            "names": {
              "$i": { ".validate": "newData.isString() && newData.val().length <= 32" }
            },
            "state": {
              ".validate": "newData.hasChildren(['code', 'turn', 'moves'])",
              "code": { ".validate": "newData.isString() && newData.val().length <= 160" },
              "turn": { ".validate": "newData.isNumber()" },
              "moves": { ".validate": "newData.isNumber()" },
              "turnAt": { ".validate": "newData.isNumber()" },
              "winner": { ".validate": "newData.isNumber() || (newData.isString() && newData.val() === 'draw')" },
              "opts": {
                "steal": { ".validate": "newData.isBoolean()" },
                "unique": { ".validate": "newData.isBoolean()" },
                "timer": { ".validate": "newData.isNumber()" },
                "$other": { ".validate": false }
              },
              "board": {
                "$cell": {
                  "s": { ".validate": "newData.isNumber()" },
                  "p": { ".validate": "newData.isString() && newData.val().length <= 16" },
                  "st": { ".validate": "newData.isBoolean()" },
                  "$other": { ".validate": false }
                }
              },
              "used": {
                "$cell": {
                  "$idx": { ".validate": "newData.isString() && newData.val().length <= 16" }
                }
              },
              "global": {
                "$idx": { ".validate": "newData.isString() && newData.val().length <= 16" }
              },
              "last": {
                "kind": { ".validate": "newData.isString() && newData.val().length <= 16" },
                "s": { ".validate": "newData.isNumber()" },
                "cell": { ".validate": "newData.isNumber()" },
                "p": { ".validate": "newData.isString() && newData.val().length <= 16" },
                "reason": { ".validate": "newData.isString() && newData.val().length <= 24" },
                "$other": { ".validate": false }
              },
              "group": {
                "$idx": { ".validate": "newData.isNumber()" }
              },
              "score": {
                "$idx": { ".validate": "newData.isNumber()" }
              },
              "$other": { ".validate": false }
            },
            "$other": { ".validate": false }
          }
        },
        "$other": { ".validate": false }
      }
    }
  }
}
```

### 4. `js/config.js` Dosyasını Güncelleyin

`js/config.js` içindeki `NET` nesnesine yapılandırmanızı yapıştırın ve `provider` değerini `"firebase"` yapın:

```js
export const NET = {
  provider: "firebase",
  firebase: {
    apiKey: "AIzaSy...",
    authDomain: "proje-adiniz.firebaseapp.com",
    databaseURL: "https://proje-adiniz-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "proje-adiniz",
    appId: "1:1234567890:web:abcdef123456",
  },
};
```

> **Not:** Firebase Web yapılandırmasındaki `apiKey` gizli bir sunucu anahtarı değil, projeyi tanımlayan istemci bilgisidir; statik kodda yer alması normaldir. Veri güvenliğini yukarıdaki Realtime Database kuralları sağlar.

---

## Maliyet ve Kota Notları

Firebase'in ücretsiz **Spark** planı kredi kartı gerektirmez ve **ticari kullanıma izin verir**. Realtime Database için Spark planı limitleri:

| Kaynak | Ücretsiz (Spark) Limiti | Kare As'taki Karşılığı |
| --- | --- | --- |
| Eşzamanlı bağlantı | **100 bağlantı** | Yaklaşık **50 eşzamanlı online oda** (her oyuncu 1 bağlantı açar) |
| Depolama alanı | **1 GB** | Mesajlar okunduğu an, odalar ise kapandığı an silindiğinden kalıcı kullanım **~0 KB** düzeyindedir |
| Aylık indirme | **10 GB / ay** | Bir hamle paketi ~1–2 KB olduğundan ayda yüz binlerce hamleye yeterlidir |

Eşzamanlı oyuncu sayınız 100 bağlantıyı aşarsa Firebase projesini kullandıkça öde (**Blaze**) planına yükseltebilirsiniz (Blaze planında her veritabanı örneği 200.000 eşzamanlı bağlantıya kadar ölçeklenir).

---

## Alternatif: Kendi PeerJS Sinyal Sunucunuzu Barındırma

Firebase kullanmadan WebRTC P2P mimarisinde kalmak, ancak genel `0.peerjs.com` sunucusuna bağımlı olmamak isterseniz açık kaynaklı [`peerjs-server`](https://github.com/peers/peerjs-server) paketini kendi sunucunuzda çalıştırabilirsiniz:

1. **Sunucuyu başlatın** (Node.js veya Docker ile):

   ```bash
   npx peer --port 9000 --path /kareas
   # veya Docker ile:
   docker run -d --name peerjs -p 9000:9000 peerjs/peerjs-server --port 9000 --path /kareas
   ```

2. **HTTPS / WSS ters vekil (Reverse Proxy) ekleyin:** GitHub Pages `https://` üzerinden yayın yaptığı için tarayıcılar şifresiz `ws://` bağlantılarını engeller. Nginx veya Caddy ile alan adınıza (ör. `peer.ornek.com`) TLS sertifikası tanımlayıp `9000` portuna yönlendirin.

3. **`js/net.js` içindeki `PEER_OPTS` sabitini güncelleyin:**

   ```js
   const PEER_OPTS = {
     host: "peer.ornek.com",
     port: 443,
     path: "/kareas",
     secure: true,
     debug: 0,
     config: {
       iceServers: [
         { urls: "stun:stun.l.google.com:19302" },
         { urls: "stun:global.stun.twilio.com:3478" },
         // İsteğe bağlı: simetrik NAT engellerini de aşmak için kendi TURN (ör. coturn) sunucunuzu ekleyebilirsiniz
       ],
     },
   };
   ```
