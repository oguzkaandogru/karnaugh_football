// ============================================================
// Karnaugh Football: yapılandırma
// Marka adı, etiketler ve oyun ayarları burada. Veri üretimine
// ait referans tablolar scripts/reference.mjs içindedir.
// ============================================================

export const BRAND = {
  name: "Karnaugh Football",
  tagline: "Üç şartı sağlayan futbolcuyu bul, dört kareyi birleştir.",
  peerPrefix: "kareas-v2-",   // PeerJS oda kimliği öneki (sürüm değişirse eski odalarla karışmaz)
};

// Online oyun altyapısı. "peer": WebRTC, hesap gerekmez (varsayılan).
// "firebase": Firebase konsolundan Web App config nesnesini aşağı yapıştırın
// ve provider'ı "firebase" yapın (bkz. docs/ONLINE.md).
// Firebase web ayarları gizli değildir (her web uygulamasında herkese açık durur);
// erişimi firebase/database.rules.json kuralları sınırlar.
export const NET = {
  provider: "firebase",
  firebase: {
    apiKey: "AIzaSyAjmmcGX2ey1HPROSqxkaEueEBMcG4c1iw",
    authDomain: "karnaughfootball.firebaseapp.com",
    databaseURL: "https://karnaughfootball-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "karnaughfootball",
    appId: "1:465798035152:web:8a7cb77e749284ea8210d5",
  },
};

