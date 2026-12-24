# Karnaugh Football

**Karnaugh Football**, Karnaugh haritası düzeninde 2×4'lük bir tahtada oynanan iki kişilik futbol bilgi oyunudur. Tamamen statik bir web uygulamasıdır; derleme (build) adımı veya uygulama sunucusu olmadan doğrudan GitHub Pages üzerinde çalışır. Oyun adı ve sloganı `js/config.js` içindeki `BRAND` nesnesinden özelleştirilebilir.

## Nasıl Oynanır?

- **Tahta düzeni (2×4 Karnaugh haritası):** Tahta 2 satır ve 4 sütundan (8 kare) oluşur. Sütunlar **Gray kodu** sırasındadır (`00`, `01`, `11`, `10`); yani komşu iki sütun yalnızca tek bir kriterde farklılaşır.
- **Üç kriterin kesişimi:** Her kare; satır kriteri (**A**) ile sütunun üst (**B**) ve alt (**C**) kriterlerinin kesişimidir. Sırası gelen oyuncu bir kare seçer ve üç şartı birden sağlayan bir futbolcu yazar. Doğruysa kareyi alır; yanlışsa, pas geçerse veya süresi dolarsa sıra rakibe geçer.
- **Kazanma (6 grup):** Klasik üçlü sıra yerine dört kareden oluşan bir K-Map grubu kuran kazanır: **tam bir satır (1×4)** ya da **2×2 blok**. Tahtanın sol ve sağ kenarları birbirine bağlıdır (**1. ve 4. sütun komşudur**), dolayısıyla kenarlardan dolanan 2×2 blok da kazandırır. Çapraz dörtlüler sayılmaz.
- **Kare çalma:** Varsayılan olarak açıktır. Rakibin karesi, aynı üç şartı sağlayan ve **o karede daha önce kullanılmamış** farklı bir futbolcu adıyla çalınabilir.
- **Her isim bir kez:** İsteğe bağlı kural; açıldığında bir futbolcu tüm tahta boyunca yalnızca bir kez kullanılabilir.
- **Hamle süresi:** Sınırsız, 30, 45 (varsayılan), 60 veya 90 saniye olarak seçilebilir.
- **Beraberlik:** Tüm kareler dolduğunda (çalma kapalıysa veya hiçbir karede kullanılabilecek yeni geçerli bir isim kalmadığında) oyun berabere biter.

## Özellikler

- **4 eksen türü:**
  - **Kulüp (`club`):** `js/config.js` → `FEATURED_CLUBS` listesindeki 74 tanınmış kulüp (Türkçe kısa adlarıyla).
  - **Lig (`league`):** Premier League, La Liga, Serie A, Bundesliga, Ligue 1, Süper Lig.
  - **Milliyet (`nat`):** Veri setinde yeterli oyuncu sayısına sahip milli takımlar/ülkeler.
  - **Kupa (`trophy`):** Şampiyonlar Ligi, UEFA Kupası / Avrupa Ligi, Konferans Ligi, Dünya Kupası, EURO, Copa América, Afrika Uluslar Kupası ve 6 ligin şampiyonlukları.
  - Mevki (`pos`) ekseni tahta üretiminden kaldırıldı (mevki verisi tartışmaya açık ve gerçek bir bilgi ölçmüyor); eski tahta kodları açılabilsin diye tanımı `js/engine.js` içinde duruyor.
- **Çözülebilirlik garantisi:** Üretilen her tahtada 8 karenin tamamında en az 3 geçerli cevap (`SETTINGS.minAnswersPerCell`) bulunduğu doğrulanır; mantıksal çakışmalar (ör. kulüp ile kendi liginin aynı oyunda çıkması) engellenir.
- **Zorluk:** Kolay / Normal / Zor. Seviye iki şeyi belirler: hangi kriterlerin çıkabileceği (`LEVEL_POOLS`, `js/config.js`) ve her karede en az kaç doğru cevap olacağı (`DIFFICULTY`, `js/engine.js`).
  - **Kolay:** yalnızca 21 büyük kulüp (Real Madrid, Barcelona, Man Utd, Bayern, Juventus, Galatasaray…), büyük kupalar (Şampiyonlar Ligi, Dünya Kupası, EURO, büyük lig şampiyonlukları…) ve futbolun 13 büyük ülkesi. Her karede en az 12 cevap, bunların en az 6’sı çok bilinen oyuncu (Wikipedia’da 30+ dilde sayfası olan).
  - **Normal:** 74 öne çıkan kulüp, Konferans Ligi dışındaki kupalar, en kalabalık 40 ülke. Her karede en az 8 cevap, en az 4’ü bilinen oyuncu (20+ dil).
  - **Zor:** 1993’ten beri en az 12 üst lig sezonu olan 129 kulüp, tüm kupalar ve ülkeler. Her karede en az 5 cevap.
  - Tahta üretimi önce bir şablon seçip onunla yüzlerce değer dener; böylece eşik yükselse de kulüplü tahtalar kaybolmaz.
