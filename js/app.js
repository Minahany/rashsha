/* =========================================================
   رشّة — تطبيق الصفحة
   ========================================================= */

(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const STORE = { lang: "rashsha.lang", theme: "rashsha.theme", plants: "rashsha.plants" };

  const state = {
    lang: "ar",
    step: 1,
    setup: { plantId: null, potId: "m", soilId: "loam", placeId: "indoor", cityIndex: 0 },
    lastPlan: null,
    forecastCache: new Map(),
    view: "home",
    photoBusy: false
  };

  /* ---------------- helpers ---------------- */

  const t = (key, params) => {
    let s = (I18N[state.lang] && I18N[state.lang][key]) ?? I18N.ar[key] ?? key;
    if (Array.isArray(s)) return s;
    if (params) {
      Object.keys(params).forEach((k) => {
        s = s.replace(new RegExp("\\{" + k + "\\}", "g"), params[k]);
      });
    }
    return s;
  };

  const label = (obj) => (state.lang === "ar" ? obj.ar : obj.en);
  const plantById = (id) => PLANTS.find((p) => p.id === id) || PLANTS[0];
  const potById = (id) => POTS.find((p) => p.id === id) || POTS[1];
  const soilById = (id) => SOILS.find((s) => s.id === id) || SOILS[0];
  const placeById = (id) => PLACES.find((p) => p.id === id) || PLACES[0];
  const cityAt = (i) => CITIES[i] || CITIES[0];
  const unit = (n, one, many) => (n === 1 ? one : many);

  const icon = (id, cls = "ico") => `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;

  function el(tag, cls, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = html;
    return n;
  }

  const dayMonth = (date) => `${date.getDate()}/${date.getMonth() + 1}`;
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

  function dateLabel(date) {
    const months = state.lang === "ar"
      ? ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"]
      : ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `${date.getDate()} ${months[date.getMonth()]}`;
  }

  function toast(msg) {
    let box = $(".toast");
    if (!box) { box = el("div", "toast"); document.body.appendChild(box); }
    box.textContent = msg;
    box.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => box.classList.remove("show"), 2400);
  }

  /* ---------------- language & theme ---------------- */

  function applyLanguage(lang, persist = true) {
    state.lang = lang;
    const dict = I18N[lang];
    document.documentElement.lang = lang;
    document.documentElement.dir = dict.dir;
    if (persist) localStorage.setItem(STORE.lang, lang);

    $$("[data-i18n]").forEach((node) => {
      const val = dict[node.dataset.i18n];
      if (val === undefined) return;
      if (typeof val === "string" && val.includes("<br>")) node.innerHTML = val;
      else node.textContent = val;
    });

    $("#langLabel").textContent = lang === "ar" ? "EN" : "عربي";
    $("#langBtn").setAttribute("aria-label", dict.langSwitch);
    $("#themeBtn").setAttribute("aria-label", themeLabel());

    buildPlants();
    buildPots();
    buildSoils();
    buildPlaces();
    buildCities();
    buildSavingsSelects();
    redrawPhoto();
    if (state.lastPlan) renderResults(state.lastPlan);
    renderGarden();
    updateNavCount();
    if (state.view === "savings") runSavings();
  }

  const themeLabel = () =>
    document.documentElement.dataset.theme === "dark" ? t("themeLight") : t("themeDark");

  function applyTheme(theme, persist = true) {
    document.documentElement.dataset.theme = theme;
    $("#themeIco").innerHTML = `<use href="#${theme === "dark" ? "i-sun" : "i-moon"}"/>`;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#0c0d0e" : "#111315");
    if (persist) localStorage.setItem(STORE.theme, theme);
    $("#themeBtn").setAttribute("aria-label", themeLabel());
  }

  /* ---------------- routing ---------------- */

  const ROUTES = ["home", "plan", "garden", "savings", "how"];

  function route() {
    const raw = (location.hash || "#/home").replace(/^#\/?/, "");
    const [path, query] = raw.split("?");
    const view = ROUTES.includes(path) ? path : "home";
    state.view = view;
    $$(".view").forEach((v) => { v.hidden = v.dataset.view !== view; });
    $$(".nav-links a, .tabbar a").forEach((a) => a.classList.toggle("is-active", a.dataset.nav === view));
    window.scrollTo(0, 0);
    requestAnimationFrame(observeReveals);
    if (view === "home") loadHero();
    if (view === "garden") renderGarden();
    if (view === "savings") { buildSavingsSelects(); runSavings(); }
    if (view === "plan" && query && query.includes("photo=1")) {
      setStep(1);
      setTimeout(() => $("#photoInput").click(), 250);
    }
  }

  let revealObserver = null;
  function observeReveals() {
    if (!("IntersectionObserver" in window)) { $$(".reveal").forEach((n) => n.classList.add("in")); return; }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) { e.target.classList.add("in"); revealObserver.unobserve(e.target); }
        });
      }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    }
    $$(".reveal:not(.in)").forEach((n) => revealObserver.observe(n));
  }

  /* ---------------- builders ---------------- */

  function buildPlants() {
    const grid = $("#plantGrid");
    if (!grid) return;
    grid.innerHTML = "";
    PLANTS.forEach((p) => {
      const btn = el("button", "plant");
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(state.setup.plantId === p.id));
      btn.dataset.plant = p.id;
      btn.innerHTML = `${icon(p.glyph)}<strong>${label(p)}</strong><small>${state.lang === "ar" ? p.noteAr : p.noteEn}</small>`;
      btn.addEventListener("click", () => selectPlant(p.id));
      grid.appendChild(btn);
    });
  }

  function selectPlant(id) {
    state.setup.plantId = id;
    $$(".plant").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.plant === id)));
    clearError();
  }

  function buildPots() {
    const grid = $("#potGrid");
    if (!grid) return;
    grid.innerHTML = "";
    POTS.forEach((p) => {
      const btn = el("button", "opt");
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(state.setup.potId === p.id));
      btn.innerHTML = `${icon("i-pot")}<strong>${label(p)} · ${p.litres} ${state.lang === "ar" ? "لتر" : "L"}</strong><small>${state.lang === "ar" ? p.noteAr : p.noteEn}</small>`;
      btn.addEventListener("click", () => {
        state.setup.potId = p.id;
        $$(".opt", grid).forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      });
      grid.appendChild(btn);
    });
  }

  function buildSoils() {
    const grid = $("#soilGrid");
    if (!grid) return;
    grid.innerHTML = "";
    SOILS.forEach((s) => {
      const btn = el("button", "opt");
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(state.setup.soilId === s.id));
      btn.innerHTML = `${icon("i-soil")}<strong>${label(s)}</strong><small>${state.lang === "ar" ? s.noteAr : s.noteEn}</small>`;
      btn.addEventListener("click", () => {
        state.setup.soilId = s.id;
        $$(".opt", grid).forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      });
      grid.appendChild(btn);
    });
  }

  function buildPlaces() {
    const grid = $("#placeGrid");
    if (!grid) return;
    grid.innerHTML = "";
    PLACES.forEach((p) => {
      const btn = el("button", "opt");
      btn.type = "button";
      btn.setAttribute("aria-pressed", String(state.setup.placeId === p.id));
      btn.innerHTML = `${icon(p.glyph)}<strong>${label(p)}</strong><small>${state.lang === "ar" ? p.noteAr : p.noteEn}</small>`;
      btn.addEventListener("click", () => {
        state.setup.placeId = p.id;
        $$(".opt", grid).forEach((b) => b.setAttribute("aria-pressed", String(b === btn)));
      });
      grid.appendChild(btn);
    });
  }

  function fillSelect(sel, items, getLabel, selectedIndex) {
    if (!sel) return;
    sel.innerHTML = "";
    items.forEach((item, i) => {
      const o = document.createElement("option");
      o.value = String(i);
      o.textContent = getLabel(item);
      if (i === selectedIndex) o.selected = true;
      sel.appendChild(o);
    });
  }

  function buildCities() {
    fillSelect($("#citySelect"), CITIES, label, state.setup.cityIndex);
  }

  function buildSavingsSelects() {
    const plantId = state.setup.plantId || "basil";
    const potId = state.setup.plantId ? state.setup.potId : "s";
    fillSelect($("#svPlant"), PLANTS, label, Math.max(0, PLANTS.findIndex((p) => p.id === plantId)));
    fillSelect($("#svPot"), POTS, (p) => `${label(p)} · ${p.litres} ${state.lang === "ar" ? "لتر" : "L"}`, Math.max(0, POTS.findIndex((p) => p.id === potId)));
    fillSelect($("#svSoil"), SOILS, label, Math.max(0, SOILS.findIndex((s) => s.id === state.setup.soilId)));
    fillSelect($("#svPlace"), PLACES, label, Math.max(0, PLACES.findIndex((p) => p.id === state.setup.placeId)));
    fillSelect($("#svCity"), CITIES, label, state.setup.cityIndex);
  }

  /* ---------------- wizard ---------------- */

  function setStep(step) {
    state.step = step;
    $$(".pane").forEach((p) => { p.hidden = Number(p.dataset.pane) !== step; });
    $$(".step").forEach((s) => {
      const n = Number(s.dataset.stepDot);
      s.classList.toggle("is-active", n === step);
      s.classList.toggle("is-done", n < step);
    });
    $("#backBtn").hidden = step === 1;
    $("#nextBtn").hidden = step === 4;
    $("#calcBtn").hidden = step !== 4;
  }

  function validateStep(step) {
    if (step === 1 && !state.setup.plantId) { showError(t("pickPlantFirst")); return false; }
    clearError();
    return true;
  }

  function showError(msg) {
    const box = $("#planError");
    box.hidden = false;
    box.textContent = msg;
  }
  function clearError() {
    const box = $("#planError");
    box.hidden = true;
    box.innerHTML = "";
  }

  /* ---------------- forecast ---------------- */

  async function getForecast(city) {
    const key = `${city.lat},${city.lon}`;
    if (state.forecastCache.has(key)) return state.forecastCache.get(key);
    const res = await Model.fetchForecast(city.lat, city.lon);
    state.forecastCache.set(key, res);
    return res;
  }

  function showManualPicker() {
    const box = $("#planError");
    box.hidden = false;
    box.innerHTML = `
      <strong class="mb">${t("offlineTitle")}</strong>
      <p class="mb">${t("offlineBody")}</p>
      <div class="manual-row">
        ${MANUAL_WEATHER.map((m) => `<button type="button" class="btn btn-ghost" data-manual="${m.id}">${label(m)}</button>`).join("")}
      </div>`;
    $$("[data-manual]", box).forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = MANUAL_WEATHER.find((m) => m.id === btn.dataset.manual);
        runPlan({ mode: "manual", preset });
      });
    });
  }

  /* ---------------- plan ---------------- */

  async function calculate() {
    if (!validateStep(1)) { setStep(1); return; }
    const city = cityAt(state.setup.cityIndex);
    const calcBtn = $("#calcBtn");
    calcBtn.disabled = true;
    clearError();
    try {
      const fc = await getForecast(city);
      const { forecast } = Model.splitSeries(fc.days);
      runPlan({ mode: "live", days: forecast });
    } catch (err) {
      showManualPicker();
    } finally {
      calcBtn.disabled = false;
    }
  }

  function runPlan({ mode, days, preset }) {
    clearError();
    const plant = plantById(state.setup.plantId);
    const pot = potById(state.setup.potId);
    const soil = soilById(state.setup.soilId);
    const place = placeById(state.setup.placeId);
    const city = cityAt(state.setup.cityIndex);
    const series = days || Model.manualDays(preset);
    const plan = Model.buildPlan({ plant, pot, soil, place, lat: city.lat }, series);

    state.lastPlan = {
      mode,
      plantId: plant.id,
      potId: pot.id,
      soilId: soil.id,
      placeId: place.id,
      cityIndex: state.setup.cityIndex,
      plan
    };
    renderResults(state.lastPlan);
    const results = $("#results");
    results.hidden = false;
    results.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderResults(last) {
    const { plan, mode } = last;
    const plant = plantById(last.plantId);
    const pot = potById(last.potId);
    const soil = soilById(last.soilId);
    const place = placeById(last.placeId);
    const city = cityAt(last.cityIndex);

    $("#resTitle").textContent = t("planFor", { plant: label(plant), city: label(city) });
    $("#resSub").textContent = t("planSub", { pot: pot.litres, soil: label(soil), place: label(place) });

    const chip = $("#resMode");
    chip.dataset.mode = mode;
    chip.textContent = mode === "live" ? t("modeLive") : t("modeManual");

    $("#statWater").textContent = Model.fmt(plan.totals.waterL);
    $("#statDays").textContent = String(plan.totals.wateredDays);
    const daysLabel = $("#statDays").parentElement.querySelector(".stat-label");
    if (daysLabel) daysLabel.textContent = plan.totals.wateredDays === 1 ? t("statDayOne") : t("statDays");

    $("#statNext").textContent = plan.nextWater ? dateLabel(plan.nextWater.date) : "—";
    $("#statCap").textContent = `${Model.fmt(plan.capacity)} ${state.lang === "ar" ? "لتر" : "L"}`;

    /* أسبوع بلا سقاية: الحقيقة أولًا، والأرقام تبقى في السطر الصغير */
    const zeroWeek = plan.totals.waterL === 0 || plan.totals.wateredDays === 0;
    const row = $("#statRow");
    if (row) row.classList.toggle("is-zero", zeroWeek);
    const lead = $("#zeroLead");
    if (lead) {
      if (zeroWeek) {
        const rainy = place.id === "outdoor" && plan.days.some((d) => (d.rain || 0) > 0);
        const next = plan.nextWater ? dateLabel(plan.nextWater.date) : t("nextWaterNone");
        lead.innerHTML =
          `<strong>${t("zeroLeadTitle")}</strong>` +
          `<span>${rainy ? t("zeroLeadRain") : t("zeroLeadCool")}</span>` +
          `<span class="zl-next">${t("zeroLeadNext", { d: next })}</span>` +
          `<span class="zl-num">${t("zeroLeadNum", { l: Model.fmt(plan.totals.waterL), n: plan.totals.wateredDays })}</span>`;
        lead.hidden = false;
      } else {
        lead.hidden = true;
        lead.innerHTML = "";
      }
    }

    renderDayStrip(last);
    renderMathTable(last);
    $("#results").hidden = false;
  }

  function renderDayStrip(last) {
    const strip = $("#dayStrip");
    strip.innerHTML = "";
    const names = t("dayNames");
    const { plan } = last;

    plan.days.forEach((d) => {
      const card = el("button", "day" + (d.watered ? " is-water" : ""));
      card.type = "button";
      card.dataset.index = String(d.index);
      const wet = d.rain >= 1 ? "i-rain" : d.rain > 0 ? "i-cloud-sun" : "i-sun";
      const meterCls = d.moisture < 0.35 ? "meter low" : d.moisture > 0.92 ? "meter full" : "meter";
      const verdict = d.watered
        ? `${icon("i-drop")}${t("water", { n: Model.fmt(d.waterL) })}`
        : `${icon("i-check")}${t("noWater")}`;
      card.innerHTML = `
        <div class="day-top">
          <div>
            <div class="day-name">${names[d.date.getDay()]}</div>
            <div class="day-date" dir="ltr">${dayMonth(d.date)}</div>
          </div>
          ${icon(wet)}
        </div>
        <div class="day-temp" dir="ltr"><b>${Math.round(d.tmax)}°</b> / ${Math.round(d.tmin)}°</div>
        <div class="${meterCls}"><i style="width:${Math.round(d.moisture * 100)}%"></i></div>
        <div class="day-verdict">${verdict}</div>
        <div class="day-detail-line">${d.rain > 0 ? t("rainCredit", { n: Model.fmt(d.rain) }) : ""}${d.rain > 0 ? " · " : ""}ET₀ ${Model.fmt(d.et0, 1)} ${state.lang === "ar" ? "مم" : "mm"}</div>`;
      card.addEventListener("click", () => showDayDetail(last, d.index));
      strip.appendChild(card);
    });
  }

  function showDayDetail(last, index) {
    const d = last.plan.days[index];
    const box = $("#dayDetail");
    const names = t("dayNames");
    const rows = [
      [t("ddTemp"), `<bdi dir="ltr">${Math.round(d.tmax)}° / ${Math.round(d.tmin)}°</bdi>`],
      [t("ddRain"), `<bdi dir="ltr">${Model.fmt(d.rain)} ${state.lang === "ar" ? "مم" : "mm"}</bdi>`],
      [t("ddHumidity"), `<bdi dir="ltr">${Math.round(d.rh)}%</bdi>`],
      [t("ddEt0"), `<bdi dir="ltr">${Model.fmt(d.et0, 2)} ${state.lang === "ar" ? "مم" : "mm"}</bdi>`],
      [t("ddDemand"), `<bdi dir="ltr">${Model.fmt(d.demandL, 3)} ${state.lang === "ar" ? "لتر" : "L"}</bdi>`],
      [t("ddRainCredit"), `<bdi dir="ltr">${Model.fmt(d.rainL, 3)} ${state.lang === "ar" ? "لتر" : "L"}</bdi>`],
      [t("ddDepletion"), `<bdi dir="ltr">${Model.fmt(d.depletionBefore, 3)} ${state.lang === "ar" ? "لتر" : "L"}</bdi>`],
      [t("ddDecision"), d.watered ? t("ddWater", { n: Model.fmt(d.waterL, 2) }) : t("ddSkip")]
    ];

    box.innerHTML = `
      <div class="dd-head">
        <h3>${t("dayDetailTitle", { day: `${names[d.date.getDay()]} ${dayMonth(d.date)}` })}</h3>
        <button class="dd-close" type="button" aria-label="${t("ddClose")}">${icon("i-x")}</button>
      </div>
      <dl class="dd-grid">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
      <p class="dd-formula"><code>${t("ddFormula")}</code></p>`;
    box.hidden = false;
    $(".dd-close", box).addEventListener("click", () => { box.hidden = true; });
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function renderMathTable(last) {
    const table = $("#mathTable");
    const heads = t("tableHeaders");
    const names = t("dayNames");
    const { plan } = last;
    const rows = plan.days.map((d) => `
      <tr>
        <td>${names[d.date.getDay()]} <bdi dir="ltr">${dayMonth(d.date)}</bdi></td>
        <td dir="ltr">${Math.round(d.tmax)}° / ${Math.round(d.tmin)}°</td>
        <td dir="ltr">${Model.fmt(d.rain)}</td>
        <td dir="ltr">${Math.round(d.rh)}%</td>
        <td dir="ltr">${Model.fmt(d.et0, 2)}</td>
        <td dir="ltr">${Model.fmt(d.demandL, 3)}</td>
        <td dir="ltr">${Model.fmt(d.depletionBefore, 3)}</td>
        <td class="${d.watered ? "is-water" : ""}">${d.watered ? `${t("waterShort")} ${Model.fmt(d.waterL, 2)}` : t("skipShort")}</td>
      </tr>`).join("");

    table.innerHTML = `
      <thead><tr>${heads.map((h) => `<th>${h}</th>`).join("")}</tr></thead>
      <tbody>${rows}</tbody>
      <tfoot>
        <tr><th colspan="8" class="math-foot">
          ${t("plantFactor")} ${plantById(last.plantId).kc} ·
          ${t("placeFactor")} ${placeById(last.placeId).factor} ·
          ${t("potArea")} ${Math.round(plan.geo.areaM2 * 10000)} ${state.lang === "ar" ? "سم²" : "cm²"} ·
          ${t("capacity")} ${Model.fmt(plan.capacity)} ${state.lang === "ar" ? "لتر" : "L"}
        </th></tr>
      </tfoot>`;
  }

  /* ---------------- photo identification ---------------- */

  async function downscale(file, maxSide = 900, quality = 0.82) {
    const dataUrl = await new Promise((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(fr.result);
      fr.onerror = () => rej(new Error("read failed"));
      fr.readAsDataURL(file);
    });
    const img = await new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error("decode failed"));
      im.src = dataUrl;
    });
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    canvas.getContext("2d").drawImage(img, 0, 0, w, h);
    const out = canvas.toDataURL("image/jpeg", quality);
    return { dataUrl: out, base64: out.split(",")[1] };
  }

  function photoState(html, remember) {
    if (remember) state.lastPhoto = { html, kind: remember };
    const box = $("#photoState");
    box.hidden = false;
    box.innerHTML = html;
  }

  /* زرّان دائمًا في طريق مسدود: صورة أخرى، أو القائمة */
  function photoActionsHtml() {
    return `<div class="ph-actions">
      <button class="btn btn-primary" type="button" data-ph-list="1">${t("photoPickList")}</button>
      <button class="btn btn-ghost" type="button" data-ph-retry="1">${t("photoRetry")}</button>
    </div>`;
  }

  function bindPhotoActions() {
    $$("[data-ph-list]").forEach((b) =>
      b.addEventListener("click", () => {
        const grid = $("#plantGrid");
        if (!grid) return;
        grid.scrollIntoView({ behavior: "smooth", block: "center" });
        const first = grid.querySelector("[data-plant]");
        if (first) first.focus({ preventScroll: true });
      })
    );
    $$("[data-ph-retry]").forEach((b) =>
      b.addEventListener("click", () => {
        resetPhotoState();
        $("#photoInput").click();
      })
    );
  }

  function resetPhotoState() {
    const box = $("#photoState");
    box.hidden = true;
    box.innerHTML = "";
    state.photoBusy = false;
    state.lastPhoto = null;
  }

  /* يعيد رسم نتيجة الصورة بعد تغيير اللغة */
  function redrawPhoto() {
    const last = state.lastPhoto;
    if (!last) return;
    if (last.kind === "fail") {
      photoState(`
        <div class="ph-card ph-fail">
          ${last.preview ? `<img class="ph-thumb" src="${last.preview}" alt="">` : ""}
          <div class="ph-body">
            <strong>${t("photoFailTitle")}</strong>
            <p>${t("photoFailBody")}</p>
            ${photoActionsHtml()}
          </div>
        </div>`);
      bindPhotoActions();
    } else if (last.kind === "low") {
      photoState(`
        <div class="ph-card">
          <img class="ph-thumb" src="${last.preview}" alt="">
          <div class="ph-body">
            <strong>${t("photoLowTitle")}</strong>
            <p>${t("photoLowBody")}</p>
            ${photoActionsHtml()}
          </div>
        </div>`);
      bindPhotoActions();
    } else if (last.kind === "sure") {
      const plant = plantById(last.plantId);
      photoState(`
        <div class="ph-card">
          <img class="ph-thumb" src="${last.preview}" alt="">
          <div class="ph-body">
            <strong>${t("photoSureTitle", { plant: label(plant) })}</strong>
            <p class="ph-conf">${t("photoConfidence", { n: confWord(last.band) })}${last.reason ? " — " + escapeHtml(last.reason) : ""}</p>
            <div class="ph-actions">
              <button class="btn btn-primary" type="button" data-ph-yes="${plant.id}">${t("photoSureYes")}</button>
              <button class="btn btn-ghost" type="button" data-ph-no="1">${t("photoSureNo")}</button>
            </div>
          </div>
        </div>`);
      $("[data-ph-yes]").addEventListener("click", (e) => { selectPlant(e.currentTarget.dataset.phYes); setStep(2); resetPhotoState(); });
      $("[data-ph-no]").addEventListener("click", resetPhotoState);
    }
  }

  async function handlePhoto(file) {
    if (!file || state.photoBusy) return;
    state.photoBusy = true;
    let preview = "";
    try {
      const { dataUrl, base64 } = await downscale(file);
      preview = dataUrl;
      photoState(`
        <div class="ph-card">
          <img class="ph-thumb" src="${preview}" alt="">
          <div class="ph-body"><span class="spinner" aria-hidden="true"></span><span>${t("photoAnalyzing")}</span></div>
        </div>`);

      const res = await fetch(PHOTO_ROUTE, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: base64, mimeType: "image/jpeg", lang: state.lang })
      });
      if (!res.ok) throw new Error("http " + res.status);
      const data = await res.json();
      const match = matchPlant(data);
      const confident = data.status === "identified" && match && data.confidence_band !== "low";

      if (!confident) {
        state.lastPhoto = { kind: "low", preview };
        photoState(`
          <div class="ph-card">
            <img class="ph-thumb" src="${preview}" alt="">
            <div class="ph-body">
              <strong>${t("photoLowTitle")}</strong>
              <p>${t("photoLowBody")}</p>
              ${photoActionsHtml()}
            </div>
          </div>`);
        bindPhotoActions();
        state.photoBusy = false;
        return;
      }

      state.lastPhoto = { kind: "sure", preview, plantId: match.id, band: data.confidence_band, reason: data.confidence_reason };
      photoState(`
        <div class="ph-card">
          <img class="ph-thumb" src="${preview}" alt="">
          <div class="ph-body">
            <strong>${t("photoSureTitle", { plant: label(match) })}</strong>
            <p class="ph-conf">${t("photoConfidence", { n: confWord(data.confidence_band) })}${data.confidence_reason ? " — " + escapeHtml(data.confidence_reason) : ""}</p>
            <div class="ph-actions">
              <button class="btn btn-primary" type="button" data-ph-yes="${match.id}">${t("photoSureYes")}</button>
              <button class="btn btn-ghost" type="button" data-ph-no="1">${t("photoSureNo")}</button>
            </div>
          </div>
        </div>`);
      $("[data-ph-yes]").addEventListener("click", (e) => {
        selectPlant(e.currentTarget.dataset.phYes);
        setStep(2);
        resetPhotoState();
      });
      $("[data-ph-no]").addEventListener("click", resetPhotoState);
    } catch (err) {
      state.lastPhoto = { kind: "fail", preview };
      photoState(`
        <div class="ph-card ph-fail">
          ${preview ? `<img class="ph-thumb" src="${preview}" alt="">` : ""}
          <div class="ph-body">
            <strong>${t("photoFailTitle")}</strong>
            <p>${t("photoFailBody")}</p>
            ${photoActionsHtml()}
          </div>
        </div>`);
      bindPhotoActions();
    } finally {
      state.photoBusy = false;
    }
  }

  function confWord(band) {
    if (state.lang === "ar") return band === "high" ? "عالية" : band === "medium" ? "متوسطة" : "منخفضة";
    return band === "high" ? "high" : band === "medium" ? "medium" : "low";
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function matchPlant(data) {
    const raw = String(data.plant || data.name || "").toLowerCase().trim();
    if (!raw) return null;
    return (
      PLANTS.find((p) => p.id === raw) ||
      PLANTS.find((p) => p.en.toLowerCase() === raw) ||
      PLANTS.find((p) => p.ar === raw) ||
      PLANTS.find((p) => raw.includes(p.en.toLowerCase()) || p.en.toLowerCase().includes(raw)) ||
      null
    );
  }

  /* ---------------- savings (28 days) ---------------- */

  async function runSavings() {
    const out = $("#savingsOut");
    const errBox = $("#svError");
    if (!out) return;
    const setup = {
      plantId: PLANTS[Number($("#svPlant").value)]?.id || PLANTS[0].id,
      potId: POTS[Number($("#svPot").value)]?.id || POTS[1].id,
      soilId: SOILS[Number($("#svSoil").value)]?.id || SOILS[0].id,
      placeId: PLACES[Number($("#svPlace").value)]?.id || PLACES[0].id,
      cityIndex: Number($("#svCity").value) || 0
    };
    const plant = plantById(setup.plantId);
    const pot = potById(setup.potId);
    const soil = soilById(setup.soilId);
    const place = placeById(setup.placeId);
    const city = cityAt(setup.cityIndex);

    errBox.hidden = true;
    try {
      const fc = await getForecast(city);
      const { past } = Model.splitSeries(fc.days);
      if (past.length < 7) throw new Error("not enough history");
      const plan = Model.buildPlan({ plant, pot, soil, place, lat: city.lat }, past);
      const buckets = Model.weeklyBuckets(plan);

      $("#svBaseline").textContent = Model.fmt(plan.totals.baselineL);
      $("#svPlan").textContent = Model.fmt(plan.totals.waterL);
      $("#svSaved").textContent = Model.fmt(plan.totals.savedL);
      $("#svPct").textContent = Model.pct(plan.totals.savedPct);

      renderChart(buckets);

      const hundred = $("#svHundred");
      const isHundred = plan.totals.savedPct >= 99;
      if (hundred) {
        hundred.hidden = !isHundred;
        if (isHundred) hundred.textContent = t("svHundred");
      }
      const small = $("#svSmall");
      if (small) {
        const isSmall = !isHundred && plan.totals.savedPct < 10;
        small.hidden = !isSmall;
        if (isSmall) small.textContent = t("svSmall");
      }
      out.hidden = false;
    } catch (err) {
      out.hidden = true;
      errBox.hidden = false;
      errBox.textContent = t("offlineTitle") + " — " + t("offlineBody");
    }
  }

  function renderChart(buckets) {
    const box = $("#svChart");
    box.innerHTML = "";
    const max = Math.max(0.001, ...buckets.flatMap((b) => [b.baselineL, b.waterL]));
    buckets.forEach((b, i) => {
      const g = el("div", "chart-week");
      const hA = Math.max(3, Math.round((b.baselineL / max) * 100));
      const hB = Math.max(3, Math.round((b.waterL / max) * 100));
      g.innerHTML = `
        <div class="cw-bars">
          <div class="cw-bar cw-a" style="height:${hA}%" title="${Model.fmt(b.baselineL)} L"></div>
          <div class="cw-bar cw-b" style="height:${hB}%" title="${Model.fmt(b.waterL)} L"></div>
        </div>
        <div class="cw-labels">
          <span>${Model.fmt(b.baselineL)}</span>
          <span>${Model.fmt(b.waterL)}</span>
        </div>
        <div class="cw-week">${t("weekLabel", { n: i + 1 })}</div>`;
      box.appendChild(g);
    });
  }

  /* ---------------- garden ---------------- */

  function readGarden() {
    try {
      const raw = localStorage.getItem(STORE.plants);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }

  function writeGarden(list) {
    try { localStorage.setItem(STORE.plants, JSON.stringify(list)); } catch { /* ignore */ }
  }

  function saveCurrentPlant() {
    if (!state.lastPlan) return;
    const last = state.lastPlan;
    const city = cityAt(last.cityIndex);
    const list = readGarden();
    list.unshift({
      id: "p" + Date.now().toString(36),
      plantId: last.plantId,
      potId: last.potId,
      soilId: last.soilId,
      placeId: last.placeId,
      city: { ar: city.ar, en: city.en, lat: city.lat, lon: city.lon },
      mode: last.mode,
      createdAt: new Date().toISOString(),
      lastWateredAt: null,
      totals: {
        waterL: last.plan.totals.waterL,
        savedL: last.plan.totals.savedL,
        savedPct: last.plan.totals.savedPct,
        wateredDays: last.plan.totals.wateredDays
      },
      nextWater: last.plan.nextWater
        ? { date: last.plan.nextWater.date.toISOString(), litres: last.plan.nextWater.litres }
        : null
    });
    writeGarden(list.slice(0, 40));
    renderGarden();
    updateNavCount();
    toast(t("saved"));
  }

  function missedWatering(item) {
    if (!item.nextWater) return false;
    const due = new Date(item.nextWater.date);
    const today = startOfDay(new Date());
    if (due > today) return false;
    if (!item.lastWateredAt) return true;
    return new Date(item.lastWateredAt) < due;
  }

  function renderGarden() {
    const grid = $("#gardenGrid");
    const empty = $("#gardenEmpty");
    if (!grid) return;
    const list = readGarden();
    grid.innerHTML = "";
    empty.hidden = list.length > 0;

    list.forEach((item) => {
      const plant = plantById(item.plantId);
      const pot = potById(item.potId);
      const soil = soilById(item.soilId);
      const place = placeById(item.placeId);
      const cityName = state.lang === "ar" ? item.city.ar : item.city.en;
      const card = el("article", "plant-card");
      const next = item.nextWater ? new Date(item.nextWater.date) : null;
      const nextTxt = next
        ? `${dateLabel(next)} · ${Model.fmt(item.nextWater.litres)} ${state.lang === "ar" ? "لتر" : "L"}`
        : t("nextWaterNone");
      const lastTxt = item.lastWateredAt ? dateLabel(new Date(item.lastWateredAt)) : t("neverWatered");

      card.innerHTML = `
        <div class="pc-head">
          <div class="pc-glyph">${icon(plant.glyph)}</div>
          <div class="pc-title">
            <strong>${label(plant)}</strong>
            <small>${cityName} · ${pot.litres} ${state.lang === "ar" ? "لتر" : "L"} · ${label(place)}</small>
          </div>
          <button class="pc-del" type="button" aria-label="${t("deleted")}">${icon("i-trash")}</button>
        </div>
        ${missedWatering(item) ? `<div class="pc-missed">${icon("i-alert")}<span><b>${t("missedTitle")}</b> — ${t("missedBody", { d: dateLabel(next) })}</span></div>` : ""}
        <div class="pc-rows">
          <div class="pc-row"><span>${t("statWater")}</span><b>${Model.fmt(item.totals.waterL)} ${state.lang === "ar" ? "لتر" : "L"}</b></div>
          <div class="pc-row"><span>${t("lastWatered")}</span><b>${lastTxt}</b></div>
          <div class="pc-row"><span>${state.lang === "ar" ? "التربة" : "Soil"}</span><b>${label(soil)}</b></div>
        </div>
        <div class="pc-next">${icon("i-drop")}<span>${nextTxt}</span></div>
        <div class="pc-actions">
          <button class="btn btn-ghost btn-sm" type="button" data-water="${item.id}">${icon("i-check")}<span>${t("markWatered")}</span></button>
          <span class="mode-chip" data-mode="${item.mode}">${item.mode === "live" ? t("modeLive") : t("modeManual")}</span>
        </div>`;

      $(".pc-del", card).addEventListener("click", () => {
        if (!window.confirm(t("confirmDelete", { plant: label(plant) }))) return;
        writeGarden(readGarden().filter((p) => p.id !== item.id));
        renderGarden();
        updateNavCount();
        toast(t("deleted"));
      });

      $("[data-water]", card).addEventListener("click", () => {
        const all = readGarden().map((p) =>
          p.id === item.id ? { ...p, lastWateredAt: new Date().toISOString() } : p
        );
        writeGarden(all);
        renderGarden();
        toast(t("wateredToast"));
      });

      grid.appendChild(card);
    });
  }

  function updateNavCount() {
    const n = readGarden().length;
    const chip = $("#navCount");
    if (!chip) return;
    chip.textContent = String(n);
    chip.hidden = n === 0;
  }

  /* ---------------- home hero ---------------- */

  let heroLoaded = false;

  async function loadHero() {
    if (heroLoaded) return;
    const city = CITIES[0];
    const chip = $("#homeMode");
    $("#homeCity").textContent = label(city);
    try {
      const fc = await getForecast(city);
      const { forecast } = Model.splitSeries(fc.days);
      heroLoaded = true;
      renderRibbon(forecast);
      const plan = Model.buildPlan(
        { plant: plantById("monstera"), pot: potById("m"), soil: soilById("loam"), place: placeById("indoor"), lat: city.lat },
        forecast
      );
      $("#homeSave").textContent = Model.fmt(plan.totals.baselineL);
      chip.dataset.mode = "live";
      chip.textContent = t("modeLive");
      renderRibbon(forecast, plan.days);
      const note = $(".hc-note");
      if (note) {
        const perDay = Model.fmt(plan.totals.meanDemand * 1000);
        const next = plan.nextWater ? dateLabel(plan.nextWater.date) : null;
        note.textContent = state.lang === "ar"
          ? `مثال: مونستيرا في أصيص 5 لتر داخل البيت، ${label(city)}. تحتاج ${perDay} مل في اليوم، ${next ? `والسقاية القادمة نحو ${next}` : "ولا تحتاج سقاية هذا الأسبوع"}.`
          : `Example: monstera in a 5 L pot, indoors, ${label(city)}. It takes ${perDay} ml a day; ${next ? `next watering around ${next}` : "no watering needed this week"}.`;
      }
    } catch (err) {
      const days = Model.manualDays(MANUAL_WEATHER[1]);
      const plan = Model.buildPlan(
        { plant: plantById("monstera"), pot: potById("m"), soil: soilById("loam"), place: placeById("indoor"), lat: city.lat },
        days
      );
      renderRibbon(days, plan.days);
      $("#homeSave").textContent = Model.fmt(plan.totals.baselineL);
      chip.dataset.mode = "manual";
      chip.textContent = t("modeManual");
    }
  }

  function renderRibbon(days, planDays) {
    const box = $("#homeRibbon");
    box.innerHTML = "";
    const names = t("dayNames");
    const needs = planDays ? planDays.map((d) => d.demandL) : days.map(() => 1);
    const max = Math.max(0.0001, ...needs);
    days.forEach((d, i) => {
      const need = needs[i] || 0;
      const col = el("div", "rb-col" + (d.rain >= 1 ? " is-rain" : d.tmax >= 32 ? " is-hot" : ""));
      const h = Math.round(16 + (need / max) * 74);
      col.innerHTML = `
        <span class="rb-val" dir="ltr">${Math.round(need * 1000)}</span>
        <div class="rb-bar" style="height:${h}%"></div>
        <span class="rb-day">${names[d.date.getDay()]}</span>
        <span class="rb-temp" dir="ltr">${Math.round(d.tmax)}°</span>`;
      box.appendChild(col);
    });
  }

  /* ---------------- wiring ---------------- */

  function init() {
    const savedLang = localStorage.getItem(STORE.lang);
    const savedTheme = localStorage.getItem(STORE.theme);
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(savedTheme || (prefersDark ? "dark" : "light"), false);
    applyLanguage(savedLang === "en" ? "en" : "ar", false);

    $("#langBtn").addEventListener("click", () => {
      applyLanguage(state.lang === "ar" ? "en" : "ar");
      heroLoaded = false;
      loadHero();
    });
    $("#themeBtn").addEventListener("click", () => {
      applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    });

    $("#nextBtn").addEventListener("click", () => {
      if (!validateStep(state.step)) return;
      if (state.step < 4) setStep(state.step + 1);
    });
    $("#backBtn").addEventListener("click", () => { if (state.step > 1) setStep(state.step - 1); });
    $("#calcBtn").addEventListener("click", calculate);
    $("#saveBtn").addEventListener("click", saveCurrentPlant);
    $("#restartBtn").addEventListener("click", () => {
      $("#results").hidden = true;
      state.lastPlan = null;
      setStep(1);
      $("#wizard").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    $("#citySelect").addEventListener("change", (e) => { state.setup.cityIndex = Number(e.target.value); });

    $("#photoBtn").addEventListener("click", () => $("#photoInput").click());
    $("#photoInput").addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = "";
      if (f) handlePhoto(f);
    });

    ["svPlant", "svPot", "svSoil", "svPlace", "svCity"].forEach((id) => {
      const n = $("#" + id);
      if (n) n.addEventListener("change", runSavings);
    });

    window.addEventListener("hashchange", route);
    window.addEventListener("scroll", () => {
      $("#nav").classList.toggle("scrolled", window.scrollY > 8);
    }, { passive: true });

    setStep(1);
    route();
    updateNavCount();
    renderGarden();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