export const SETTINGS = {
  minAnswersPerCell: 3,    // her karede en az bu kadar geçerli cevap
  maxGenAttempts: 30000,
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

// Zorluk seviyelerinin kriter havuzları (eşikler engine.js DIFFICULTY'de).
// Kolay: yalnızca en başarılı, en bilinen kulüpler; büyük kupalar; futbolun büyük ülkeleri.
// Normal: FEATURED_CLUBS (aşağıda), Konferans Ligi dışındaki kupalar, en kalabalık 40 ülke.
// Zor: 1993'ten beri en az 12 üst lig sezonu olan tüm kulüpler, tüm kupalar ve ülkeler.
export const LEVEL_POOLS = {
  kolay: {
    clubs: [
      "Q18656", "Q50602", "Q1130849", "Q9617", "Q9616", "Q18741",   // Man Utd, Man City, Liverpool, Arsenal, Chelsea, Tottenham
      "Q8682", "Q7156", "Q8701",                                     // Real Madrid, Barcelona, Atlético Madrid
      "Q1422", "Q1543", "Q631", "Q2739", "Q2641",                   // Juventus, Milan, Inter, Roma, Napoli
      "Q15789", "Q41420",                                            // Bayern Münih, Borussia Dortmund
      "Q483020", "Q132885",                                          // PSG, Marsilya
      "Q495299", "Q6601875", "Q172567",                              // Galatasaray, Fenerbahçe, Beşiktaş
    ],
    trophies: ["ucl", "uel", "wc", "euro", "copa", "c_en", "c_es", "c_it", "c_de", "c_tr"],
    // İspanya, İtalya, Fransa, Almanya, İngiltere, Türkiye, Brezilya, Arjantin, Hollanda, Portekiz, Belçika, Hırvatistan, Uruguay
    nats: ["Q29", "Q38", "Q142", "Q183", "Q21", "Q43", "Q155", "Q414", "Q55", "Q45", "Q31", "Q224", "Q77"],
  },
  normal: { clubs: "featured", trophies: "all-but-uecl", natTop: 40 },
  zor: { clubs: "wide", trophies: "all", natTop: Infinity },
};
LEVEL_POOLS.gunluk = LEVEL_POOLS.kolay;   // günün tahtası (şablonları: engine.js DAILY_TEMPLATES)

export const POSITIONS = {
  gk: { long: "Kaleci",    short: "Kaleci" },
  df: { long: "Defans oyuncusu", short: "Defans" },
  mf: { long: "Orta saha oyuncusu", short: "Orta saha" },
  fw: { long: "Forvet",    short: "Forvet" },
};

// Kulüp ekseninde çıkabilecek kulüpler (QID → ekranda görünen ad).
// Tüm kulüpler veride var; burası yalnızca oyunda "kriter" olarak seçilenleri belirler.
export const FEATURED_CLUBS = {
  // Premier League
  Q18656: "Manchester United", Q50602: "Manchester City", Q1130849: "Liverpool", Q9617: "Arsenal", Q9616: "Chelsea",
  Q18741: "Tottenham", Q5794: "Everton", Q18711: "Aston Villa", Q18716: "Newcastle", Q18747: "West Ham",
  Q18732: "Southampton", Q19481: "Leicester City", Q1128631: "Leeds United",
  // La Liga
  Q8682: "Real Madrid", Q7156: "Barcelona", Q8701: "Atlético Madrid", Q10333: "Valencia", Q10329: "Sevilla",
  Q8687: "Athletic Bilbao", Q10315: "Real Sociedad", Q8723: "Real Betis", Q12297: "Villarreal", Q8780: "Espanyol",
  Q8749: "Celta Vigo", Q8760: "Deportivo La Coruña", Q8835: "Mallorca",
  // Serie A
  Q1422: "Juventus", Q1543: "Milan", Q631: "Inter", Q2739: "Roma", Q2609: "Lazio", Q2641: "Napoli",
  Q2052: "Fiorentina", Q1886: "Atalanta", Q2693: "Parma", Q1457: "Sampdoria", Q2798: "Udinese", Q2768: "Torino",
  Q2074: "Genoa", Q1893: "Bologna",
  // Bundesliga
  Q15789: "Bayern Münih", Q41420: "Borussia Dortmund", Q104761: "Bayer Leverkusen", Q32494: "Schalke 04",
  Q51976: "Werder Bremen", Q4512: "Stuttgart", Q51974: "Hamburg", Q101959: "Mönchengladbach", Q101859: "Wolfsburg",
  Q38245: "Eintracht Frankfurt", Q102720: "Hertha Berlin", Q104770: "Köln",
  // Ligue 1
  Q483020: "PSG", Q704: "Lyon", Q132885: "Marsilya", Q180305: "Monaco", Q19516: "Lille", Q172476: "Bordeaux",
  Q19509: "Rennes", Q192071: "Nantes", Q185163: "Nice", Q19521: "Saint-Étienne", Q191843: "Lens",
  // Süper Lig
  Q495299: "Galatasaray", Q6601875: "Fenerbahçe", Q172567: "Beşiktaş", Q192641: "Trabzonspor",
  Q857938: "Başakşehir", Q203573: "Bursaspor", Q608122: "Kayserispor", Q43710: "Antalyaspor", Q372599: "Sivasspor",
  Q513840: "Konyaspor", Q641373: "Gençlerbirliği",
};
// Yalnızca zor seviyede çıkan kulüplerden adı uzun ya da resmî olanların kısa adları
const EXTRA_CLUB_SHORT = {
  Q15786: "Nürnberg", Q22707: "Hoffenheim", Q19512: "Sochaux", Q501693: "Troyes", Q8466: "Kaiserslautern",
  Q105254: "Mainz", Q18739: "Sunderland", Q18744: "West Bromwich", Q459148: "Guingamp", Q8823: "Levante",
  Q2037: "Chievo", Q845137: "Angers", Q193377: "Caen", Q19500: "Wolverhampton", Q13391: "Lecce",
  Q492826: "Ankaragücü", Q328658: "Le Havre",
};
export const CLUB_SHORT = { ...FEATURED_CLUBS, ...EXTRA_CLUB_SHORT };

// Ülke adları: Wikidata Türkçe etiketi uzunsa kısa hâli
export const NAT_SHORT = {
  Q30: "ABD", Q974: "Kongo DC", Q971: "Kongo", Q884: "Güney Kore", Q221: "Kuzey Makedonya", Q225: "Bosna-Hersek",
  Q1008: "Fildişi Sahili", Q258: "Güney Afrika", Q21: "İngiltere", Q22: "İskoçya", Q25: "Galler", Q26: "Kuzey İrlanda",
};
