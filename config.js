// ============================================================
// K-Maç yapılandırması
// Oyuncu verisi Wikidata'dan çekilir (js/wikidata.js).
// Buradakiler yalnızca referans tabloları: kulüp listesi,
// şampiyonluk tabloları ve turnuva kazananları.
// Hepsi düzenlenebilir — kulüp eklerseniz veriyi yenileyin.
// ============================================================

const LEAGUES = {
  en: "Premier League",
  es: "La Liga",
  it: "Serie A",
  de: "Bundesliga",
  fr: "Ligue 1",
  tr: "Süper Lig",
};

// key → { ad, lig, Wikidata'da arama terimi }
// QID'ler elle yazılmaz; isimden otomatik çözülür ve doğrulanır.
const CLUBS = {
  mu:  { name: "Manchester United", league: "en", search: "Manchester United F.C." },
  liv: { name: "Liverpool",         league: "en", search: "Liverpool F.C." },
  ars: { name: "Arsenal",           league: "en", search: "Arsenal F.C." },
  che: { name: "Chelsea",           league: "en", search: "Chelsea F.C." },
  mc:  { name: "Manchester City",   league: "en", search: "Manchester City F.C." },
  tot: { name: "Tottenham",         league: "en", search: "Tottenham Hotspur F.C." },
  lei: { name: "Leicester City",    league: "en", search: "Leicester City F.C." },
  rm:  { name: "Real Madrid",       league: "es", search: "Real Madrid CF" },
  fcb: { name: "Barcelona",         league: "es", search: "FC Barcelona" },
  atm: { name: "Atlético Madrid",   league: "es", search: "Atlético Madrid" },
  sev: { name: "Sevilla",           league: "es", search: "Sevilla FC" },
  vcf: { name: "Valencia",          league: "es", search: "Valencia CF" },
  juv: { name: "Juventus",          league: "it", search: "Juventus FC" },
  mil: { name: "Milan",             league: "it", search: "AC Milan" },
  int: { name: "Inter",             league: "it", search: "Inter Milan" },
  nap: { name: "Napoli",            league: "it", search: "SSC Napoli" },
  rom: { name: "Roma",              league: "it", search: "AS Roma" },
  laz: { name: "Lazio",             league: "it", search: "SS Lazio" },
  bay: { name: "Bayern Münih",      league: "de", search: "FC Bayern Munich" },
  bvb: { name: "Borussia Dortmund", league: "de", search: "Borussia Dortmund" },
  lev: { name: "Bayer Leverkusen",  league: "de", search: "Bayer 04 Leverkusen" },
  wob: { name: "Wolfsburg",         league: "de", search: "VfL Wolfsburg" },
  stu: { name: "Stuttgart",         league: "de", search: "VfB Stuttgart" },
  wer: { name: "Werder Bremen",     league: "de", search: "SV Werder Bremen" },
  psg: { name: "PSG",               league: "fr", search: "Paris Saint-Germain F.C." },
  mon: { name: "Monaco",            league: "fr", search: "AS Monaco FC" },
  lyon:{ name: "Lyon",              league: "fr", search: "Olympique Lyonnais" },
  mar: { name: "Marsilya",          league: "fr", search: "Olympique de Marseille" },
  lil: { name: "Lille",             league: "fr", search: "Lille OSC" },
  gs:  { name: "Galatasaray",       league: "tr", search: "Galatasaray S.K. football" },
  fb:  { name: "Fenerbahçe",        league: "tr", search: "Fenerbahçe S.K. football" },
  bjk: { name: "Beşiktaş",          league: "tr", search: "Beşiktaş J.K. football" },
  ts:  { name: "Trabzonspor",       league: "tr", search: "Trabzonspor" },
  bas: { name: "Başakşehir",        league: "tr", search: "İstanbul Başakşehir F.K." },
  bur: { name: "Bursaspor",         league: "tr", search: "Bursaspor" },
};

