// ============================================================
// Karnaugh Football: veri üretimi için referans tablolar
// Bu dosya elle bakımı yapılan "gerçek kaynak"tır. Kulüpler
// İngilizce Wikipedia başlıklarıyla yazılır; QID'ye çeviri ve
// doğrulama build sırasında otomatik yapılır.
// Sezonlar BİTİŞ yılıyla anılır (2004–05 sezonu → 2005).
// ============================================================

export const FIRST_SEASON_END = 1993;   // 1992–93 sezonundan itibaren
export const LAST_SEASON_END = 2027;    // 2026–27 (devam eden) sezon dahil

export const LEAGUES = {
  en: { qid: "Q9448",    name: "Premier League", wiki: y => `${span(y)} ${y <= 2007 ? "FA Premier League" : "Premier League"}`, size: [20, 22] },
  es: { qid: "Q324867",  name: "La Liga",        wiki: y => `${span(y)} La Liga`, size: [20, 22] },
  it: { qid: "Q15804",   name: "Serie A",        wiki: y => `${span(y)} Serie A`, size: [18, 20] },
  de: { qid: "Q82595",   name: "Bundesliga",     wiki: y => `${span(y)} Bundesliga`, size: [18, 18] },
  fr: { qid: "Q13394",   name: "Ligue 1",        wiki: y => `${span(y)} ${y <= 2002 ? "French Division 1" : "Ligue 1"}`, size: [18, 20] },
  tr: { qid: "Q485568",  name: "Süper Lig",      wiki: y => `${span(y)} ${y <= 2001 ? "1.Lig" : "Süper Lig"}`, size: [16, 21] },
};

// "2004–05" biçimi (1999–2000 istisnası dahil)
export function span(endYear) {
  const s = endYear - 1;
  const e = endYear % 100;
  return endYear === 2000 ? "1999–2000" : `${s}–${String(e).padStart(2, "0")}`;
}

// Lig şampiyonları (bitiş yılı → enwiki başlığı). null = şampiyon ilan edilmedi.
const MU = "Manchester United F.C.", ARS = "Arsenal F.C.", CHE = "Chelsea F.C.", MC = "Manchester City F.C.", LIV = "Liverpool F.C.";
const RM = "Real Madrid CF", FCB = "FC Barcelona", ATM = "Atlético Madrid", VCF = "Valencia CF";
const JUV = "Juventus FC", MIL = "AC Milan", INT = "Inter Milan", NAP = "SSC Napoli";
const BAY = "FC Bayern Munich", BVB = "Borussia Dortmund", SVW = "SV Werder Bremen";
const PSG = "Paris Saint-Germain FC", OL = "Olympique Lyonnais", MON = "AS Monaco FC", LIL = "Lille OSC";
const GS = "Galatasaray S.K. (football)", FB = "Fenerbahçe S.K. (football)", BJK = "Beşiktaş J.K.";

