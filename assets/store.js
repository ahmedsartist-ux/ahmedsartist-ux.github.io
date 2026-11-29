"use strict";
// AS Store on the web: reads catalog.json (the programs) and shop.json (prices and payment methods, published
// from AS Control) and shows the list and each program's page. Everything from the files goes in as text.
(() => {
  const WA = "201019752501";
  // Inside the AS Store app for Windows the page gets `window.asstore` and installs programs itself.
  const native = window.asstore || null;
  const SITE = native ? "https://ahmedsartist-ux.github.io/" : "";
  const asset = (p) => (/^https:\/\//.test(p) ? p : SITE + p);
  const state = { catalog: null, shop: null, platform: "all", os: native ? "windows" : detectOS(), arch: null, installed: {}, phase: {} };
  const $ = (s, el = document) => el.querySelector(s);

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : String(v));
    }
    for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) el.append(k instanceof Node ? k : String(k));
    return el;
  }

  function detectOS() {
    const ua = navigator.userAgent || "";
    const p = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "";
    if (/android/i.test(ua)) return "android";
    if (/iphone|ipad|ipod/i.test(ua) || (/Mac/.test(p) && navigator.maxTouchPoints > 1)) return "ios";
    if (/mac/i.test(p) || /Macintosh/.test(ua)) return "mac";
    if (/win/i.test(p) || /Windows/.test(ua)) return "windows";
    return "other";
  }

  // Apple Silicon or Intel, from the graphics chip the browser reports. A guess: both downloads stay visible.
  function macArch() {
    try {
      const gl = document.createElement("canvas").getContext("webgl");
      const ext = gl && gl.getExtension("WEBGL_debug_renderer_info");
      const r = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
      if (/Apple M\d|Apple GPU/i.test(r)) return "arm64";
      if (/Intel|AMD|Radeon|NVIDIA/i.test(r)) return "x86_64";
    } catch (_) { /* no WebGL: no guess */ }
    return null;
  }

  const safeId = (s) => /^[a-z0-9][a-z0-9-]{1,39}$/.test(s || "");
  const waLink = (text) => "https://wa.me/" + WA + "?text=" + encodeURIComponent(text);
  const platformsOf = (a) => Object.keys(a.platforms || {});
  const matches = (a, f) => f === "all" || (f === "phone" ? platformsOf(a).some((p) => ["android", "ios", "web"].includes(p)) : platformsOf(a).includes(f));

  function plansFor(id) {
    const s = state.shop;
    if (!s || !s.plans) return [];
    return (s.plans[id] && s.plans[id].length ? s.plans[id] : s.plans["*"]) || [];
  }

  const PLAT = { mac: "ماك", windows: "ويندوز", android: "أندرويد", ios: "آيفون", web: "أي موبايل" };
  function chips(a) {
    return h("div", { class: "chips" }, platformsOf(a).map((p) => {
      const v = a.platforms[p];
      const soon = v && v.status === "soon";
      return h("span", { class: "chip" + (soon ? "" : " on"), text: PLAT[p] + (soon ? " قريب" : "") });
    }));
  }

  // ---- Home

  function renderHero() {
    const box = $("#hero-actions"), note = $("#hero-note");
    box.textContent = ""; note.textContent = "";
    const store = state.catalog.store && state.catalog.store.mac;
    if (native) {
      const ups = state.catalog.apps.filter((a) => winBuild(a) && state.installed[a.id] && newer(winBuild(a).version, state.installed[a.id].version));
      box.append(h("a", { class: "btn btn-primary", href: "#catalog", text: "شوف البرامج" }));
      if (ups.length) box.append(h("button", { type: "button", class: "btn btn-plain", text: `حدّث الكل (${ups.length})`, onclick: () => ups.reduce((p, a) => p.then(() => install(a)), Promise.resolve()) }));
      note.textContent = "البرامج بتتثبّت وتتحدّث من هنا. التفعيل بيتطلب من جوّه كل برنامج.";
    } else if (state.os === "mac" && store) {
      box.append(h("a", { class: "btn btn-primary", href: store.downloads[0].url },
        h("img", { src: "icons/as-store.png", alt: "" }),
        h("span", { class: "stack" }, "نزّل AS Store للماك", h("small", { text: "ثبّت كل البرامج وحدّثها من مكان واحد" }))));
      box.append(h("a", { class: "btn btn-plain", href: "#catalog", text: "شوف البرامج" }));
      note.textContent = "أول مرة بس: لو الماك قال إنه مش عارف المطوّر، افتح الإعدادات ← الخصوصية والأمان ← «افتح على أي حال».";
    } else if (state.os === "windows" && winStore()) {
      box.append(h("a", { class: "btn btn-primary", href: winStore().downloads[0].url },
        h("img", { src: "icons/as-store.png", alt: "" }),
        h("span", { class: "stack" }, "نزّل AS Store للويندوز", h("small", { text: "ثبّت البرامج وحدّثها من مكان واحد" }))));
      box.append(h("a", { class: "btn btn-plain", href: "#catalog", text: "شوف البرامج" }));
      note.textContent = "فك الضغط (كليك يمين ← Extract All) وافتح AS Store.exe. لو ظهرت رسالة Windows protected your PC ← More info ← Run anyway.";
    } else {
      box.append(h("a", { class: "btn btn-primary", href: "#catalog", text: "شوف البرامج" }));
      box.append(h("a", { class: "btn btn-wa", href: waLink("أهلاً، عايز أسأل عن برامجك"), target: "_blank", rel: "noopener", text: "اسأل على واتساب" }));
      if (state.os === "windows") note.textContent = "نسخ الويندوز جاية قريب. اسأل على واتساب عن البرنامج اللي محتاجه.";
    }
  }

  function renderWall() {
    const wall = $("#wall");
    wall.textContent = "";
    const rots = [-7, 4, -3, 6, 3, -5, 7, -2, -6, 2, 5, -4, 6, -3, 4, -6, 3];
    state.catalog.apps.slice(0, 16).forEach((a, i) => {
      wall.append(h("a", { href: "#/app/" + a.id, style: `--rot:${rots[i % rots.length]}deg;--dy:${(i % 3) * 3}px;--i:${i}`, "aria-label": a.name },
        h("img", { src: asset(a.icon), alt: "", width: 128, height: 128, loading: i < 8 ? "eager" : "lazy" }),
        h("span", { class: "tip", text: a.name })));
    });
    if (!sessionStorageGet("dropped")) { wall.classList.add("drop"); sessionStorageSet("dropped", "1"); }
  }

  function sessionStorageGet(k) { try { return sessionStorage.getItem(k); } catch (_) { return null; } }
  function sessionStorageSet(k, v) { try { sessionStorage.setItem(k, v); } catch (_) { /* private mode */ } }

  function renderCatalog() {
    const root = $("#catalog");
    root.textContent = "";
    let shown = 0;
    for (const c of state.catalog.categories) {
      const apps = state.catalog.apps.filter((a) => a.category === c.id && matches(a, state.platform));
      if (!apps.length) continue;
      shown += apps.length;
      root.append(h("section", { class: "cat", "aria-labelledby": "c-" + c.id },
        h("h2", { id: "c-" + c.id, text: c.name }),
        h("ul", { class: "apps" }, apps.map(appRow))));
    }
    if (!shown) root.append(h("p", { class: "empty-filter", text: state.platform === "windows"
      ? "نسخ الويندوز بتتجهز دلوقتي. ابعتلي على واتساب اسم البرنامج اللي محتاجه وهبلّغك أول ما ينزل."
      : "مفيش برامج هنا لسه." }));
  }

  function appRow(a) {
    const plans = plansFor(a.id);
    return h("li", { class: "app-row" },
      h("a", { href: "#/app/" + a.id },
        h("img", { src: asset(a.icon), alt: "", width: 72, height: 72, loading: "lazy" }),
        h("div", {}, h("h3", { text: a.name }), h("p", { text: a.tagline }), chips(a)),
        native ? actionButton(a) : plans.length ? h("span", { class: "price", text: "من " + plans[0].price }) : null));
  }

  // ---- Installing (Windows app only)

  const winStore = () => {
    const w = state.catalog && state.catalog.store && state.catalog.store.windows;
    return w && Array.isArray(w.downloads) && w.downloads.length ? w : null;
  };
  const winBuild = (a) => (a.platforms.windows && Array.isArray(a.platforms.windows.downloads) && a.platforms.windows.downloads.length ? a.platforms.windows : null);
  const newer = (x, y) => {
    const a = String(x).split(".").map(Number), b = String(y).split(".").map(Number);
    for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d > 0; }
    return false;
  };

  function actionButton(a) {
    const box = h("span", { class: "act", "data-act": a.id });
    fillAction(box, a);
    return box;
  }

  function fillAction(box, a) {
    box.textContent = "";
    const ph = state.phase[a.id];
    const stop = (fn) => (e) => { e.preventDefault(); e.stopPropagation(); fn(); };
    if (ph && ph.kind === "downloading") { box.append(h("progress", { max: 1, value: ph.p || 0, "aria-label": "بيتحمّل" })); return; }
    if (ph && ph.kind === "installing") { box.append(h("span", { class: "chip", text: "بيتثبّت…" })); return; }
    const b = winBuild(a), have = state.installed[a.id];
    if (b && have) {
      if (newer(b.version, have.version)) box.append(h("button", { type: "button", class: "pill on", text: "تحديث", onclick: stop(() => install(a)) }));
      else box.append(h("button", { type: "button", class: "pill", text: "فتح", onclick: stop(() => native.open(a.id)) }));
    } else if (b) {
      box.append(h("button", { type: "button", class: "pill on", text: ph && ph.kind === "failed" ? "جرّب تاني" : "تثبيت", onclick: stop(() => install(a)) }));
    } else if (a.platforms.windows) {
      box.append(h("span", { class: "chip", text: "قريب" }));
    } else {
      box.append(h("span", { class: "chip", text: a.platforms.mac ? "للماك" : "للموبايل" }));
    }
    if (ph && ph.kind === "failed") box.append(h("span", { class: "err", text: ph.message }));
  }

  function refreshAction(id) {
    const a = state.catalog.apps.find((x) => x.id === id);
    document.querySelectorAll(`[data-act="${CSS.escape(id)}"]`).forEach((el) => fillAction(el, a));
  }

  async function install(a) {
    state.phase[a.id] = { kind: "downloading", p: 0 };
    refreshAction(a.id);
    const r = await native.install(a.id);
    state.phase[a.id] = r && r.ok ? undefined : { kind: "failed", message: (r && r.message) || "التثبيت ما نجحش." };
    state.installed = await native.installed();
    refreshAction(a.id);
  }

  // ---- Program page

  function renderApp(id) {
    const a = state.catalog.apps.find((x) => x.id === id);
    const view = $("#view-app");
    view.textContent = "";
    if (!a) { location.hash = "#/"; return; }
    document.title = a.name + " — AS Store";

    const head = h("div", { class: "app-head" },
      h("img", { src: asset(a.icon), alt: "", width: 120, height: 120 }),
      h("div", {}, h("h1", { text: a.name }), h("p", { text: a.tagline }), chips(a), native ? actionButton(a) : null));

    const main = h("div", {});
    if (a.shots && a.shots.length) {
      const strip = h("div", { class: "shots" + (a.shots.length === 1 ? " single" : ""), role: "list" });
      a.shots.forEach((s, i) => strip.append(h("button", { type: "button", role: "listitem", "aria-label": `صورة ${i + 1} من ${a.name}`, onclick: () => openShot(s) },
        h("img", { src: asset(s), alt: `${a.name} — صورة ${i + 1}`, loading: "lazy" }))));
      main.append(strip);
    } else {
      main.append(h("div", { class: "noshot" }, h("img", { src: asset(a.icon), alt: "" })));
    }
    main.append(h("p", { class: "about", text: a.about }));
    main.append(h("h2", { class: "sec", text: "بيعمل إيه" }));
    main.append(h("ul", { class: "features" }, a.features.map((f) => h("li", { text: f }))));
    const macSteps = () => {
      if (!a.platforms.mac || native) return;
      main.append(h("h2", { class: "sec", text: "التثبيت على الماك" }));
      main.append(h("ol", { class: "install" },
        h("li", {}, h("span", {}, h("b", { text: "الأسهل: من AS Store. " }), "بيختار النسخة المناسبة لجهازك ويثبّتها ويحدّثها لوحده، من غير رسايل تحذير.")),
        h("li", {}, h("span", {}, h("b", { text: "أو نزّل الملف وافتحه. " }), "هيطلع البرنامج، اسحبه لفولدر Applications.")),
        h("li", {}, h("span", {}, h("b", { text: "أول مرة: " }), "لو الماك قال إنه مش عارف المطوّر، افتح الإعدادات ← الخصوصية والأمان ← «افتح على أي حال».")),
        h("li", {}, h("span", {}, h("b", { text: "فعّل: " }), "اكتب اسمك ورقمك جوّه البرنامج ودوس «اطلب التفعيل على واتساب». أول ما يتفعّل بيفتح لوحده."))));
    };
    const winSteps = () => {
      const w = winBuild(a);
      if (!w) return;
      main.append(h("h2", { class: "sec", text: "التثبيت على الويندوز" }));
      main.append(h("ol", { class: "install" }, native ? [
        h("li", {}, h("span", {}, h("b", { text: "ثبّته من هنا: " }), "دوس «تثبيت» فوق، وهيتعمل له اختصار في قايمة Start وعلى سطح المكتب.")),
      ] : [
        h("li", {}, h("span", {}, h("b", { text: "الأسهل: من AS Store للويندوز. " }), "بيثبّت البرنامج ويعمل له اختصار في قايمة Start وعلى سطح المكتب، ويحدّثه لوحده.")),
        h("li", {}, h("span", {}, h("b", { text: "أو نزّل الملف " }), "وفك الضغط (كليك يمين ← Extract All)، وافتح " + w.exe + " من الفولدر.")),
        h("li", {}, h("span", {}, h("b", { text: "أول مرة: " }), "لو ظهرت رسالة Windows protected your PC، دوس More info ← Run anyway.")),
      ], h("li", {}, h("span", {}, h("b", { text: "فعّل: " }), "اكتب اسمك ورقمك جوّه البرنامج ودوس «اطلب التفعيل على واتساب». أول ما يتفعّل بيفتح لوحده."))));
    };
    (state.os === "windows" ? [winSteps, macSteps] : [macSteps, winSteps]).forEach((f) => f());

    const side = h("aside", {}, getPanel(a), pricePanel(a));
    view.append(h("a", { class: "back", href: "#/" }, "كل البرامج"), head, h("div", { class: "app-grid" }, main, side));
  }

  function getPanel(a) {
    const p = h("div", { class: "panel" }, h("h2", { text: "نزّل" }));
    const mac = a.platforms.mac;
    const macPart = () => {
      if (!mac) return;
      const arch = state.arch;
      const sorted = [...mac.downloads].sort((x, y) => (y.arch === arch) - (x.arch === arch));
      if (state.os === "mac") {
        p.append(h("a", { class: "btn btn-primary", href: "asstore://app/" + a.id },
          h("img", { src: "icons/as-store.png", alt: "" }),
          h("span", { class: "stack" }, "افتح في AS Store", h("small", { text: "لو AS Store متثبّت عندك" }))));
      }
      sorted.forEach((d, i) => p.append(h("a", { class: "btn btn-plain", href: d.url },
        h("span", { class: "stack" }, "ماك — " + d.label, h("small", { text: (i === 0 && arch && d.arch === arch) ? "مناسبة لجهازك" : d.file })))));
      p.append(h("p", { class: "hint", text: "مش عارف نوع جهازك؟ من قايمة التفاحة ← About This Mac: لو مكتوب Chip يبقى Apple Silicon، ولو Processor يبقى Intel. الماك الإصدار " + mac.minOS + " أو أحدث." }));
    };
    const winPart = () => {
      const w = winBuild(a);
      if (!w) {
        if (a.platforms.windows) p.append(h("p", { class: "hint soon", text: "نسخة الويندوز جاية قريب." }));
        return;
      }
      if (native) return;
      if (state.os === "windows" && winStore()) {
        p.append(h("a", { class: "btn btn-primary", href: winStore().downloads[0].url },
          h("img", { src: "icons/as-store.png", alt: "" }),
          h("span", { class: "stack" }, "نزّل AS Store للويندوز", h("small", { text: "بيثبّت البرنامج ويحدّثه لوحده" }))));
      }
      w.downloads.forEach((d) => p.append(h("a", { class: "btn btn-plain", href: d.url },
        h("span", { class: "stack" }, "ويندوز 10 / 11 — 64 بت", h("small", { text: (state.os === "windows" ? "مناسبة لجهازك — " : "") + d.file })))));
    };
    (state.os === "windows" ? [winPart, macPart] : [macPart, winPart]).forEach((f) => f());
    const web = a.platforms.web;
    if (web && web.url) p.append(h("a", { class: "btn btn-primary", href: web.url, target: "_blank", rel: "noopener" },
      h("span", { class: "stack" }, "افتح على الموبايل", h("small", { text: "من المتصفح، وضيفه للشاشة الرئيسية" }))));
    for (const k of ["android", "ios"]) {
      const v = a.platforms[k];
      if (!v) continue;
      if (v.url) p.append(h("a", { class: "btn btn-plain", href: v.url, text: "نزّل لـ" + PLAT[k] }));
      else if (v.status === "ask") p.append(h("a", { class: "btn btn-plain", href: waLink(`عايز ${a.name} على ${PLAT[k]}`), target: "_blank", rel: "noopener",
        text: `${PLAT[k]}: اطلبه على واتساب` }));
    }
    return p;
  }

  function pricePanel(a) {
    const plans = plansFor(a.id), pays = (state.shop && state.shop.payments) || [];
    const p = h("div", { class: "panel" }, h("h2", { text: "السعر والتفعيل" }));
    if (plans.length) p.append(h("div", { class: "plans" }, plans.map((x) => h("div", { class: "plan" }, h("b", { text: x.name }), h("span", { text: x.price })))));
    else p.append(h("p", { class: "hint", text: "اسأل على واتساب عن السعر والمدد المتاحة." }));
    if (pays.length) {
      p.append(h("ul", { class: "pays" }, pays.map((x) => h("li", {},
        h("div", {}, h("b", { text: x.name }), x.note ? h("div", { class: "hint", text: x.note }) : null),
        h("span", { class: "pv", text: x.value }), copyBtn(x.value)))));
    }
    if (state.shop && state.shop.note) p.append(h("p", { class: "hint", text: state.shop.note }));
    p.append(h("a", { class: "btn btn-wa", href: waLink(`أهلاً، عايز أسأل عن ${a.name}`), target: "_blank", rel: "noopener", style: "margin-top:14px" }, "اسأل على واتساب"));
    p.append(h("p", { class: "hint", text: a.activation === "control"
      ? "طلب التفعيل بيتبعت من جوّه البرنامج نفسه عشان ياخد كود جهازك لوحده."
      : "التفعيل بيتم بعد ما تبعتلي على واتساب." }));
    return p;
  }

  function copyBtn(v) {
    const b = h("button", { type: "button", class: "copy", text: "انسخ" });
    b.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(v); b.textContent = "اتنسخ"; b.dataset.done = "1"; } catch (_) { b.textContent = "انسخ يدوي"; }
      setTimeout(() => { b.textContent = "انسخ"; delete b.dataset.done; }, 1800);
    });
    return b;
  }

  function openShot(src) {
    const d = $("#lightbox");
    $("img", d).src = asset(src);
    if (d.showModal) d.showModal();
  }

  // ---- Routing and filters

  function route() {
    const m = location.hash.match(/^#\/app\/([a-z0-9-]+)$/);
    const home = $("#view-home"), app = $("#view-app");
    if (m && safeId(m[1])) {
      home.hidden = true; app.hidden = false;
      renderApp(m[1]);
      window.scrollTo(0, 0);
      $("#main").focus({ preventScroll: true });
    } else {
      document.title = "AS Store — برامج م. أحمد سعد";
      app.hidden = true; home.hidden = false;
      if (location.hash === "#catalog") $("#catalog").scrollIntoView();
    }
  }

  document.querySelectorAll(".filters button").forEach((b) => b.addEventListener("click", () => {
    state.platform = b.dataset.platform;
    document.querySelectorAll(".filters button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
    if ($("#view-home").hidden) location.hash = "#/";
    renderCatalog();
    $("#catalog").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }));

  async function getJSON(url) {
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok) throw new Error(url + " " + r.status);
    return r.json();
  }

  async function start() {
    if (state.os === "mac") state.arch = macArch();
    try {
      state.catalog = await getJSON(SITE + "catalog.json");
    } catch (e) {
      $("#catalog").append(h("p", { class: "empty-filter", text: "القايمة ما حمّلتش. اعمل تحديث للصفحة، أو كلّمني على واتساب 01019752501." }));
      return;
    }
    try { state.shop = await getJSON(SITE + "shop.json"); } catch (_) { state.shop = null; }
    if (native) {
      state.installed = await native.installed();
      native.onProgress((id, kind, p) => {
        if (kind === "downloading" || kind === "installing") { state.phase[id] = { kind, p }; refreshAction(id); }
      });
    }
    if (state.os === "android" || state.os === "ios") {
      state.platform = "phone";
      document.querySelectorAll(".filters button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.platform === "phone")));
    }
    renderHero(); renderWall(); renderCatalog(); route();
    window.addEventListener("hashchange", route);
  }
  start();
})();
