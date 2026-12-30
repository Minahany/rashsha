/* بيانات النبتة والأصيص والتربة والمدن — كل شيء في مكان واحد */

const PLANTS = [
  { id: "cactus",      ar: "صبار",          en: "Cactus",        kc: 0.28, glyph: "i-p-cactus",    noteAr: "يتحمّل العطش، وزيادة المياه تضرّه", noteEn: "Very drought tolerant, hates wet feet" },
  { id: "succulent",   ar: "سوكولنت",       en: "Succulent",     kc: 0.36, glyph: "i-p-succulent", noteAr: "يخزّن المياه في أوراقه",          noteEn: "Stores water in its leaves" },
  { id: "pothos",      ar: "بوتس",          en: "Pothos",        kc: 0.75, glyph: "i-p-foliage",   noteAr: "يتحمّل الإهمال نسبيًا",            noteEn: "Forgiving, but likes a drink" },
  { id: "monstera",    ar: "مونستيرا",      en: "Monstera",      kc: 0.82, glyph: "i-p-foliage",   noteAr: "أوراق كبيرة، وتبخّر أعلى",          noteEn: "Big leaves, higher evaporation" },
  { id: "mint",        ar: "نعناع",         en: "Mint",          kc: 0.95, glyph: "i-p-herb",      noteAr: "يحتاج مياهًا بانتظام",              noteEn: "Wants a steady supply" },
  { id: "basil",       ar: "ريحان",         en: "Basil",         kc: 1.0,  glyph: "i-p-herb",      noteAr: "يتأثر سريعًا بالعطش",           noteEn: "Wilts fast when dry" },
  { id: "rosemary",    ar: "روزماري",       en: "Rosemary",      kc: 0.55, glyph: "i-p-herb",      noteAr: "متوسط، ويحتاج تصريفًا جيدًا",        noteEn: "Moderate, needs drainage" },
  { id: "lavender",    ar: "لافندر",        en: "Lavender",      kc: 0.5,  glyph: "i-p-herb",      noteAr: "يتحمّل الجفاف",                  noteEn: "Handles dry spells well" },
  { id: "tomato",      ar: "طماطم كرزية",   en: "Cherry tomato", kc: 1.08, glyph: "i-p-fruit",     noteAr: "الأعلى استهلاكًا في القائمة",        noteEn: "The thirstiest on the list" },
  { id: "chilli",      ar: "فلفل حار",      en: "Chilli",        kc: 1.0,  glyph: "i-p-fruit",     noteAr: "مياه بانتظام دون إغراق",        noteEn: "Steady water, never soaked" },
  { id: "rose",        ar: "ورد",           en: "Rose",          kc: 1.0,  glyph: "i-p-flower",    noteAr: "يحتاج مياهًا في موسم التزهير",     noteEn: "Thirsty while flowering" },
  { id: "jasmine",     ar: "ياسمين",        en: "Jasmine",       kc: 0.9,  glyph: "i-p-flower",    noteAr: "شمس كاملة ومياه معتدلة",         noteEn: "Full sun, moderate water" }
];

const POTS = [
  { id: "s",  litres: 2,  ar: "صغير",  en: "Small",  noteAr: "2 لتر · نبات مكتب",  noteEn: "2 L · desk plant" },
  { id: "m",  litres: 5,  ar: "متوسط", en: "Medium", noteAr: "5 لتر · الأكثر شيوعًا", noteEn: "5 L · the usual" },
  { id: "l",  litres: 12, ar: "كبير",  en: "Large",  noteAr: "12 لتر · شرفة",     noteEn: "12 L · balcony" },
  { id: "xl", litres: 25, ar: "ضخم",   en: "Extra large", noteAr: "25 لتر · تراس", noteEn: "25 L · terrace" }
];

const SOILS = [
  { id: "loam",    awc: 0.18, ar: "تربة متوازنة", en: "Loam",        noteAr: "18% مياه متاحة", noteEn: "18% available water" },
  { id: "clay",    awc: 0.24, ar: "تربة طينية",   en: "Clay",        noteAr: "24% · تحتفظ أكثر", noteEn: "24% · holds the most" },
  { id: "sandy",   awc: 0.10, ar: "تربة رملية",   en: "Sandy",       noteAr: "10% · تنفد سريعًا", noteEn: "10% · drains fast" },
  { id: "cactus",  awc: 0.07, ar: "خلطة صبار",    en: "Cactus mix",  noteAr: "7% · تصريف عالي", noteEn: "7% · sharp drainage" }
];