- **Günün tahtası (tek kişilik):** Herkese aynı tahta (İstanbul saatine göre). Takvim `data/daily.json` içinde; `node scripts/build-daily.mjs <başlangıç> <gün>` eksik günleri ekler, takvim bitince tahta tarihten üretilir. Kesişim limiti: bir kare en çok bir kulüp ister; her karede en az 7 cevap, en az 5'i çok bilinen oyuncu. 8 kare 12 tahminde (`DAILY_GUESSES`) doldurulur, her futbolcu bir kez kullanılır, günde bir kez oynanır. İlerleme ve seri tarayıcıda (`localStorage`) saklanır; sonuç isim vermeden paylaşılır. Doğrudan link: `?gunluk`. Bir günü elle değiştirmek için `data/daily.json` içindeki kodu değiştirin.
- **Oyun sonu:** Bir kareye dokununca o karenin en bilinen doğru cevapları listelenir.
- **Yerel ve online oyun:** Aynı ekranda iki kişi veya 5 karakterli davet kodu / `?oda=KOD` bağlantısıyla uzaktan oynanabilir. Online oyunda takma ad seçilir; yeni tahta, rövanş ve beraberlik iki tarafın onayıyla olur (Firebase Realtime Database üzerinden, her ağda; isteğe bağlı WebRTC/PeerJS — ayrıntılar için [docs/ONLINE.md](docs/ONLINE.md)).
- **Tahta paylaşımı:** `?g=KOD` parametresiyle aynı kriter seti paylaşılabilir veya ana ekrandan açılabilir (kod biçimi: `tip:d1+d2.tip:d1+d2.tip:d1+d2`, ör. `club:Q8682+Q7156.trophy:ucl+wc.nat:Q142+Q155`).
- **İpucu vermeyen arama:** Otomatik tamamlama yalnızca doğru cevaplarda değil tüm oyuncu veritabanında arama yapar, Türkçe ve aksanlı karakterleri sadeleştirir ve popülerliğe göre sıralar.
- **Statik çevrimdışı veri:** 1992–93 sezonundan günümüze veriler çevrimdışı üretilip `data/players.json` dosyasına yazılır; ziyaretçi tarayıcısı Wikidata'ya istek atmaz (ayrıntılar için [docs/DATA.md](docs/DATA.md)).
- **Geliştirici paneli:** URL'ye `?dev` eklendiğinde seçili karenin tüm geçerli cevaplarını ve Wikidata bağlantılarını listeler.

## Proje Yapısı

| Yol | Açıklama |
| --- | --- |
| `index.html` | Tek sayfalık uygulama iskeleti, lobi, oyun ekranı ve diyaloglar |
| `manifest.webmanifest` | PWA web uygulaması bildirimi |
| `css/style.css` | Taktik tahtası teması, Karnaugh ızgarası ve mobil uyumlu stiller |
| `assets/` | Uygulama ikonu, forma ve eksen SVG ikonları (arma/logo içermez) |
| `js/config.js` | Marka (`BRAND`), ağ sağlayıcısı (`NET`), oyun eşikleri (`SETTINGS`) ve etiketler |
| `js/engine.js` | Saf oyun mantığı: K-Map geometrisi, tahta üretimi, arama ve durum reducer'ı |
| `js/app.js` | DOM arayüzü, zamanlayıcı, URL parametreleri (`?oda=`, `?g=`, `?dev`) ve oyun akışı |
| `js/net.js` | Online oda katmanı (`PeerJS` WebRTC ve `Firebase` Realtime Database istemcileri) |
| `js/vendor/peerjs.min.js` | Tarayıcı için paketlenmiş PeerJS kütüphanesi |
| `data/players.json` | Çevrimdışı üretilmiş statik oyuncu, kulüp ve milliyet veritabanı |
| `scripts/build-data.mjs` | Wikidata ve Wikipedia'dan `data/players.json` ve `data/report.json` üreten betik |
| `scripts/reference.mjs` | Ligler, 1992–93'ten bugüne şampiyonlar, Avrupa finalleri ve milli turnuva referansları |
| `scripts/check-data.mjs` | Üretilen verinin şema, kapsam ve bilinen gerçekler kalite kapısı |
| `scripts/test.mjs` | Bağımlılıksız oyun motoru ve veri doğrulama testleri |
| `scripts/lib/net.mjs` | SPARQL ve MediaWiki API istemcisi, disk önbelleği (`scripts/.cache/`) ve yeniden deneme |
| `.github/workflows/ci.yml` | Her push ve PR'da motor testlerini ve veri kontrolünü çalıştıran iş akışı |
| `.github/workflows/data.yml` | Her pazartesi veriyi güncelleyip değişiklik varsa PR açan iş akışı |
| `docs/ONLINE.md` | Online mimari, PeerJS sınırları, Firebase ve özel PeerJS sunucusu kurulumu |
| `docs/DATA.md` | Veri üretim hattı, `players.json` şeması, sınırlamalar ve yeni eksen ekleme rehberi |