export const LEAGUE_CHAMPIONS = {
  en: { 1993: MU, 1994: MU, 1995: "Blackburn Rovers F.C.", 1996: MU, 1997: MU, 1998: ARS, 1999: MU, 2000: MU, 2001: MU, 2002: ARS, 2003: MU, 2004: ARS, 2005: CHE, 2006: CHE, 2007: MU, 2008: MU, 2009: MU, 2010: CHE, 2011: MU, 2012: MC, 2013: MU, 2014: MC, 2015: CHE, 2016: "Leicester City F.C.", 2017: CHE, 2018: MC, 2019: MC, 2020: LIV, 2021: MC, 2022: MC, 2023: MC, 2024: MC, 2025: LIV, 2026: ARS },
  es: { 1993: FCB, 1994: FCB, 1995: RM, 1996: ATM, 1997: RM, 1998: FCB, 1999: FCB, 2000: "Deportivo de La Coruña", 2001: RM, 2002: VCF, 2003: RM, 2004: VCF, 2005: FCB, 2006: FCB, 2007: RM, 2008: RM, 2009: FCB, 2010: FCB, 2011: FCB, 2012: RM, 2013: FCB, 2014: ATM, 2015: FCB, 2016: FCB, 2017: RM, 2018: FCB, 2019: FCB, 2020: RM, 2021: ATM, 2022: RM, 2023: FCB, 2024: RM, 2025: FCB, 2026: FCB },
  it: { 1993: MIL, 1994: MIL, 1995: JUV, 1996: MIL, 1997: JUV, 1998: JUV, 1999: MIL, 2000: "SS Lazio", 2001: "AS Roma", 2002: JUV, 2003: JUV, 2004: MIL, 2005: null, 2006: INT, 2007: INT, 2008: INT, 2009: INT, 2010: INT, 2011: MIL, 2012: JUV, 2013: JUV, 2014: JUV, 2015: JUV, 2016: JUV, 2017: JUV, 2018: JUV, 2019: JUV, 2020: JUV, 2021: INT, 2022: MIL, 2023: NAP, 2024: INT, 2025: NAP, 2026: INT },
  de: { 1993: SVW, 1994: BAY, 1995: BVB, 1996: BVB, 1997: BAY, 1998: "1. FC Kaiserslautern", 1999: BAY, 2000: BAY, 2001: BAY, 2002: BVB, 2003: BAY, 2004: SVW, 2005: BAY, 2006: BAY, 2007: "VfB Stuttgart", 2008: BAY, 2009: "VfL Wolfsburg", 2010: BAY, 2011: BVB, 2012: BVB, 2013: BAY, 2014: BAY, 2015: BAY, 2016: BAY, 2017: BAY, 2018: BAY, 2019: BAY, 2020: BAY, 2021: BAY, 2022: BAY, 2023: BAY, 2024: "Bayer 04 Leverkusen", 2025: BAY, 2026: BAY },
  fr: { 1993: null, 1994: PSG, 1995: "FC Nantes", 1996: "AJ Auxerre", 1997: MON, 1998: "RC Lens", 1999: "FC Girondins de Bordeaux", 2000: MON, 2001: "FC Nantes", 2002: OL, 2003: OL, 2004: OL, 2005: OL, 2006: OL, 2007: OL, 2008: OL, 2009: "FC Girondins de Bordeaux", 2010: "Olympique de Marseille", 2011: LIL, 2012: "Montpellier HSC", 2013: PSG, 2014: PSG, 2015: PSG, 2016: PSG, 2017: MON, 2018: PSG, 2019: PSG, 2020: PSG, 2021: LIL, 2022: PSG, 2023: PSG, 2024: PSG, 2025: PSG, 2026: PSG },
  tr: { 1993: GS, 1994: GS, 1995: BJK, 1996: FB, 1997: GS, 1998: GS, 1999: GS, 2000: GS, 2001: FB, 2002: GS, 2003: BJK, 2004: FB, 2005: FB, 2006: GS, 2007: FB, 2008: GS, 2009: BJK, 2010: "Bursaspor", 2011: FB, 2012: GS, 2013: GS, 2014: FB, 2015: GS, 2016: BJK, 2017: BJK, 2018: GS, 2019: GS, 2020: "İstanbul Başakşehir F.K.", 2021: BJK, 2022: "Trabzonspor", 2023: GS, 2024: GS, 2025: GS, 2026: GS },
};

