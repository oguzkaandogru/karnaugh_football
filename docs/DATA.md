# Veri Hattı ve Şema Rehberi

Kare As'ta ziyaretçi tarayıcısı hiçbir zaman Wikidata veya Wikipedia'ya ağ isteği göndermez. Tüm oyuncu, kulüp, milliyet ve kupa verileri `scripts/build-data.mjs` betiğiyle çevrimdışı üretilir ve statik `data/players.json` dosyasına yazılır.

---

## Veri Üretim Hattı (Pipeline) Adımları

Veri üretimi **1992–93** sezonundan (`FIRST_SEASON_END = 1993`) günümüze (`LAST_SEASON_END = 2027`) kadar olan dönemi ve 6 üst ligi (**Premier League**, **La Liga**, **Serie A**, **Bundesliga**, **Ligue 1**, **Süper Lig**) kapsar. Sezonlar kodda her zaman **bitiş yılıyla** anılır (ör. 2004–05 sezonu = `2005`).

`scripts/lib/net.mjs` ağ katmanı; Wikidata SPARQL uç noktasına istekler arasında en az 400 ms bırakarak sorgu atar, HTTP `429`/`5xx` yanıtlarında üstel geri çekilmeyle yeniden dener ve yanıtları `scripts/.cache/` altında önbelleğe alır (varsayılan ömür `KAREAS_CACHE_TTL_H=144` saat; `0` verilirse önbellek atlanır).

`node scripts/build-data.mjs` beş aşamada çalışır:

### 1. Lig Sezonları (`1/5`)

- 6 ligin sezon öğeleri Wikidata'dan (`P3450` + başlangıç tarihi `P580`) çekilir ve o sezon ligde yer alan takımlar `P1923` özelliğinden okunur.
- Bir sezondaki takım sayısı ligin beklenen alt sınırından (`LEAGUES[lg].size[0]`) düşükse, İngilizce Wikipedia sezon sayfasının puan tablosu wikitext'i ayrıştırılır ve takım başlıkları yönlendirmeler izlenerek Wikidata QID'lerine (`titlesToQids`) çevrilir.
- Devam eden son sezon (`LAST_SEASON_END`) hâlâ eksikse, güncel ligi (`P118`) ilgili lig olan aktif kulüplerle (kapatılmış `P576` kulüpler hariç) tamamlanır.

### 2. Kulüp Kadroları (`2/5`)

- 6 ligde yer almış tüm kulüpler ile `scripts/reference.mjs` içindeki kupa şampiyonlarının (6 lig dışındaki Avrupa kupası kazananları dahil; ör. Ajax, Porto, Feyenoord) QID kümesi çıkarılır.
- Bu kulüplerde oynamış futbolcuların (`P106 = Q937857`) takım dönemleri (`P54`), başlangıç (`P580`) ve bitiş (`P582`) tarihleri, tarih hassasiyetleri (`wikibase:timePrecision`) ve maç sayıları (`P1350`) sorgulanır.
- Maç sayısı açıkça `0` girilmiş kayıtlar ile 1 Temmuz 1992'den önce sona ermiş dönemler elenir.

### 3. Oyuncu Bilgileri (`3/5`)

Aday futbolcular için 250'şerli partiler halinde şu bilgiler çekilir:
- **İsim ve alternatif adlar:** İngilizce ve Türkçe etiketler (`rdfs:label`) ile 7 dilde (`en, tr, es, pt, it, de, fr`) alternatif/takma adlar (`skos:altLabel`).
- **Doğum yılı ve popülerlik:** Doğum tarihi (`P569`) ve arama sıralamasında popülerlik ölçütü olarak kullanılan Wikipedia dil bağlantısı sayısı (`wikibase:sitelinks`).
- **Milliyet:** Öncelik sırasıyla spor vatandaşlığı (`P1532`), yoksa oynadığı A milli takımın (`Q6979593`) ülkesi (`P17`), o da yoksa ülke vatandaşlığı (`P27`).
- **Mevki:** `P413` özelliği, Wikidata alt sınıf zinciri (`P279*`) üzerinden dört ana mevkiye indirgenir: `gk` (kaleci), `df` (defans), `mf` (orta saha), `fw` (forvet).

### 4. Lig Katılımı ve Kupalar (`4/5`)

