# K-Maç — Karnaugh Haritası Düzeninde Futbol XOX

3 kriterin kesişimini bulmaya dayalı, 2×4 Karnaugh haritası düzeninde iki kişilik futbol bilgi oyunu. Avrupa'nın 5 büyük ligi + Süper Lig kapsamındadır; oyuncu verisi **Wikidata**'dan çekilir.

## Nasıl çalışır?

- **Kriterler:** Her oyunda rastgele üç eksen üretilir (kulüp, lig, milliyet, kupa kombinasyonları). Üretim sırasında her karenin en az `minAnswersPerCell` (varsayılan 3) geçerli cevabı olduğu doğrulanır — imkânsız kare oluşmaz.
- **Kazanma:** Klasik 3'lü sıra yerine geçerli bir K-Map grubu: tam satır (1×4) veya 2×2 blok. Kenar sütunlar sarmal olarak komşudur.
- **Çalma:** Rakibin karesi, aynı şartları sağlayan ve o karede daha önce kullanılmamış farklı bir isimle alınabilir (isim döngüsü engellenir).
- **Veri:** İlk açılışta "Veriyi Wikidata'dan indir" ile ~35 kulübün kadro geçmişi (P54), milliyetler (P27) ve turnuva katılımları (P1344) çekilir. Lig şampiyonlukları ve Avrupa kupaları, kariyer tarihleri ile `js/config.js` içindeki şampiyonluk tablolarının kesişiminden hesaplanır. Sonuç localStorage'a kaydedilir.

## GitHub Pages'te yayınlama

1. GitHub'da yeni bir repo oluşturun (ör. `k-mac`).
2. Bu klasördeki dosyaları repoya yükleyin (`index.html` kökte olmalı).
3. Repo → Settings → Pages → Source: `main` branch, `/ (root)` → Save.
4. Birkaç dakika içinde `https://<kullanıcı-adınız>.github.io/k-mac/` adresinde yayında.

Build adımı yoktur; her şey statiktir.

## Bilinen sınırlamalar / notlar

- **Kupa hesabı yıl hassasiyetindedir:** Ocak ayında ayrılan bir oyuncu, o sezonun şampiyonluğunu "kazanmış" görünebilir. Kaba ama oyun için kabul edilebilir; hassaslaştırmak isterseniz `stintCoversSeason` fonksiyonunu ay bazlı yapın.
- **Dünya Kupası / EURO** kazananları, "turnuvaya katıldı (P1344) + kazanan ülke vatandaşı (P27)" yaklaşımıyla bulunur. Wikidata'da P1344 verisi eksik olan oyuncular atlanabilir.
- **Wikidata etiketleri** önce Türkçe, yoksa İngilizce gelir.
- Kulüp eklemek/çıkarmak için `js/config.js` içindeki `CLUBS` tablosunu düzenleyin ve şampiyonluk tablolarını güncelleyin; sonra sitedeki "Veriyi yenile" ile tekrar indirin.
- SPARQL endpoint'i yoğunlukta yavaşlayabilir; indirme başarısız olursa tekrar deneyin.

## Yol haritası fikirleri

- Veriyi build-time'da çekip `data/players.json` olarak repoya gömmek (GitHub Action ile haftalık güncelleme) — ziyaretçinin indirme beklememesi için.
- Kare başına kalan cevap sayısı ipucu, süre sınırı, çalma hakkı limiti.
- Tek kişilik mod (bota karşı).