// Lig şampiyonları — sezon bitiş yılı → kulüp anahtarı.
// Yalnızca CLUBS içinde olan kulüpler listelenir (diğer yıllar atlanır).
const CHAMPIONS = {
  en: {1996:"mu",1997:"mu",1998:"ars",1999:"mu",2000:"mu",2001:"mu",2002:"ars",2003:"mu",2004:"ars",2005:"che",2006:"che",2007:"mu",2008:"mu",2009:"mu",2010:"che",2011:"mu",2012:"mc",2013:"mu",2014:"mc",2015:"che",2016:"lei",2017:"che",2018:"mc",2019:"mc",2020:"liv",2021:"mc",2022:"mc",2023:"mc",2024:"mc",2025:"liv"},
  es: {1996:"atm",1997:"rm",1998:"fcb",1999:"fcb",2001:"rm",2002:"vcf",2003:"rm",2004:"vcf",2005:"fcb",2006:"fcb",2007:"rm",2008:"rm",2009:"fcb",2010:"fcb",2011:"fcb",2012:"rm",2013:"fcb",2014:"atm",2015:"fcb",2016:"fcb",2017:"rm",2018:"fcb",2019:"fcb",2020:"rm",2021:"atm",2022:"rm",2023:"fcb",2024:"rm",2025:"fcb"},
  it: {1996:"mil",1997:"juv",1998:"juv",1999:"mil",2000:"laz",2001:"rom",2002:"juv",2003:"juv",2004:"mil",2006:"int",2007:"int",2008:"int",2009:"int",2010:"int",2011:"mil",2012:"juv",2013:"juv",2014:"juv",2015:"juv",2016:"juv",2017:"juv",2018:"juv",2019:"juv",2020:"juv",2021:"int",2022:"mil",2023:"nap",2024:"int",2025:"nap"},
  de: {1996:"bvb",1997:"bay",1999:"bay",2000:"bay",2001:"bay",2002:"bvb",2003:"bay",2004:"wer",2005:"bay",2006:"bay",2007:"stu",2008:"bay",2009:"wob",2010:"bay",2011:"bvb",2012:"bvb",2013:"bay",2014:"bay",2015:"bay",2016:"bay",2017:"bay",2018:"bay",2019:"bay",2020:"bay",2021:"bay",2022:"bay",2023:"bay",2024:"lev",2025:"bay"},
  fr: {1997:"mon",2000:"mon",2002:"lyon",2003:"lyon",2004:"lyon",2005:"lyon",2006:"lyon",2007:"lyon",2008:"lyon",2010:"mar",2011:"lil",2013:"psg",2014:"psg",2015:"psg",2016:"psg",2017:"mon",2018:"psg",2019:"psg",2020:"psg",2021:"lil",2022:"psg",2023:"psg",2024:"psg",2025:"psg"},
  tr: {1996:"fb",1997:"gs",1998:"gs",1999:"gs",2000:"gs",2001:"fb",2002:"gs",2003:"bjk",2004:"fb",2005:"fb",2006:"gs",2007:"fb",2008:"gs",2009:"bjk",2010:"bur",2011:"fb",2012:"gs",2013:"gs",2014:"fb",2015:"gs",2016:"bjk",2017:"bjk",2018:"gs",2019:"gs",2020:"bas",2021:"bjk",2022:"ts",2023:"gs",2024:"gs",2025:"gs"},
};

// Avrupa kupaları — sezon bitiş yılı → kazanan kulüp anahtarı
// (CLUBS dışındaki kazananlar atlanmıştır)
const EURO_CUPS = {
  ucl:  {1996:"juv",1997:"bvb",1998:"rm",1999:"mu",2000:"rm",2001:"bay",2002:"rm",2003:"mil",2005:"liv",2006:"fcb",2007:"mil",2008:"mu",2009:"fcb",2010:"int",2011:"fcb",2012:"che",2013:"bay",2014:"rm",2015:"fcb",2016:"rm",2017:"rm",2018:"rm",2019:"liv",2020:"bay",2021:"che",2022:"rm",2023:"mc",2024:"rm",2025:"psg"},
  uel:  {1996:"bay",1998:"int",2000:"gs",2001:"liv",2004:"vcf",2006:"sev",2007:"sev",2010:"atm",2012:"atm",2013:"che",2014:"sev",2015:"sev",2016:"sev",2017:"mu",2018:"atm",2019:"che",2020:"sev",2023:"sev",2025:"tot"},
  uecl: {2022:"rom",2025:"che"},
};