## Yerelde Çalıştırma

Uygulama ES modülleri (`<script type="module">`) ve `fetch("data/players.json")` kullandığından `index.html` dosyasını `file://` protokolüyle doğrudan çift tıklayarak açmak tarayıcı CORS kısıtlamasına takılır. Proje kök dizininde basit bir yerel HTTP sunucusu başlatın:

```bash
npx serve .
# veya Python ile:
py -m http.server 8000
```

Ardından tarayıcıda ilgili adresi (ör. `http://localhost:3000` veya `http://localhost:8000`) açın. Depoda henüz `data/players.json` yoksa önce aşağıdaki veri üretim komutunu çalıştırın.

## Veri Üretimi ve Testler

Betikler harici npm paketi gerektirmez; **Node.js 22+** yeterlidir:

```bash
# Wikidata + Wikipedia'dan data/players.json ve data/report.json üretir
node scripts/build-data.mjs

# Disk önbelleğini (scripts/.cache/) yok sayarak sıfırdan üretir
KAREAS_CACHE_TTL_H=0 node scripts/build-data.mjs

# Veri bütünlüğünü ve bilinen futbol gerçeklerini doğrular
node scripts/check-data.mjs

# Oyun motoru birim testlerini (ve varsa gerçek veri testlerini) çalıştırır
node scripts/test.mjs
```

`.github/workflows/data.yml` iş akışı her pazartesi `04:00 UTC`'de (veya *Actions* sekmesinden elle tetiklendiğinde) veriyi yeniden üretir, kalite kontrolünden ve testlerden geçirir ve fark oluşmuşsa otomatik bir Pull Request açar.

## Yayınlama (GitHub Pages ve Özel Alan Adı)

### GitHub Pages

1. Depoda güncel `data/players.json` dosyasının bulunduğundan emin olun (yerelde üretip commit'leyebilir veya GitHub'da **Actions → Haftalık veri güncellemesi → Run workflow** ile oluşturulan PR'ı birleştirebilirsiniz).
2. GitHub deponuzda **Settings → Pages** menüsüne gidin.
3. **Build and deployment → Source** altında **Deploy from a branch** seçin; dal olarak `main` ve klasör olarak `/ (root)` ayarlayıp **Save** düğmesine basın.

### Özel Alan Adı (Custom Domain)

1. Depo kök dizinine alan adınızı tek satır olarak içeren `CNAME` adlı bir dosya ekleyin (ör. `kareas.ornek.com` veya `ornek.com`).
2. Alan adı sağlayıcınızın DNS yönetim panelinde kayıtları tanımlayın:
   - **Alt alan adı (`www` veya `oyun.ornek.com`) için:** `<kullanici-adiniz>.github.io` hedefine yönlenen bir `CNAME` kaydı ekleyin.
   - **Kök alan adı (`ornek.com`) için:** GitHub Pages IPv4 adreslerine dört adet `A` kaydı (`185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`) ve isteğe bağlı olarak IPv6 için dört adet `AAAA` kaydı (`2606:50c0:8000::153`, `2606:50c0:8001::153`, `2606:50c0:8002::153`, `2606:50c0:8003::153`) tanımlayın.
3. **Settings → Pages → Custom domain** alanına alan adınızı kaydedin. DNS doğrulaması tamamlandıktan sonra **Enforce HTTPS** kutusunu işaretleyin.

## Lisans ve Atıf Notları

- **Veri kaynakları:** Oyuncu, kulüp ve sezon verileri [Wikidata](https://www.wikidata.org/) (**CC0 1.0** kamu malı) ile İngilizce [Wikipedia](https://en.wikipedia.org/) sezon ve turnuva kadro sayfalarından (**CC BY-SA 4.0** — atıf ve aynı lisansla paylaşım koşuluyla) derlenmiştir.
- **Markalar ve görseller:** Oyunda geçen kulüp, lig ve turnuva adları ilgili hak sahiplerinin ticari markalarıdır ve yalnızca bilgi oyunu kapsamında tanımlayıcı ifade olarak kullanılmaktadır. Projede kulüp arması, federasyon amblemi veya turnuva logosu kullanılmaz.