// Avrupa kupaları: bitiş yılı → [kazanan, final tarihi]
// Final tarihi, "kazanırken kadroda mıydı?" kontrolünün yapıldığı gündür.
export const EURO_CUPS = {
  ucl: {
    1993: ["Olympique de Marseille", "1993-05-26"], 1994: [MIL, "1994-05-18"], 1995: ["AFC Ajax", "1995-05-24"],
    1996: [JUV, "1996-05-22"], 1997: [BVB, "1997-05-28"], 1998: [RM, "1998-05-20"], 1999: [MU, "1999-05-26"],
    2000: [RM, "2000-05-24"], 2001: [BAY, "2001-05-23"], 2002: [RM, "2002-05-15"], 2003: [MIL, "2003-05-28"],
    2004: ["FC Porto", "2004-05-26"], 2005: [LIV, "2005-05-25"], 2006: [FCB, "2006-05-17"], 2007: [MIL, "2007-05-23"],
    2008: [MU, "2008-05-21"], 2009: [FCB, "2009-05-27"], 2010: [INT, "2010-05-22"], 2011: [FCB, "2011-05-28"],
    2012: [CHE, "2012-05-19"], 2013: [BAY, "2013-05-25"], 2014: [RM, "2014-05-24"], 2015: [FCB, "2015-06-06"],
    2016: [RM, "2016-05-28"], 2017: [RM, "2017-06-03"], 2018: [RM, "2018-05-26"], 2019: [LIV, "2019-06-01"],
    2020: [BAY, "2020-08-23"], 2021: [CHE, "2021-05-29"], 2022: [RM, "2022-05-28"], 2023: [MC, "2023-06-10"],
    2024: [RM, "2024-06-01"], 2025: [PSG, "2025-05-31"], 2026: [PSG, "2026-05-30"],
  },
  uel: {
    1993: [JUV, "1993-05-19"], 1994: [INT, "1994-05-11"], 1995: ["Parma Calcio 1913", "1995-05-17"],
    1996: [BAY, "1996-05-15"], 1997: ["FC Schalke 04", "1997-05-21"], 1998: [INT, "1998-05-06"],
    1999: ["Parma Calcio 1913", "1999-05-12"], 2000: [GS, "2000-05-17"], 2001: [LIV, "2001-05-16"],
    2002: ["Feyenoord", "2002-05-08"], 2003: ["FC Porto", "2003-05-21"], 2004: [VCF, "2004-05-19"],
    2005: ["PFC CSKA Moscow", "2005-05-18"], 2006: ["Sevilla FC", "2006-05-10"], 2007: ["Sevilla FC", "2007-05-16"],
    2008: ["FC Zenit Saint Petersburg", "2008-05-14"], 2009: ["FC Shakhtar Donetsk", "2009-05-20"],
    2010: [ATM, "2010-05-12"], 2011: ["FC Porto", "2011-05-18"], 2012: [ATM, "2012-05-09"],
    2013: [CHE, "2013-05-15"], 2014: ["Sevilla FC", "2014-05-14"], 2015: ["Sevilla FC", "2015-05-27"],
    2016: ["Sevilla FC", "2016-05-18"], 2017: [MU, "2017-05-24"], 2018: [ATM, "2018-05-16"],
    2019: [CHE, "2019-05-29"], 2020: ["Sevilla FC", "2020-08-21"], 2021: ["Villarreal CF", "2021-05-26"],
    2022: ["Eintracht Frankfurt", "2022-05-18"], 2023: ["Sevilla FC", "2023-05-31"], 2024: ["Atalanta BC", "2024-05-22"],
    2025: ["Tottenham Hotspur F.C.", "2025-05-21"], 2026: ["Aston Villa F.C.", "2026-05-20"],
  },
  uecl: {
    2022: ["AS Roma", "2022-05-25"], 2023: ["West Ham United F.C.", "2023-06-07"],
    2024: ["Olympiacos F.C.", "2024-05-29"], 2025: [CHE, "2025-05-28"],
    // 2026: build sırasında Wikidata'dan doğrulanır (WINNER_LOOKUPS)
  },
};

// Kazananı build sırasında Wikidata'dan okunacak (bilgi kesim tarihinden sonraki) finaller.
// winnerOf: sezonun/turnuvanın enwiki başlığı; date: final günü.
export const WINNER_LOOKUPS = [
  { comp: "uecl", year: 2026, winnerOf: "2025–26 UEFA Conference League", date: "2026-05-27" },
];

