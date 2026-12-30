/* =========================================================
   النموذج: من توقعات الطقس لخطة سقاية باللتر
   كل الدوال نقية (بتاخد مدخلات وبترجّع نتيجة) عشان تقدر تتحقق منها
   ========================================================= */

const Model = (() => {
  const RAD = Math.PI / 180;

  /* اليوم في السنة — 1..366 */
  function dayOfYear(date) {
    const start = Date.UTC(date.getFullYear(), 0, 0);
    const now = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    return Math.round((now - start) / 86400000);
  }

  /* الإشعاع الشمسي خارج الغلاف الجوي — Ra (MJ/m²/day)
     FAO-56, Chapter 3, eq. 21–25 */
  function extraterrestrialRadiation(latDeg, doy) {
    const G = 0.0820;
    const dr = 1 + 0.033 * Math.cos((2 * Math.PI * doy) / 365);
    const delta = 0.409 * Math.sin((2 * Math.PI * doy) / 365 - 1.39);
    const phi = latDeg * RAD;
    const x = Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(delta)));
    const ws = Math.acos(x);
    return (
      (24 * 60 / Math.PI) * G * dr *
      (ws * Math.sin(phi) * Math.sin(delta) + Math.cos(phi) * Math.cos(delta) * Math.sin(ws))
    );
  }

  /* البخر المرجعي ET₀ بمعادلة Hargreaves (mm/day)
     Ra بيتحوّل من MJ/m²/day لمكافئ مياه (× 0.408) قبل ما يدخل المعادلة */
  function et0Hargreaves(tmax, tmin, latDeg, doy) {
    const tmean = (tmax + tmin) / 2;
    const range = Math.max(1, tmax - tmin);
    const RaMm = extraterrestrialRadiation(latDeg, doy) * 0.408;
    const v = 0.0023 * (tmean + 17.8) * Math.sqrt(range) * RaMm;
    return Math.max(0, v);
  }

  /* هندسة الأصيص: V = π r² h مع h = 2r  →  r = (V / 2π)^(1/3) */
  function potGeometry(litres) {
    const volumeM3 = litres / 1000;
    const radiusM = Math.cbrt(volumeM3 / (2 * Math.PI));
    const areaM2 = Math.PI * radiusM * radiusM;
    return { radiusCm: radiusM * 100, areaM2, diameterCm: radiusM * 200 };
  }

  /* الرطوبة العالية بتقلل البخر، والمنخفضة بتزوده */
  function humidityFactor(rh) {
    const f = 1 - (rh - 50) * MODEL.humidityK;
    return Math.min(MODEL.humidityMax, Math.max(MODEL.humidityMin, f));
  }

  /**
   * بناء الخطة.
   * @param {{plant:object, pot:object, soil:object, place:object, lat:number}} setup
   * @param {Array<{date:Date, tmax:number, tmin:number, rain:number, rh:number}>} days
   */
  function buildPlan(setup, days) {
    const { plant, pot, soil, place, lat } = setup;
    const geo = potGeometry(pot.litres);
    const capacity = pot.litres * soil.awc;      // لتر متاحة في التربة
    const madLevel = capacity * MODEL.mad;       // مستوى التدخل

    let deficit = 0;                              // افتراض: الأصيص بيبدأ مليان
    const out = [];
    let totalWater = 0;
    let baseline = 0;

    days.forEach((d, i) => {
      const doy = dayOfYear(d.date);
      const et0 = et0Hargreaves(d.tmax, d.tmin, lat, doy);
      const hf = humidityFactor(d.rh);
      const etcMm = et0 * plant.kc * place.factor * hf;
      const demandL = etcMm * geo.areaM2;                       // مم × م² = لتر
      const rainL = place.id === "outdoor" ? d.rain * MODEL.rainEff * geo.areaM2 : 0;

      deficit = Math.max(0, deficit + demandL - rainL);
      const depletionBefore = deficit;

      let waterL = 0;
      let watered = false;
      if (deficit >= madLevel) {
        waterL = deficit;
        deficit = 0;
        watered = true;
        totalWater += waterL;
      }
      baseline += demandL;

      out.push({
        index: i,
        date: d.date,
        tmax: d.tmax,
        tmin: d.tmin,
        rain: d.rain,
        rh: d.rh,
        et0,
        humidityFactor: hf,
        etcMm,
        demandL,
        rainL,
        depletionBefore,
        waterL,
        watered,
        moisture: capacity > 0 ? Math.max(0, Math.min(1, (capacity - deficit) / capacity)) : 0
      });
    });

    /* امتى السقاية الجاية؟ بنكمل بنفس متوسط الاستهلاك، من غير مطر */
    const meanDemand = out.reduce((s, d) => s + d.demandL, 0) / Math.max(1, out.length);
    let nextWater = null;
    if (deficit < madLevel && meanDemand > 0) {
      let d2 = deficit;
      const lastDate = days.length ? days[days.length - 1].date : new Date();
      for (let k = 1; k <= 60; k++) {
        d2 += meanDemand;
        if (d2 >= madLevel) {
          const nd = new Date(lastDate.getTime() + k * 86400000);
          nextWater = { date: nd, litres: d2, daysAhead: k + days.length };
          break;
        }
      }
    }

    const savedL = Math.max(0, baseline - totalWater);
    return {
      days: out,
      geo,
      capacity,
      madLevel,
      totals: {
        waterL: totalWater,
        baselineL: baseline,
        savedL,
        savedPct: baseline > 0 ? (savedL / baseline) * 100 : 0,
        wateredDays: out.filter((d) => d.watered).length,
        meanDemand
      },
      nextWater
    };
  }

  /* ---------- جلب التوقعات ---------- */

  function forecastUrl(lat, lon) {
    return `${FORECAST_URL}?latitude=${lat}&longitude=${lon}&${FORECAST_PARAMS}`;
  }

  function toDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  async function fetchForecast(lat, lon, timeoutMs = 9000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(forecastUrl(lat, lon), { signal: ctrl.signal, cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      const d = data.daily;
      if (!d || !Array.isArray(d.time) || !d.time.length) throw new Error("empty forecast");
      const days = d.time.map((iso, i) => ({
        date: toDate(iso),
        tmax: num(d.temperature_2m_max[i]),
        tmin: num(d.temperature_2m_min[i]),
        rain: num(d.precipitation_sum[i]),
        rh: num(d.relative_humidity_2m_mean[i], 55)
      }));
      return { days, timezone: data.timezone || null };
    } finally {
      clearTimeout(timer);
    }
  }

  /* تقسيم السلسلة: الـ28 يوم اللي فاتوا والـ7 الجايين */
  function splitSeries(days, today = new Date()) {
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const past = [];
    const forecast = [];
    days.forEach((d) => {
      const t = new Date(d.date.getFullYear(), d.date.getMonth(), d.date.getDate()).getTime();
      if (t < start) past.push(d);
      else if (t < start + 7 * 86400000) forecast.push(d);
    });
    return { past, forecast };
  }

  /* أربع مجموعات أسبوعية من خطة 28 يوم */
  function weeklyBuckets(plan) {
    const out = [];
    for (let i = 0; i < plan.days.length; i += 7) {
      const chunk = plan.days.slice(i, i + 7);
      out.push({
        start: chunk[0].date,
        end: chunk[chunk.length - 1].date,
        waterL: chunk.reduce((s, d) => s + d.waterL, 0),
        baselineL: chunk.reduce((s, d) => s + d.demandL, 0),
        rainL: chunk.reduce((s, d) => s + d.rainL, 0)
      });
    }
    return out;
  }

  function num(v, fallback = 0) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  /* ---------- الوضع اليدوي ---------- */

  function manualDays(preset, count = 7, from = new Date()) {
    const base = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    return Array.from({ length: count }, (_, i) => {
      const date = new Date(base.getTime() + i * 86400000);
      const rain = preset.rain > 0 ? (i % 3 === 0 ? preset.rain : 0) : 0;
      const wobble = [0, -1, 1, 0, 1, -1, 0][i % 7];
      return {
        date,
        tmax: preset.tmax + wobble,
        tmin: preset.tmin + wobble,
        rain,
        rh: Math.min(96, Math.max(15, preset.rh + wobble * 3))
      };
    });
  }

  /* ---------- تنسيق الأرقام ---------- */

  function fmt(n, digits) {
    if (!Number.isFinite(n)) return "—";
    const d = digits === undefined ? (Math.abs(n) < 1 ? 2 : Math.abs(n) < 10 ? 1 : 0) : digits;
    return n.toFixed(d).replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
  }

  function pct(n) {
    return Number.isFinite(n) ? Math.round(n) + "%" : "—";
  }

  return {
    dayOfYear,
    extraterrestrialRadiation,
    et0Hargreaves,
    potGeometry,
    humidityFactor,
    buildPlan,
    fetchForecast,
    forecastUrl,
    manualDays,
    splitSeries,
    weeklyBuckets,
    fmt,
    pct
  };
})();