- **Lig ve kulüp üyeliği:** Oyuncunun bir kulüpteki dönemi, kulübün 6 ligden birinde yer aldığı sezon penceresiyle (1 Ağustos – 31 Mayıs) **en az 45 gün** örtüşüyorsa o lig (`l`) ve kulüp (`c`) oyuncuya eklenir. Kapsamdaki 6 ligde hiç oynamamış oyuncular veri setine alınmaz.
- **Lig şampiyonlukları (`c_en`, `c_es`, `c_it`, `c_de`, `c_fr`, `c_tr`):** `scripts/reference.mjs` içindeki `LEAGUE_CHAMPIONS` tablosuna göre, oyuncunun şampiyon kulüpteki tarihli dönemi sezon bitiş yılının **1 Mayıs** (`YYYY-05-01`) gününü kapsıyorsa şampiyonluk yazılır.
- **Avrupa kupaları (`ucl`, `uel`, `uecl`):** `EURO_CUPS` (ve henüz tamamlanan finaller için `WINNER_LOOKUPS`) tablosundaki kazanan kulüpteki tarihli dönem **final maçının oynandığı tarihi** (`YYYY-MM-DD`, 12:00 UTC) kapsıyorsa kupa oyuncuya yazılır.
- **Milli takım turnuvaları (`wc`, `euro`, `copa`, `afcon`):** `INTL_TOURNAMENTS` listesindeki İngilizce Wikipedia `"... squads"` (ör. `2022 FIFA World Cup squads`) sayfalarından şampiyon ülkenin başlığı altındaki kadro listesi okunur (`section: null` bırakılmış gelecekteki/yeni turnuvalarda kazanan ülke turnuva öğesinin Wikidata `P1346` özelliğinden otomatik bulunur).

### 5. Birleştirme, Raporlama ve Kalite Kapısı (`5/5`)

- Oyuncular popülerlik puanına (`s`) göre azalan sırada dizilir; kulüp ve ülke etiketleri (önce Türkçe, yoksa İngilizce) çekilir; sonuç `data/players.json` dosyasına, uyarı ve sayım özeti ise `data/report.json` dosyasına yazılır.
- **Kalite kontrolü (`scripts/check-data.mjs`):** Şema sürümünü, oyuncu/lig/kupa alt limitlerini, bilinen futbol gerçeklerini (`FACTS`: ör. Ronaldo, Messi, Zidane, Hagi, Alex, Drogba, Sneijder) ve olmaması gereken ters gerçekleri (`NOT`) denetler.
- **Otomasyon (`.github/workflows/data.yml`):** Her pazartesi `04:00 UTC`'de veriyi sıfır önbellekle yeniden üretir, `check-data.mjs` ve `test.mjs` kontrollerinden geçirir ve değişiklik varsa otomatik bir Pull Request açar.

---

## `data/players.json` Şeması

Dosya kök düzeyinde aşağıdaki alanlardan oluşur:

| Alan | Tip | Açıklama |
| --- | --- | --- |
| `v` | `number` | Veri şeması sürümü (güncel: `2`). |
| `built` | `string` | Üretim zamanı (ISO 8601 tarih-saat dizgesi). |
| `source` | `string` | Veri kaynağı ve lisans açıklaması (`"Wikidata (CC0) + Wikipedia (CC BY-SA) kadro sayfaları"`). |
| `seasons` | `[number, number]` | Kapsanan ilk ve son sezonun bitiş yılları (ör. `[1993, 2027]`). |
| `clubs` | `Club[]` | Kulüp sözlüğü. Oyuncu kayıtlarındaki `c` dizisi buradaki sıfır tabanlı indeksleri tutar. |
| `nats` | `Record<QID, Nat>` | Ülke Wikidata QID'sinden milliyet bilgisine eşleme tablosu. |
| `players` | `Player[]` | Popülerliğe (`s`) göre azalan sırada futbolcular listesi. |

### `clubs[]` Nesnesi

| Alan | Tip | Açıklama |
| --- | --- | --- |
| `i` | `string` | Kulübün Wikidata QID'si (ör. `"Q48956"`). |
| `n` | `string` | İngilizce kulüp etiketi (etiket yoksa QID). |
| `tr` | `string?` | Türkçe etiket varsa ve `n` değerinden farklıysa Türkçe kulüp adı. |
| `lg` | `string \| null` | Kulübün veri aralığında en çok sezon geçirdiği lig anahtarı (`"en"`, `"es"`, `"it"`, `"de"`, `"fr"`, `"tr"`). |
| `seasons` | `number` | 1992–93'ten bu yana kapsanan 6 üst ligde geçirdiği toplam sezon sayısı (`SETTINGS.minClubSeasons` filtresi için). |

### `nats[QID]` Nesnesi

| Alan | Tip | Açıklama |
| --- | --- | --- |
| `n` | `string` | Ülkenin görünen adı (önce Türkçe etiket, yoksa İngilizce). |
| `en` | `string?` | İngilizce ülke adı. |
| `count` | `number` | Veri setinde bu milliyete sahip toplam futbolcu sayısı (`SETTINGS.minNatCount` filtresi için). |

### `players[]` Nesnesi

Dosya boyutunu küçük tutmak için oyuncu alanlarında tek veya iki harfli anahtarlar kullanılır; isteğe bağlı alanlar boşsa hiç yazılmaz:

| Alan | Tip | Açıklama |
| --- | --- | --- |
| `i` | `string` | Futbolcunun Wikidata QID'si (ör. `"Q11571"`). |
| `n` | `string` | Gösterim adı (Wikidata İngilizce etiketi). |
| `a` | `string[]?` | Arama eşleşmesinde kullanılan alternatif adlar, Türkçe yazım veya takma adlar (en fazla 6 adet). |
| `c` | `number[]` | Oynadığı kulüplerin `clubs` dizisindeki indeksleri. |
| `l` | `string[]` | Oynadığı lig anahtarları (`"de"`, `"en"`, `"es"`, `"fr"`, `"it"`, `"tr"`). |
| `t` | `string[]` | Kazandığı kupa anahtarları (`"ucl"`, `"uel"`, `"uecl"`, `"wc"`, `"euro"`, `"copa"`, `"afcon"`, `"c_en"`, `"c_es"`, `"c_it"`, `"c_de"`, `"c_fr"`, `"c_tr"`). |
| `s` | `number` | Popülerlik puanı (Wikidata üzerindeki Wikipedia `sitelinks` sayısı). |
| `nt` | `string?` | Milliyet QID'si (`nats` nesnesindeki anahtar). |
| `b` | `number?` | Doğum yılı (ör. `1985`). |
| `p` | `string[]?` | Oynadığı mevkiler (`"gk"`, `"df"`, `"mf"`, `"fw"`). |

### Örnek Kayıt

```json
{
  "v": 2,
  "built": "2026-05-01T04:12:00.000Z",
  "source": "Wikidata (CC0) + Wikipedia (CC BY-SA) kadro sayfaları",
  "seasons": [1993, 2027],
  "clubs": [
    { "i": "Q8682", "n": "Real Madrid CF", "tr": "Real Madrid", "lg": "es", "seasons": 35 }
  ],
  "nats": {
    "Q45": { "n": "Portekiz", "en": "Portugal", "count": 410 }
  },
  "players": [
    {
      "i": "Q11571",
      "n": "Cristiano Ronaldo",
      "a": ["CR7"],
      "c": [0],
      "l": ["en", "es", "it"],
      "t": ["c_en", "c_es", "c_it", "euro", "ucl"],
      "s": 245,
      "nt": "Q45",
      "b": 1985,
      "p": ["fw"]
    }
  ]
}
```

---

## Bilinen Sınırlamalar

- **Wikidata veri eksikleri:** Eksik girilmiş `P54` takım dönemleri, unutulmuş bitiş tarihleri, eksik `P413` mevki veya `P1532` spor vatandaşlığı kayıtları doğrudan veri setine yansır.
- **Yıl hassasiyetli tarihler (`timePrecision <= 9`):** Wikidata'da bir kulüp döneminin gün/ay olmadan yalnızca yılı girilmişse başlangıç **1 Temmuz** (`YYYY-07-01`), bitiş **30 Haziran** (`YYYY-06-30`) varsayılır (yalnızca ay girilmişse `timePrecision === 10` ayın 15'i alınır). Bu yüzden kış transfer döneminde (Ocak ayında) takımdan ayrılan ancak bitiş tarihi yalnızca yıl olarak kayıtlı bir futbolcu, 1 Mayıs veya final günü hâlâ kadroda görünerek o sezonun kupasını kazanmış sayılabilir.
- **Tarihsiz kulüp dönemleri:** Hem başlangıç hem bitiş tarihi eksik olan `P54` kayıtları yalnızca **1975 ve sonrası doğumlu** (`born >= 1975`) futbolcularda 18–36 yaş aralığına yaklaşık (`approx`) olarak yerleştirilir. Bu yaklaşık dönemler lig/kulüp katılımında kullanılabilir ancak **kupa hesabında (`onDate`) kesinlikle dikkate alınmaz**. Yalnızca başlangıç tarihi eksikse bitişten 365 gün öncesi varsayılır; yalnızca bitiş eksikse oyuncunun kulüpte devam ettiği kabul edilir.
- **Kiralık dönemler ve kadro ayrımı:** Kiralık transferler Wikidata'da standart `P54` kaydı olarak tutulduğundan kulüp dönemi sayılır. Ayrıca oyuncunun bonservisini elinde tutan ana kulüpteki `P54` kaydı kiralık süresi boyunca bölünmemişse oyuncu ana kulübün kupa tarihinde de kadroda görünebilir. Maç sayısı açıkça `P1350 = 0` olarak girilmemiş yedek/kadro oyuncuları da kapsama dahildir.
- **6 lig kapsam filtresi:** Oyuncunun `c` (kulüpler) dizisine yalnızca kapsamdaki 6 üst ligde sezon örtüşmesi yakalanan kulüpler eklenir. Örneğin kariyerinde Premier League'de oynamış bir futbolcunun Ajax veya Porto ile kazandığı Şampiyonlar Ligi `t` alanına işlenir, ancak Ajax/Porto 6 ligin parçası olmadığı için kulüp ekseninde (`c`) yer almaz.