const PLACES = [
  { id: "indoor",  factor: 0.65, ar: "داخل البيت",  en: "Indoors",  glyph: "i-indoor",  noteAr: "شمس غير مباشرة، بلا رياح", noteEn: "Indirect sun, no wind" },
  { id: "outdoor", factor: 1.0,  ar: "خارج البيت",        en: "Outdoors", glyph: "i-outdoor", noteAr: "شمس ورياح وهواء بارد",       noteEn: "Sun, wind and cool air" }
];

const CITIES = [
  { ar: "القاهرة",     en: "Cairo",      lat: 30.0444, lon: 31.2357 },
  { ar: "الجيزة",      en: "Giza",       lat: 30.0131, lon: 31.2089 },
  { ar: "الإسكندرية",  en: "Alexandria", lat: 31.2001, lon: 29.9187 },
  { ar: "المنصورة",    en: "Mansoura",   lat: 31.0409, lon: 31.3785 },
  { ar: "طنطا",        en: "Tanta",      lat: 30.7865, lon: 31.0004 },
  { ar: "بورسعيد",     en: "Port Said",  lat: 31.2653, lon: 32.3019 },
  { ar: "الأقصر",      en: "Luxor",      lat: 25.6872, lon: 32.6396 },
  { ar: "أسوان",       en: "Aswan",      lat: 24.0889, lon: 32.8998 },
  { ar: "الغردقة",     en: "Hurghada",   lat: 27.2579, lon: 33.8116 },
  { ar: "شرم الشيخ",   en: "Sharm El-Sheikh", lat: 27.9158, lon: 34.3300 },
  { ar: "الرياض",      en: "Riyadh",     lat: 24.7136, lon: 46.6753 },
  { ar: "جدة",         en: "Jeddah",     lat: 21.4858, lon: 39.1925 },
  { ar: "دبي",         en: "Dubai",      lat: 25.2048, lon: 55.2708 },
  { ar: "الدوحة",      en: "Doha",       lat: 25.2854, lon: 51.5310 },
  { ar: "الكويت",      en: "Kuwait City", lat: 29.3759, lon: 47.9774 },
  { ar: "عمّان",       en: "Amman",      lat: 31.9539, lon: 35.9106 },
  { ar: "بيروت",       en: "Beirut",     lat: 33.8938, lon: 35.5018 },
  { ar: "بغداد",       en: "Baghdad",    lat: 33.3152, lon: 44.3661 },
  { ar: "الدار البيضاء", en: "Casablanca", lat: 33.5731, lon: -7.5898 },
  { ar: "تونس",        en: "Tunis",      lat: 36.8065, lon: 10.1815 },
  { ar: "إستانبول",    en: "Istanbul",   lat: 41.0082, lon: 28.9784 },
  { ar: "لندن",        en: "London",     lat: 51.5074, lon: -0.1278 },
  { ar: "برلين",       en: "Berlin",     lat: 52.5200, lon: 13.4050 },
  { ar: "باريس",       en: "Paris",      lat: 48.8566, lon: 2.3522 },
  { ar: "نيويورك",     en: "New York",   lat: 40.7128, lon: -74.0060 },
  { ar: "تورونتو",     en: "Toronto",    lat: 43.6532, lon: -79.3832 }
];

/* حالات الوضع اليدوي إذا لم تكن التوقعات متاحة */
const MANUAL_WEATHER = [
  { id: "hot",  tmax: 34, tmin: 22, rh: 35, rain: 0, ar: "حار وناشف", en: "Hot and dry" },
  { id: "mild", tmax: 25, tmin: 15, rh: 55, rain: 0, ar: "معتدل",     en: "Mild" },
  { id: "rain", tmax: 20, tmin: 14, rh: 82, rain: 6, ar: "مطر",       en: "Rainy" }
];

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
/* 28 يوم فاتوا (للوفّر) + 7 أيام جاية (للخطة) في نفس النداء */
const FORECAST_PARAMS =
  "daily=temperature_2m_max,temperature_2m_min,precipitation_sum,relative_humidity_2m_mean&past_days=28&forecast_days=7&timezone=auto";

/* مسار التعرّف على النبتة من صورة: عامل Cloudflare منشور ومستقل.
   POST { image, mimeType } → { status, plant, confidence_band, confidence_reason }
   إذا لم تكن الخدمة متاحة أو لم تكن متأكدة، يعود الكود إلى القائمة. */
const PHOTO_ROUTE = "https://rashsha-ai.minahany.workers.dev/api/identify";

/* افتراضات النموذج — ظاهرة للمستخدم */
const MODEL = {
  mad: 0.5,          // نسبة الاستنزاف المسموح بها من السعة
  rainEff: 0.8,      // المطر الفعّال من المسجّل
  humidityK: 0.006,  // تأثير الرطوبة على البخر
  humidityMin: 0.75,
  humidityMax: 1.30
};