// Uluslararası turnuvalar: arama terimi + kazanan ülkenin Wikidata QID'i
// (Ülke QID'leri evrensel ve sabittir)
const INTL = [
  { key:"wc",   year:1998, search:"1998 FIFA World Cup", winner:"Q142" },  // Fransa
  { key:"wc",   year:2002, search:"2002 FIFA World Cup", winner:"Q155" },  // Brezilya
  { key:"wc",   year:2006, search:"2006 FIFA World Cup", winner:"Q38"  },  // İtalya
  { key:"wc",   year:2010, search:"2010 FIFA World Cup", winner:"Q29"  },  // İspanya
  { key:"wc",   year:2014, search:"2014 FIFA World Cup", winner:"Q183" },  // Almanya
  { key:"wc",   year:2018, search:"2018 FIFA World Cup", winner:"Q142" },
  { key:"wc",   year:2022, search:"2022 FIFA World Cup", winner:"Q414" },  // Arjantin
  { key:"euro", year:1996, search:"UEFA Euro 1996", winner:"Q183" },
  { key:"euro", year:2000, search:"UEFA Euro 2000", winner:"Q142" },
  { key:"euro", year:2004, search:"UEFA Euro 2004", winner:"Q41"  },       // Yunanistan
  { key:"euro", year:2008, search:"UEFA Euro 2008", winner:"Q29"  },
  { key:"euro", year:2012, search:"UEFA Euro 2012", winner:"Q29"  },
  { key:"euro", year:2016, search:"UEFA Euro 2016", winner:"Q45"  },       // Portekiz
  { key:"euro", year:2021, search:"UEFA Euro 2020", winner:"Q38"  },
  { key:"euro", year:2024, search:"UEFA Euro 2024", winner:"Q29"  },
];

// Kupa etiketleri
const TROPHY_LABELS = {
  ucl:  { long: "Şampiyonlar Ligi kazandı",   short: "UCL şampiyonu" },
  uel:  { long: "UEFA Avrupa Ligi kazandı",   short: "UEL şampiyonu" },
  uecl: { long: "Konferans Ligi kazandı",     short: "UECL şampiyonu" },
  wc:   { long: "Dünya Kupası kazandı",       short: "Dünya Kupası" },
  euro: { long: "EURO şampiyonu oldu",        short: "EURO şampiyonu" },
  c_en: { long: "Premier League şampiyonluğu yaşadı", short: "PL şampiyonu" },
  c_es: { long: "La Liga şampiyonluğu yaşadı",        short: "La Liga şampiyonu" },
  c_it: { long: "Serie A şampiyonluğu yaşadı",        short: "Serie A şampiyonu" },
  c_de: { long: "Bundesliga şampiyonluğu yaşadı",     short: "Bundesliga şampiyonu" },
  c_fr: { long: "Ligue 1 şampiyonluğu yaşadı",        short: "Ligue 1 şampiyonu" },
  c_tr: { long: "Süper Lig şampiyonluğu yaşadı",      short: "Süper Lig şampiyonu" },
};

// Oyun ayarları
const SETTINGS = {
  minAnswersPerCell: 3,   // "imkânsız kare" eşiği: her karede en az bu kadar geçerli cevap
  minYear: 1992,          // bu yıldan önce biten kariyer dönemleri alınmaz
  minNatCount: 25,        // milliyet ekseni adayı olabilmek için gereken oyuncu sayısı
  maxGenAttempts: 3000,   // rastgele kriter üretme deneme sınırı
};