---

## Veri Hataları Nasıl Düzeltilir?

1. **Şampiyonlar, final tarihleri ve milli turnuvalar (`scripts/reference.mjs`):**
   - Lig şampiyonlarını düzeltmek veya yeni sezon eklemek için `LEAGUE_CHAMPIONS` tablosunu,
   - Avrupa kupası kazananlarını ve final tarihlerini güncellemek için `EURO_CUPS` veya `WINNER_LOOKUPS` tablolarını,
   - Milli turnuva kadro sayfalarını veya ülke başlıklarını düzeltmek için `INTL_TOURNAMENTS` dizisini düzenleyin.
   - Değişiklikten sonra `node scripts/build-data.mjs` ve `node scripts/check-data.mjs` çalıştırın.
2. **Wikidata üzerinde düzeltme (önerilen):**
   - Tekil bir futbolcunun kariyer tarihleri, eksik kulübü, mevkisi veya milliyeti hatalıysa doğrudan `https://www.wikidata.org/wiki/<QID>` sayfasında ilgili özelliği (`P54`, `P580`/`P582`, `P413`, `P1532`) güvenilir kaynak ekleyerek güncelleyin (oyunu `?dev` parametresiyle açtığınızda geliştirici panelindeki oyuncu isimleri doğrudan ilgili Wikidata sayfasına bağlantı verir).
   - Wikidata'da yapılan düzeltme hem tüm açık veri ekosistemine katkı sağlar hem de bir sonraki veri üretiminde (veya pazartesi çalışan otomatik GitHub Action güncellemesinde) oyuna yansır.
3. **Ekranda görünen kısa adlar (`js/config.js`) ve regresyon kontrolleri (`scripts/check-data.mjs`):**
   - Uzun kulüp veya ülke etiketlerini arayüzde kısaltmak için `js/config.js` içindeki `CLUB_SHORT` / `NAT_SHORT` sözlüklerine QID ekleyin.
   - Önemli veri düzeltmelerinin gelecekteki üretimlerde bozulmaması için `scripts/check-data.mjs` içindeki `FACTS` ve `NOT` listelerine kontrol satırı ekleyin.

---

## Yeni Bir Eksen Türü Nasıl Eklenir?

Oyuna yeni bir kriter tipi (ör. doğum onyılı `decade` veya teknik direktör `manager`) eklemek için şu beş noktayı güncelleyin:

1. **Veri üretimi (`scripts/build-data.mjs`):**
   - Yeni özelliği SPARQL veya referans tablosundan çekip `players` dizisindeki her oyuncu nesnesine kısa bir anahtarla ekleyin. Gerekiyorsa `scripts/check-data.mjs` içine kapsam kontrolü ekleyin.
2. **Yapılandırma ve etiketler (`js/config.js`):**
   - Sabit değer etiketleri (`short` ve `long` metinleri, ör. `POSITIONS` gibi) veya minimum oyuncu eşiği (`SETTINGS`) gerekiyorsa tanımlayın.
3. **Oyun motoru (`js/engine.js`):**
   - Gerekirse `Dataset` sınıfının `constructor` metodunda aday havuzunu (`this.<tip>Pool`) hazırlayın.
   - `AXIS` nesnesine yeni ekseni ekleyin (`pool`, `test`, `valid`, `long`, `short`, `icon`).
   - Bir futbolcu bu eksende aynı anda iki farklı değere sahip olamıyorsa (ör. tek bir doğum onyılı varsa, tıpkı `nat` ve `pos` gibi) eksen adını `EXCLUSIVE` kümesine ekleyin.
   - Diğer eksenlerle mantıksal çakışma veya bedava kare durumu oluşabiliyorsa `conflicts(ds, inst)` fonksiyonuna kural ekleyin.
   - `TEMPLATES` dizisine yeni ekseni içeren `[A, B, C]` şablon kombinasyonlarını ekleyin.
4. **Arayüz başlığı ve ikon (`js/app.js`, `css/style.css`, `assets/`):**
   - `js/app.js` içindeki `TYPE_NAMES` nesnesine eksenin Türkçe başlığını ekleyin.
   - `assets/ico-<tip>.svg` ikon dosyasını oluşturun ve `css/style.css` dosyasına `.ico-<tip> { --m: url("../assets/ico-<tip>.svg"); }` kuralını tanımlayın.
5. **Doğrulama (`scripts/test.mjs`):**
   - `node scripts/test.mjs` komutunu çalıştırarak yeni şablonlarla tahta üretiminin (`generate`) ve tahta kodu çözümlemesinin (`serialize` / `parseCode`) hatasız çalıştığını doğrulayın.