// Milli takım turnuvaları: kazanan kadrolar Wikipedia "... squads" sayfasından okunur.
// section: kadro sayfasındaki ülke başlığı. winner null ise Wikidata P1346'dan bulunur.
export const INTL_TOURNAMENTS = [
  { key: "wc", year: 1994, page: "1994 FIFA World Cup squads", section: "Brazil" },
  { key: "wc", year: 1998, page: "1998 FIFA World Cup squads", section: "France" },
  { key: "wc", year: 2002, page: "2002 FIFA World Cup squads", section: "Brazil" },
  { key: "wc", year: 2006, page: "2006 FIFA World Cup squads", section: "Italy" },
  { key: "wc", year: 2010, page: "2010 FIFA World Cup squads", section: "Spain" },
  { key: "wc", year: 2014, page: "2014 FIFA World Cup squads", section: "Germany" },
  { key: "wc", year: 2018, page: "2018 FIFA World Cup squads", section: "France" },
  { key: "wc", year: 2022, page: "2022 FIFA World Cup squads", section: "Argentina" },
  { key: "wc", year: 2026, page: "2026 FIFA World Cup squads", section: null, event: "2026 FIFA World Cup" },
  { key: "euro", year: 1996, page: "UEFA Euro 1996 squads", section: "Germany" },
  { key: "euro", year: 2000, page: "UEFA Euro 2000 squads", section: "France" },
  { key: "euro", year: 2004, page: "UEFA Euro 2004 squads", section: "Greece" },
  { key: "euro", year: 2008, page: "UEFA Euro 2008 squads", section: "Spain" },
  { key: "euro", year: 2012, page: "UEFA Euro 2012 squads", section: "Spain" },
  { key: "euro", year: 2016, page: "UEFA Euro 2016 squads", section: "Portugal" },
  { key: "euro", year: 2021, page: "UEFA Euro 2020 squads", section: "Italy" },
  { key: "euro", year: 2024, page: "UEFA Euro 2024 squads", section: "Spain" },
  { key: "copa", year: 1993, page: "1993 Copa América squads", section: "Argentina" },
  { key: "copa", year: 1995, page: "1995 Copa América squads", section: "Uruguay" },
  { key: "copa", year: 1997, page: "1997 Copa América squads", section: "Brazil" },
  { key: "copa", year: 1999, page: "1999 Copa América squads", section: "Brazil" },
  { key: "copa", year: 2001, page: "2001 Copa América squads", section: "Colombia" },
  { key: "copa", year: 2004, page: "2004 Copa América squads", section: "Brazil" },
  { key: "copa", year: 2007, page: "2007 Copa América squads", section: "Brazil" },
  { key: "copa", year: 2011, page: "2011 Copa América squads", section: "Uruguay" },
  { key: "copa", year: 2015, page: "2015 Copa América squads", section: "Chile" },
  { key: "copa", year: 2016, page: "Copa América Centenario squads", section: "Chile" },
  { key: "copa", year: 2019, page: "2019 Copa América squads", section: "Brazil" },
  { key: "copa", year: 2021, page: "2021 Copa América squads", section: "Argentina" },
  { key: "copa", year: 2024, page: "2024 Copa América squads", section: "Argentina" },
  { key: "afcon", year: 1996, page: "1996 African Cup of Nations squads", section: "South Africa" },
  { key: "afcon", year: 1998, page: "1998 African Cup of Nations squads", section: "Egypt" },
  { key: "afcon", year: 2000, page: "2000 African Cup of Nations squads", section: "Cameroon" },
  { key: "afcon", year: 2002, page: "2002 African Cup of Nations squads", section: "Cameroon" },
  { key: "afcon", year: 2004, page: "2004 African Cup of Nations squads", section: "Tunisia" },
  { key: "afcon", year: 2006, page: "2006 Africa Cup of Nations squads", section: "Egypt" },
  { key: "afcon", year: 2008, page: "2008 Africa Cup of Nations squads", section: "Egypt" },
  { key: "afcon", year: 2010, page: "2010 Africa Cup of Nations squads", section: "Egypt" },
  { key: "afcon", year: 2012, page: "2012 Africa Cup of Nations squads", section: "Zambia" },
  { key: "afcon", year: 2013, page: "2013 Africa Cup of Nations squads", section: "Nigeria" },
  { key: "afcon", year: 2015, page: "2015 Africa Cup of Nations squads", section: "Ivory Coast" },
  { key: "afcon", year: 2017, page: "2017 Africa Cup of Nations squads", section: "Cameroon" },
  { key: "afcon", year: 2019, page: "2019 Africa Cup of Nations squads", section: "Algeria" },
  { key: "afcon", year: 2022, page: "2021 Africa Cup of Nations squads", section: "Senegal" },
  { key: "afcon", year: 2024, page: "2023 Africa Cup of Nations squads", section: "Ivory Coast" },
  { key: "afcon", year: 2026, page: "2025 Africa Cup of Nations squads", section: null, event: "2025 Africa Cup of Nations" },
];

// Mevki: Wikidata P413 değerleri bu dört ana mevkiye P279* ile bağlanır.
export const POSITIONS = {
  gk: "Q201330",   // kaleci
  df: "Q336286",   // defans
  mf: "Q193592",   // orta saha
  fw: "Q280658",   // forvet
};
