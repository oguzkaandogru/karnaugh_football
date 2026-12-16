// ============================================================
// Kare As: yapılandırma
// Marka adı, etiketler ve oyun ayarları burada. Veri üretimine
// ait referans tablolar scripts/reference.mjs içindedir.
// ============================================================

export const BRAND = {
  name: "Kare As",
  tagline: "Üç şartı sağlayan futbolcuyu bul, dört kareyi birleştir.",
  peerPrefix: "kareas-v2-",   // PeerJS oda kimliği öneki (sürüm değişirse eski odalarla karışmaz)
};

// Online oyun altyapısı. "peer": WebRTC, hesap gerekmez (varsayılan).
// "firebase": Firebase konsolundan Web App config nesnesini aşağı yapıştırın
// ve provider'ı "firebase" yapın (bkz. docs/ONLINE.md).
export const NET = {
  provider: "peer",
  firebase: null, // { apiKey, authDomain, databaseURL, projectId, appId }
};

export const SETTINGS = {
  minAnswersPerCell: 3,    // her karede en az bu kadar geçerli cevap
  maxGenAttempts: 4000,
  minNatCount: 40,         // milliyet ekseni adayı olmak için gereken oyuncu sayısı
  minClubSeasons: 12,      // kulüp ekseni adayı: 1993'ten beri en az bu kadar üst lig sezonu
  minTrophyCount: 30,
  turnSeconds: [0, 30, 45, 60, 90],
};

export const LEAGUE_NAMES = {
  en: "Premier League", es: "La Liga", it: "Serie A", de: "Bundesliga", fr: "Ligue 1", tr: "Süper Lig",
};
export const LEAGUE_LOC = {
  en: "Premier League'de", es: "La Liga'da", it: "Serie A'da", de: "Bundesliga'da", fr: "Ligue 1'de", tr: "Süper Lig'de",
};

export const TROPHIES = {
  ucl:   { long: "Şampiyonlar Ligi kazandı",          short: "Şampiyonlar Ligi" },
  uel:   { long: "UEFA Kupası / Avrupa Ligi kazandı", short: "Avrupa Ligi" },
  uecl:  { long: "Konferans Ligi kazandı",            short: "Konferans Ligi" },
  wc:    { long: "Dünya Kupası kazandı",              short: "Dünya Kupası" },
  euro:  { long: "Avrupa Şampiyonası kazandı",        short: "EURO" },
  copa:  { long: "Copa América kazandı",              short: "Copa América" },
  afcon: { long: "Afrika Uluslar Kupası kazandı",     short: "Afrika Kupası" },
  c_en:  { long: "Premier League şampiyonu oldu",     short: "PL şampiyonu" },
  c_es:  { long: "La Liga şampiyonu oldu",            short: "La Liga şamp." },
  c_it:  { long: "Serie A şampiyonu oldu",            short: "Serie A şamp." },
  c_de:  { long: "Bundesliga şampiyonu oldu",         short: "Bundesliga şamp." },
  c_fr:  { long: "Ligue 1 şampiyonu oldu",            short: "Ligue 1 şamp." },
  c_tr:  { long: "Süper Lig şampiyonu oldu",          short: "Süper Lig şamp." },
};

export const POSITIONS = {
  gk: { long: "Kaleci",    short: "Kaleci" },
  df: { long: "Defans oyuncusu", short: "Defans" },
  mf: { long: "Orta saha oyuncusu", short: "Orta saha" },
  fw: { long: "Forvet",    short: "Forvet" },
};

// Wikidata etiketleri uzun olabilir; ekranda görünen kısa adlar (QID → ad)
export const CLUB_SHORT = {
  Q18656: "Manchester United", Q1130849: "Liverpool", Q9617: "Arsenal", Q9616: "Chelsea", Q50602: "Manchester City",
  Q18741: "Tottenham", Q19444: "Leicester City", Q5794: "Everton", Q18711: "Newcastle", Q18747: "West Ham", Q18711_: "",
  Q8682: "Real Madrid", Q7156: "Barcelona", Q8701: "Atlético Madrid", Q8812: "Sevilla", Q10333: "Valencia",
  Q1422: "Juventus", Q1543: "Milan", Q631: "Inter", Q2641: "Napoli", Q2739: "Roma", Q2609: "Lazio",
  Q15789: "Bayern Münih", Q41420: "Borussia Dortmund", Q104761: "Bayer Leverkusen", Q101859: "Wolfsburg", Q5720: "Stuttgart", Q38245: "Werder Bremen",
  Q483020: "PSG", Q180305: "Monaco", Q704: "Lyon", Q132885: "Marsilya", Q19518: "Lille",
  Q48956: "Galatasaray", Q483010: "Fenerbahçe", Q186218: "Beşiktaş", Q186236: "Trabzonspor", Q386264: "Başakşehir", Q211990: "Bursaspor",
};

export const NAT_SHORT = {};
