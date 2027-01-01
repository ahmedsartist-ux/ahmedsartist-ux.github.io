"use strict";
// AS Store on the web, and inside the AS Store app for Windows. Reads catalog.json (the programs) and shop.json
// (prices and payment methods, published from AS Control). Everything from the files goes in as text.
(() => {
  const WA = "201019752501";
  // Inside the AS Store app for Windows the page gets `window.asstore` and installs programs itself.
  const native = window.asstore || null;
  const SITE = native ? "https://ahmedsartist-ux.github.io/" : "";
  const asset = (p) => (/^https:\/\//.test(p) ? p : SITE + p);
  const state = { catalog: null, shop: null, platform: "all", os: native ? "windows" : detectOS(), arch: null, installed: {}, phase: {} };
  const $ = (s, el = document) => el.querySelector(s);
  let uid = 0;
  const nid = () => "s" + (++uid);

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

  // Line icons, built as SVG elements (no markup strings).
  const SVGNS = "http://www.w3.org/2000/svg";
  const SQUARES = [["rect", { x: 4, y: 4, width: 7, height: 7, rx: 1.5 }], ["rect", { x: 13, y: 4, width: 7, height: 7, rx: 1.5 }],
    ["rect", { x: 4, y: 13, width: 7, height: 7, rx: 1.5 }], ["rect", { x: 13, y: 13, width: 7, height: 7, rx: 1.5 }]];
  const ICONS = {
    discover: [["circle", { cx: 12, cy: 12, r: 9 }], ["path", { d: "M15.5 8.5l-2 5-5 2 2-5z" }]],
    design: [["path", { d: "M4 20l4-1 11-11-3-3L5 16z" }], ["path", { d: "M14 6l3 3" }]],
    engineering: [["path", { d: "M3 21h18" }], ["path", { d: "M5 21V9l7-5 7 5v12" }], ["path", { d: "M9 21v-6h6v6" }]],
    mac: [["rect", { x: 3, y: 4, width: 18, height: 12, rx: 2 }], ["path", { d: "M8 20h8" }]],
    montage: [["path", { d: "M4 7h16M4 12h16M4 17h16" }], ["path", { d: "M9 4v16" }]],
    media: [["rect", { x: 3, y: 5, width: 18, height: 14, rx: 2 }], ["path", { d: "M10 9l5 3-5 3z" }]],
    phone: [["rect", { x: 7, y: 2, width: 10, height: 20, rx: 2 }], ["path", { d: "M11 18h2" }]],
    grid: SQUARES,
    updates: [["path", { d: "M12 4v11" }], ["path", { d: "M7 10l5 5 5-5" }], ["path", { d: "M5 20h14" }]],
    back: [["path", { d: "M9 6l6 6-6 6" }]],
    check: [["path", { d: "M5 12l4 4 10-10" }]],
    copy: [["rect", { x: 8, y: 8, width: 12, height: 12, rx: 2 }], ["path", { d: "M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" }]],
  };
  function icon(name, size = 18, width = 2) {
    const s = document.createElementNS(SVGNS, "svg");
    const base = { viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", "stroke-width": width,
      "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", focusable: "false" };
    for (const [k, v] of Object.entries(base)) s.setAttribute(k, String(v));
    for (const [tag, at] of ICONS[name] || SQUARES) {
      const e = document.createElementNS(SVGNS, tag);
      for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v));
      s.append(e);
    }
    return s;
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
  const visible = () => state.catalog.apps.filter((a) => matches(a, state.platform));
  const catName = (id) => (state.catalog.categories.find((c) => c.id === id) || {}).name || "";

  const PLAT = { mac: "ماك", windows: "ويندوز", android: "أندرويد", ios: "آيفون", web: "أي موبايل" };
  const SECTION = { design: "للمصممين والمطابع", montage: "للمونتاج وصنّاع المحتوى", engineering: "للمهندسين والمكاتب", mac: "أدوات للماك", media: "فرجة وصوت", phone: "للموبايل" };
  const PHRASE = { all: "للماك والويندوز والموبايل", mac: "للماك", windows: "للويندوز", phone: "للموبايل" };

  // ---- Programs with ready files for several devices (AS Grab: Windows, Mac, iPhone, Android): one card, and a
  // tap opens "which device?" and downloads that file right away.
  const ORDER = ["windows", "mac", "ios", "android"];
  const FOR = { windows: "للويندوز", mac: "للماك", ios: "للآيفون", android: "للأندرويد" };
  /** One small installer for every Mac (mac.setup): it picks this Mac's copy, checks it and puts it in Applications. */
  const macSetup = (a) => { const s = a.platforms && a.platforms.mac && a.platforms.mac.setup; return s && /^https:\/\/github\.com\//.test(String(s.url)) ? s : null; };
  const dlsOf = (a, k) => {
    if (k === "mac" && macSetup(a)) return [macSetup(a)];
    const v = a.platforms && a.platforms[k];
    return v && Array.isArray(v.downloads) ? v.downloads.filter((d) => d && d.old !== true && /^https:\/\/github\.com\//.test(String(d.url))) : [];
  };
  const readyPlatforms = (a) => ORDER.filter((k) => dlsOf(a, k).length);
  const multi = (a) => !native && readyPlatforms(a).length >= 2;
  const forLine = (a) => (multi(a) ? readyPlatforms(a).map((k, i) => (i ? "و" : "") + FOR[k]).join(" ") : null);

  function plural(n) {
    if (n === 1) return "برنامج واحد";
    if (n === 2) return "برنامجين";
    if (n >= 3 && n <= 10) return n + " برامج";
    return n + " برنامج";
  }

  // ---- Prices (shop.json holds them as text, e.g. "1,999 ج (طلاب 799 ج)" or "أساسي 449 ج · مكاتب 899 ج")

  function plansFor(id) {
    const s = state.shop;
    if (!s || !s.plans) return [];
    const list = (s.plans[id] && s.plans[id].length ? s.plans[id] : s.plans["*"]) || [];
    return list.filter((p) => p && typeof p.name === "string" && typeof p.price === "string");
  }
  const pricesIn = (str) => (String(str || "").replace(/\([^)]*\)/g, "").match(/\d[\d,]*/g) || [])
    .map((x) => Number(x.replace(/,/g, ""))).filter((n) => Number.isFinite(n) && n > 0);
  const singlePrice = (str) => { const n = pricesIn(str); return n.length === 1 ? n[0] : null; };
  const egp = (n) => Math.round(n).toLocaleString("en-US") + " ج";

  function cheapest(plans) {
    let best = null;
    for (const p of plans) for (const n of pricesIn(p.price)) if (!best || n < best.n) best = { n, plan: p };
    return best;
  }
  function priceTag(a) {
    const plans = plansFor(a.id);
    if (!plans.length) return null;
    const c = cheapest(plans);
    if (!c) return plans[0].price;
    const several = plans.length > 1 || pricesIn(plans[0].price).length > 1;
    return (several ? "من " : "") + egp(c.n);
  }

  function chips(a) {
    return h("div", { class: "chips" }, platformsOf(a).map((p) => {
      const v = a.platforms[p];
      const soon = v && v.status === "soon";
      return h("span", { class: "chip" + (soon ? " soon" : ""), text: PLAT[p] + (soon ? " قريب" : "") });
    }));
  }

  // ---- Search: Arabic letters that people type interchangeably count as the same

  const norm = (s) => String(s || "").toLowerCase().normalize("NFKD")
    .replace(/[ً-ٰٟـ]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه")
    .replace(/\s+/g, " ").trim();
  function search(q) {
    const words = norm(q).split(" ").filter(Boolean);
    if (!words.length) return [];
    return state.catalog.apps.filter((a) => {
      const hay = norm([a.name, a.tagline, a.about, (a.features || []).join(" "), catName(a.category), SECTION[a.category]].join(" "));
      return words.every((w) => hay.includes(w));
    });
  }

  // ---- Shared pieces

  function pageHead(title, sub, withFilter = true) {
    return h("header", { class: "page-head" },
      h("div", {}, h("h1", { text: title }), sub ? h("p", { class: "sub", text: sub }) : null),
      withFilter ? platformSwitch() : null);
  }

  function platformSwitch() {
    const opts = [["all", "كل الأجهزة"], ["mac", "ماك"], ["windows", "ويندوز"], ["phone", "موبايل"]];
    return h("div", { class: "seg", role: "group", "aria-label": "نوع الجهاز" }, opts.map(([v, t]) =>
      h("button", { type: "button", "aria-pressed": String(state.platform === v), text: t, onclick: () => { state.platform = v; render(); } })));
  }

  function appCard(a) {
    const tag = native ? null : priceTag(a);
    const line = forLine(a);
    return h("li", { class: "card" + (line ? " multi" : "") },
      h("img", { src: asset(a.icon), alt: "", width: 64, height: 64, loading: "lazy" }),
      h("div", { class: "card-t" }, h("a", { class: "card-name", href: "#/app/" + a.id, text: a.name, onclick: line ? (e) => { e.preventDefault(); chooser(a); } : null }),
        line ? h("small", { class: "for", text: line }) : null, h("span", { text: a.tagline })),
      native ? actionButton(a) : tag ? h("span", { class: "price", text: tag }) : null);
  }

  function appTile(a) {
    const life = singlePrice((plansFor(a.id).find((p) => p.id === "lifetime") || {}).price);
    const tag = life ? egp(life) : priceTag(a);
    const line = forLine(a);
    return h("li", { class: "tile" },
      h("img", { src: asset(a.icon), alt: "", width: 72, height: 72, loading: "lazy" }),
      h("a", { class: "tile-name", href: "#/app/" + a.id, text: a.name, onclick: line ? (e) => { e.preventDefault(); chooser(a); } : null }),
      line ? h("small", { class: "for", text: line }) : null,
      tag ? h("span", { class: "price", text: tag }) : null);
  }

  function section(title, href, list, kind, note) {
    const id = nid();
    return h("section", { class: "sec", "aria-labelledby": id },
      h("div", { class: "sec-head" }, h("h2", { id, text: title }), href ? h("a", { href, text: "الكل", "aria-label": "كل " + title }) : null),
      h("ul", { class: kind === "tile" ? "tiles" : "cards" }, list.map(kind === "tile" ? appTile : appCard)),
      note ? h("p", { class: "note", text: note }) : null);
  }

  const emptyFor = () => h("p", { class: "empty", text: state.platform === "windows"
    ? "مفيش برامج للويندوز في القسم ده لسه."
    : "مفيش برامج هنا لسه. جرّب «كل الأجهزة»." });

  // ---- Views

  function featured(apps) {
    const pick = apps.filter((a) => a.shots && a.shots.length && (native || plansFor(a.id).length));
    if (!pick.length) return null;
    const chosen = pick.find((a) => a.id === state.catalog.featured);
    // A different program every day, the same one all day.
    return chosen || pick[Math.floor(Date.now() / 86400000) % pick.length];
  }

  function heroCard(a) {
    const c = cheapest(plansFor(a.id));
    const line = native ? "" : c ? (c.plan.id === "month" ? `من ${egp(c.n)} في الشهر` : priceTag(a)) : "";
    return h("a", { class: "hero", href: "#/app/" + a.id },
      h("div", { class: "hero-text" },
        h("div", { class: "hero-app" }, h("img", { src: asset(a.icon), alt: "", width: 56, height: 56 }), h("span", { text: a.name })),
        h("h2", { text: a.tagline }),
        h("p", { text: a.about }),
        h("div", { class: "hero-cta" },
          h("span", { class: "btn btn-primary", text: !native && plansFor(a.id).length ? "شوف الباقات" : "شوف البرنامج" }),
          line ? h("span", { class: "muted", text: line }) : null)),
      h("div", { class: "hero-shot" }, h("img", { src: asset(a.shots[0]), alt: "شاشة من " + a.name })));
  }

  function viewDiscover() {
    document.title = "AS Store — برامج م. أحمد سعد";
    const apps = visible();
    const out = [pageHead("اكتشف", plural(apps.length) + " " + PHRASE[state.platform])];
    const f = featured(apps);
    if (f) out.push(heroCard(f));
    for (const c of state.catalog.categories) {
      const list = apps.filter((a) => a.category === c.id);
      if (!list.length) continue;
      const student = c.id === "engineering" && list.some((a) => plansFor(a.id).some((p) => /طلاب/.test(p.price)))
        ? "طالب؟ فيه سعر خاص للطلاب على الاشتراك السنوي في برامج الهندسة." : null;
      out.push(section(SECTION[c.id] || c.name, "#/c/" + c.id, list.slice(0, 8), "card", student));
    }
    if (!native) {
      // The cheapest programs you buy once: their one-time price, not their lowest plan.
      const once = apps.map((a) => ({ a, n: singlePrice((plansFor(a.id).find((p) => p.id === "lifetime") || {}).price) }))
        .filter((x) => x.n).sort((x, y) => x.n - y.n).slice(0, 6);
      if (once.length) out.push(section("تدفع مرة وتستخدم على طول", null, once.map((x) => x.a), "tile"));
    }
    if (!apps.length) out.push(emptyFor());
    return out;
  }

  function viewCategory(id) {
    const c = state.catalog.categories.find((x) => x.id === id);
    if (!c) return viewDiscover();
    document.title = c.name + " — AS Store";
    const list = visible().filter((a) => a.category === id);
    return [pageHead(c.name, plural(list.length) + " " + PHRASE[state.platform]), list.length ? h("ul", { class: "cards" }, list.map(appCard)) : emptyFor()];
  }

  function viewSearch(q) {
    document.title = "بحث — AS Store";
    const list = search(q);
    return [pageHead(`نتايج «${q}»`, list.length ? plural(list.length) : "", false),
      list.length ? h("ul", { class: "cards" }, list.map(appCard))
        : h("p", { class: "empty", text: "مفيش برنامج بالكلام ده. جرّب كلمة تانية، زي «فيكتور» أو «PDF» أو «حصر»." })];
  }

  function viewMine(updatesOnly) {
    document.title = (updatesOnly ? "التحديثات" : "برامجي") + " — AS Store";
    const list = updatesOnly ? pendingUpdates() : state.catalog.apps.filter((a) => state.installed[a.id]);
    const head = pageHead(updatesOnly ? "التحديثات" : "برامجي", list.length ? plural(list.length) : "", false);
    if (updatesOnly && list.length > 1) head.append(h("button", { type: "button", class: "btn btn-primary", text: "حدّث الكل", onclick: updateAll }));
    const empty = updatesOnly ? "كل برامجك على آخر نسخة." : "لسه ما ثبّتّش برامج. اختار برنامج من «اكتشف» ودوس «تثبيت».";
    return [head, list.length ? h("ul", { class: "cards" }, list.map(appCard)) : h("p", { class: "empty", text: empty })];
  }

  function viewApp(id) {
    const a = state.catalog.apps.find((x) => x.id === id);
    if (!a) { location.hash = "#/"; return []; }
    document.title = a.name + " — AS Store";
    const plans = plansFor(a.id);

    const cta = native ? actionButton(a)
      : h("a", { class: "btn btn-primary", href: "#get", onclick: (e) => { e.preventDefault(); if (multi(a)) chooser(a); else jump("get"); } }, "نزّل");
    const head = h("header", { class: "app-head" },
      h("img", { src: asset(a.icon), alt: "", width: 128, height: 128 }),
      h("div", { class: "app-head-t" }, h("h1", { text: a.name }), forLine(a) ? h("small", { class: "for", text: forLine(a) }) : null, h("p", { text: a.tagline }), chips(a)),
      h("div", { class: "app-head-cta" }, cta,
        !native && plans.length ? h("a", { href: "#plans", onclick: (e) => { e.preventDefault(); jump("plans"); }, text: "الباقات والأسعار" }) : null));

    let shots;
    if (a.shots && a.shots.length) {
      shots = h("div", { class: "shots" + (a.shots.length > 1 ? " many" : ""), role: "list", "aria-label": "صور من البرنامج" },
        a.shots.map((s, i) => h("button", { type: "button", role: "listitem", "aria-label": `كبّر صورة ${i + 1} من ${a.name}`, onclick: () => openShot(s) },
          h("img", { src: asset(s), alt: `${a.name}، صورة ${i + 1}`, loading: i ? "lazy" : "eager" }))));
    } else {
      shots = h("div", { class: "noshot" }, h("img", { src: asset(a.icon), alt: "" }));
    }

    const main = h("div", { class: "app-main" });
    const aboutId = nid();
    main.append(h("section", { class: "block", "aria-labelledby": aboutId },
      h("h2", { id: aboutId, text: "بيعمل إيه" }),
      a.about ? h("p", { class: "about", text: a.about }) : null,
      h("ul", { class: "features" }, (a.features || []).map((f) => h("li", {}, icon("check", 20, 2.4), h("span", { text: f }))))));
    if (!native) {
      main.append(plansBlock(plans));
      main.append(howBlock(a, plans));
    }
    const order = state.os === "windows" ? [winSteps, macSteps, androidSteps, iosSteps]
      : state.os === "android" ? [androidSteps, iosSteps, macSteps, winSteps]
      : state.os === "ios" ? [iosSteps, androidSteps, macSteps, winSteps]
      : [macSteps, winSteps, androidSteps, iosSteps];
    order.forEach((f) => { const b = f(a); if (b) main.append(b); });

    const side = h("aside", { class: "app-side", "aria-label": "التحميل والمعلومات" }, getPanel(a), infoPanel(a));
    return [h("a", { class: "back", href: "#/" }, icon("back", 16, 2.2), "اكتشف"), head, shots, h("div", { class: "app-grid" }, main, side)];
  }

  function jump(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    const f = el.querySelector("a, button");
    if (f) f.focus({ preventScroll: true });
  }

  function plansBlock(plans) {
    const id = nid();
    const box = h("section", { class: "block", id: "plans", "aria-labelledby": id }, h("h2", { id, text: "الباقات" }));
    if (!plans.length) {
      box.append(h("p", { class: "hint", text: "الأسعار لسه ما اتحطتش للبرنامج ده." }),
        h("a", { href: waLink("أهلاً، عايز أعرف سعر البرنامج"), target: "_blank", rel: "noopener", text: "اسأل عن السعر" }));
      return box;
    }
    const month = plans.find((p) => p.id === "month");
    const monthN = month ? singlePrice(month.price) : null;
    box.append(h("div", { class: "plans" }, plans.map((p) => {
      const n = singlePrice(p.price);
      // "الأوفر" only when it is true: a year that costs less than twelve months.
      const best = p.id === "year" && n && monthN && n < monthN * 12;
      const tiers = String(p.price).split(/\s*·\s*/).filter(Boolean);
      let sub = "";
      if (p.id === "year" && n) sub = `يعني حوالي ${egp(n / 12)} في الشهر`;
      else if (p.id === "lifetime") sub = "تدفع مرة واحدة، والتحديثات ببلاش";
      else if (p.id === "month") sub = "بتجدّد كل شهر";
      const student = String(p.price).match(/\(([^)]*)\)/);
      return h("div", { class: "plan" + (best ? " best" : "") },
        h("div", { class: "plan-top" }, h("span", { class: "plan-name", text: p.name }), best ? h("span", { class: "plan-flag", text: "الأوفر" }) : null),
        tiers.length > 1
          ? h("ul", { class: "plan-tiers" }, tiers.map((t) => {
            const m = t.match(/^(.*?)\s*(\d[\d,]*\s*ج.*)$/);
            return h("li", {}, h("span", { text: m ? m[1] : t }), m ? h("b", { text: m[2] }) : null);
          }))
          : h("span", { class: "plan-price", text: String(p.price).replace(/\s*\([^)]*\)/, "") }),
        student ? h("span", { class: "plan-sub", text: student[1] }) : null,
        sub && tiers.length < 2 ? h("span", { class: "plan-sub", text: sub }) : null);
    })));
    return box;
  }

  function howBlock(a, plans) {
    const id = nid();
    const pays = (state.shop && Array.isArray(state.shop.payments)) ? state.shop.payments.filter((x) => x && x.value) : [];
    const inside = a.activation === "control";
    const steps = h("ol", {},
      h("li", {}, h("div", {}, h("b", { text: "نزّل البرنامج وافتحه" }),
        h("span", { text: inside ? "هيفتح على شاشة التفعيل، وفيها كود جهازك." : "ثبّته على موبايلك من الزرار اللي في «نزّل»." }))),
      h("li", {}, h("div", {}, h("b", { text: plans.length ? "حوّل تمن الباقة" : "حوّل التمن" }),
        pays.length ? h("div", { class: "pays" }, pays.map((x) => h("div", { class: "pay" },
          h("span", { class: "pay-n" }, h("b", { text: x.name }), x.note ? x.note : null),
          h("span", { class: "pay-v", text: x.value }), copyBtn(x.value, x.name))))
          : h("span", { text: "طرق الدفع بتظهر هنا أول ما تتحط." }))),
      h("li", {}, h("div", {}, h("b", { text: inside ? "اطلب التفعيل من جوّه البرنامج" : "ابعت صورة التحويل" }),
        inside ? h("span", { text: "اكتب اسمك ورقمك، واختار الباقة، وابعت الطلب ومعاه صورة التحويل. البرنامج بيفتح لوحده أول ما يتفعّل." })
          : h("span", {}, "ابعتها ", h("a", { href: waLink(`أهلاً، حوّلت تمن ${a.name}`), target: "_blank", rel: "noopener", text: "على واتساب" }), "، وهيوصلك التفعيل."))));
    const note = state.shop && typeof state.shop.note === "string" && state.shop.note.trim() ? state.shop.note : null;
    return h("section", { class: "block how", "aria-labelledby": id }, h("h2", { id, text: "إزاي تشترك" }), steps,
      note ? h("p", { class: "foot-note", text: note }) : null);
  }

  function macSteps(a) {
    if (!a.platforms.mac || native) return null;
    const id = nid();
    if (macSetup(a)) return h("section", { class: "block", "aria-labelledby": id }, h("h2", { id, text: "التثبيت على الماك" }),
      h("ol", { class: "install" },
        h("li", {}, h("span", {}, h("b", { text: "نزّل الملف وافتحه، ودوس «سطّبه». " }), "بيختار نسخة جهازك لوحده، ويحطها في Applications، ويفتحها.")),
        h("li", {}, h("span", {}, h("b", { text: "أول مرة بس، لو الماك وقّفه: " }), "دوس Done، وبعدها System Settings ← Privacy & Security ← Open Anyway.")),
        h("li", {}, h("span", {}, h("b", { text: "فعّل: " }), "اكتب اسمك ورقمك جوّه البرنامج ودوس «اطلب التفعيل على واتساب». أول ما يتفعّل بيفتح لوحده."))));
    return h("section", { class: "block", "aria-labelledby": id }, h("h2", { id, text: "التثبيت على الماك" }),
      h("ol", { class: "install" },
        h("li", {}, h("span", {}, h("b", { text: "الأسهل: من AS Store للماك. " }), "بيختار النسخة المناسبة لجهازك ويثبّتها ويحدّثها لوحده.")),
        h("li", {}, h("span", {}, h("b", { text: "أو نزّل الملف وافتحه، " }), "واسحب البرنامج لفولدر Applications.")),
        h("li", {}, h("span", {}, h("b", { text: "أول مرة: " }), "لو الماك قال إنه مش عارف المطوّر، افتح الإعدادات ← الخصوصية والأمان ← «افتح على أي حال».")),
        h("li", {}, h("span", {}, h("b", { text: "فعّل: " }), "اكتب اسمك ورقمك جوّه البرنامج ودوس «اطلب التفعيل على واتساب». أول ما يتفعّل بيفتح لوحده."))));
  }

  const androidBuild = (a) => (a.platforms.android && Array.isArray(a.platforms.android.downloads) && a.platforms.android.downloads.length ? a.platforms.android : null);

  function androidSteps(a) {
    if (!androidBuild(a) || native) return null;
    const id = nid();
    return h("section", { class: "block", "aria-labelledby": id }, h("h2", { id, text: "التثبيت على الأندرويد" }),
      h("ol", { class: "install" },
        h("li", {}, h("span", {}, h("b", { text: "نزّل الملف من الموبايل " }), "من زرار «نزّل» وافتحه.")),
        h("li", {}, h("span", {}, h("b", { text: "لو قالك التثبيت مش مسموح: " }), "اضغط الإعدادات ← فعّل «السماح من هذا المصدر» ← ارجع.")),
        h("li", {}, h("span", {}, h("b", { text: "اضغط تثبيت. " }), "ولو Google Play Protect قال «تطبيق غير معروف»: مزيد من التفاصيل ← التثبيت على أي حال.")),
        h("li", {}, h("span", {}, h("b", { text: "فعّل: " }), "افتح الأبلكيشن، هتلاقي كود جهازك. اضغط «اطلب التفعيل على واتساب» والرسالة بتتكتب لوحدها. أول ما يتفعّل اضغط «اتحقق تاني».")),
        androidBuild(a).tv ? h("li", {}, h("span", {}, h("b", { text: "على شاشة أو بوكس أندرويد TV: " }),
          "نزّل أبلكيشن Downloader من Google Play على الشاشة، وافتحه واكتب فيه ", h("span", { class: "ltr", text: "ahmedsartist-ux.github.io" }),
          "، وادخل على البرنامج ودوس «نزّل أندرويد». أول مرة هيطلب تسمح لـ Downloader بتثبيت التطبيقات: اسمح وارجع. والريموت شغّال في كل حاجة.")) : null));
  }

  const iosBuild = (a) => (a.platforms.ios && Array.isArray(a.platforms.ios.downloads) && a.platforms.ios.downloads.length ? a.platforms.ios : null);

  /** Programs with a page of their own for iOS 27 and later: install and update from the phone itself, no computer. */
  const PHONE_PAGE = { "as-grab": "./dandana/iphone/", "as-grab-dl": "./asgrab/iphone/" };

  /** iPhone without the App Store: the IPA goes on through Sideloadly with the customer's own (free) Apple ID. */
  function iosSteps(a) {
    if (!iosBuild(a) || native) return null;
    const id = nid();
    const li = (b, ...rest) => h("li", {}, h("span", {}, h("b", { text: b }), ...rest));
    return h("section", { class: "block", "aria-labelledby": id }, h("h2", { id, text: "التثبيت على الآيفون" }),
      h("p", { class: "about", text: "البرنامج مش على App Store، فبيتسطّب من الكمبيوتر (ويندوز أو ماك) ببرنامج مجاني اسمه Sideloadly، بالـ Apple ID بتاعك. بياخد 5 دقايق أول مرة." }),
      PHONE_PAGE[a.id] ? h("p", { class: "about" }, "عندك iOS 27 أو أحدث؟ تقدر تسطّبه وتحدّثه من الآيفون نفسه من غير كمبيوتر: ", h("a", { href: PHONE_PAGE[a.id], text: "الخطوات هنا" }), ".") : null,
      h("ol", { class: "install" },
        li("على الآيفون، شغّل وضع المطوّر: ", "الإعدادات ← الخصوصية والأمان ← Developer Mode ← شغّله، والآيفون هيعيد التشغيل ويسألك تأكّد."),
        li("على الكمبيوتر: ", "نزّل Sideloadly من ", h("a", { href: "https://sideloadly.io", target: "_blank", rel: "noopener", text: "sideloadly.io" }),
          ". لو ويندوز: نزّل كمان iTunes و iCloud من موقع Apple نفسه (مش من Microsoft Store)."),
        li("نزّل ملف الآيفون ", "(IPA) من زرار «نزّل» في الصفحة دي على الكمبيوتر."),
        li("وصّل الآيفون بالكابل ", "وافتح القفل، ولو سألك «Trust This Computer» دوس Trust واكتب رمز الآيفون."),
        li("افتح Sideloadly: ", "اسحب ملف الـIPA جوّه، واكتب إيميل الـ Apple ID بتاعك، ودوس Start، وبعدين اكتب باسورد الـ Apple ID لما يطلبه (بيروح لـ Apple بس)."),
        li("على الآيفون: ", "الإعدادات ← عام ← VPN وإدارة الجهاز ← اختار الـ Apple ID بتاعك ← Trust."),
        li("افتح البرنامج وفعّله: ", "هتلاقي كود جهازك. اكتب اسمك ورقمك ودوس «اطلب التفعيل على واتساب»، والبرنامج بيفتح لوحده أول ما يتفعّل."),
        li("كل 7 أيام: ", "الـ Apple ID المجاني بيخلّي البرنامج يشتغل 7 أيام. وصّل الآيفون وكرّر خطوة Sideloadly بنفس الملف ونفس الـ Apple ID: اشتراكاتك وتفعيلك ومكان وقوفك بيفضلوا زي ما هم. متمسحش البرنامج، ومتغيّرش الـ Apple ID.")),
      h("p", { class: "foot-note", text: "الـ Apple ID المجاني بيسمح بـ 3 برامج من بره App Store في نفس الوقت. ولما ينزل تحديث، البرنامج هيقولك، ونفس الخطوات بتحدّثه." }));
  }

  function winSteps(a) {
    const w = winBuild(a);
    if (!w) return null;
    const id = nid();
    const steps = native ? [
      h("li", {}, h("span", {}, h("b", { text: "ثبّته من هنا: " }), "دوس «تثبيت» فوق، وهيتعمل له اختصار في قايمة Start وعلى سطح المكتب.")),
    ] : [
      ...(w.installer === true ? [
        h("li", {}, h("span", {}, h("b", { text: "نزّل الملف وافتحه: " }), "ده برنامج التسطيب. دوس «تنصيب»، وهتلاقي البرنامج في قايمة Start وعلى سطح المكتب.")),
      ] : [
        h("li", {}, h("span", {}, h("b", { text: "الأسهل: من AS Store للويندوز. " }), "بيثبّت البرنامج ويعمل له اختصار في قايمة Start وعلى سطح المكتب، ويحدّثه لوحده.")),
        h("li", {}, h("span", {}, h("b", { text: "أو نزّل الملف " }), "وفك الضغط (كليك يمين ← Extract All)، وافتح ", h("span", { class: "ltr", text: w.exe }), " من الفولدر.")),
      ]),
      h("li", {}, h("span", {}, h("b", { text: "أول مرة: " }), "لو ظهرت رسالة Windows protected your PC، دوس More info ← Run anyway.")),
    ];
    steps.push(h("li", {}, h("span", {}, h("b", { text: "فعّل: " }), "اكتب اسمك ورقمك جوّه البرنامج ودوس «اطلب التفعيل على واتساب». أول ما يتفعّل بيفتح لوحده.")));
    return h("section", { class: "block", "aria-labelledby": id }, h("h2", { id, text: "التثبيت على الويندوز" }), h("ol", { class: "install" }, steps));
  }

  function dlButton(href, title, small, primary, img) {
    return h("a", { class: "btn " + (primary ? "btn-primary" : "btn-plain"), href },
      img ? h("img", { src: img, alt: "" }) : null,
      h("span", { class: "st" }, h("span", { text: title }), small ? h("small", { text: small }) : null));
  }

  function getPanel(a) {
    const p = h("section", { class: "panel", id: "get", "aria-label": "نزّل" }, h("h2", { text: native ? "على الجهاز ده" : "نزّل" }));
    if (native) {
      p.append(actionButton(a));
      if (!winBuild(a)) p.append(h("p", { class: "hint", text: a.platforms.windows ? "نسخة الويندوز جاية قريب." : "البرنامج ده مش للويندوز." }));
      return p;
    }
    const mac = a.platforms.mac;
    const macPart = () => {
      if (!mac) return;
      const one = macSetup(a);
      if (one) { p.append(dlButton(one.url, "نزّل للماك", "أي ماك، وبيختار نسخة جهازك لوحده", state.os === "mac")); return; }
      const arch = state.arch;
      const sorted = [...mac.downloads].sort((x, y) => (y.arch === arch) - (x.arch === arch));
      if (state.os === "mac") p.append(dlButton("asstore://app/" + a.id, "افتح في AS Store", "لو AS Store متثبّت عندك", true, "icons/as-store.png"));
      sorted.forEach((d, i) => p.append(dlButton(d.url, "ماك، " + d.label, (i === 0 && arch && d.arch === arch) ? "مناسبة لجهازك" : d.file, false)));
      p.append(h("p", { class: "hint", text: "مش عارف نوع جهازك؟ من قايمة التفاحة ← About This Mac: لو مكتوب Chip يبقى Apple Silicon، ولو Processor يبقى Intel." }));
    };
    const winPart = () => {
      const w = winBuild(a);
      if (!w) {
        if (a.platforms.windows) p.append(h("p", { class: "hint soon", text: "نسخة الويندوز جاية قريب." }));
        return;
      }
      if (state.os === "windows" && winStore() && w.installer !== true) p.append(dlButton(winStore().downloads[0].url, "نزّل AS Store للويندوز", "بيثبّت البرنامج ويحدّثه لوحده", true, "icons/as-store.png"));
      dlsOf(a, "windows").forEach((d) => p.append(dlButton(d.url, "ويندوز 10 و11، 64 بت", (state.os === "windows" ? "مناسبة لجهازك، " : "") + d.file, false)));
    };
    (state.os === "windows" ? [winPart, macPart] : [macPart, winPart]).forEach((f) => f());
    const web = a.platforms.web;
    if (web && web.url) p.append(h("a", { class: "btn btn-primary", href: web.url, target: "_blank", rel: "noopener" },
      h("span", { class: "st" }, h("span", { text: "افتح على الموبايل" }), h("small", { text: "من المتصفح، وضيفه للشاشة الرئيسية" }))));
    const phone = [];
    for (const k of ["android", "ios"]) {
      const v = a.platforms[k];
      if (!v) continue;
      const d = v.downloads && v.downloads[0];
      if (d) phone.push(dlButton(d.url, d.label || PLAT[k], (state.os === k ? "مناسبة لموبايلك، " : "") + d.file, state.os === k));
      else if (v.url) phone.push(dlButton(v.url, "نزّل لـ" + PLAT[k], null, false));
      else if (v.status === "soon") phone.push(h("p", { class: "hint soon", text: `نسخة ال${PLAT[k]} جاية قريب.` }));
    }
    // On a phone, the phone download comes first.
    if (state.os === "android" || state.os === "ios") p.insertBefore(h("div", { class: "phone-first" }, phone), p.children[1] || null);
    else phone.forEach((x) => p.append(x));
    return p;
  }

  function infoPanel(a) {
    const rows = [];
    const w = winBuild(a), m = a.platforms.mac, an = androidBuild(a);
    const io = iosBuild(a);
    const main = state.os === "windows" && w ? w : state.os === "android" && an ? an : state.os === "ios" && io ? io : m || w || an || io;
    if (main && main.version) rows.push(["الإصدار", main.version]);
    const dl = main && main.downloads && (main.downloads.find((d) => d.arch === state.arch) || main.downloads[0]);
    if (dl && dl.size) rows.push(["الحجم", Math.max(1, Math.round(dl.size / 1048576)) + " ميجا"]);
    const runs = [];
    if (m) runs.push("macOS " + String(m.minOS || "").replace(/\.0$/, "") + " أو أحدث");
    if (w) runs.push("ويندوز 10 و11");
    if (an) runs.push("أندرويد " + (an.minOS || "8") + " أو أحدث" + (an.tv ? " وأندرويد TV" : ""));
    for (const k of ["web", "ios"]) if (a.platforms[k] && a.platforms[k].status !== "soon") runs.push(PLAT[k]);
    if (runs.length) rows.push(["بيشتغل على", runs]);
    rows.push(["القسم", catName(a.category)]);
    rows.push(["المطوّر", "م. أحمد سعد"]);
    return h("section", { class: "panel", "aria-label": "معلومات" },
      h("dl", { class: "info" }, rows.map(([k, v]) => h("div", {}, h("dt", { text: k }),
        h("dd", {}, (Array.isArray(v) ? v : [v]).map((line) => h("span", { text: line })))))));
  }

  const PICK = {
    windows: { name: "ويندوز", note: () => "ويندوز 10 و11، 64 بت", after: (a) => (winBuild(a) && winBuild(a).installer === true ? "افتح الملف اللي نزل ودوس «تنصيب»، وهتلاقي البرنامج في قايمة Start وعلى سطح المكتب." : `فك الضغط (كليك يمين ← Extract All) وافتح ${(winBuild(a) && winBuild(a).exe) || a.name + ".exe"}.`) + " لو ظهرت Windows protected your PC دوس More info ← Run anyway." },
    mac: { name: "ماك", note: (d) => d.label || "", after: (a) => (macSetup(a) ? "افتح الملف اللي نزل ودوس «سطّبه»، وهيفتح لوحده. أول مرة بس، لو الماك وقّفه: دوس Done، وبعدها System Settings ← Privacy & Security ← Open Anyway." : "افتح الملف واسحب البرنامج لفولدر Applications. أول مرة لو الماك قال إنه مش عارف المطوّر: الإعدادات ← الخصوصية والأمان ← «افتح على أي حال».") },
    ios: { name: "آيفون", note: () => "ملف IPA، بيتسطّب بـ Sideloadly من الكمبيوتر", after: "شغّل Developer Mode على الآيفون، ووصّله بالكمبيوتر وافتح Sideloadly واسحب الملف عليه واكتب الـ Apple ID بتاعك. بعد التثبيت: الإعدادات ← عام ← VPN وإدارة الجهاز ← Trust. الخطوات كاملة في صفحة البرنامج." },
    android: { name: "أندرويد", note: (d) => d.label || "أندرويد 8 أو أحدث", after: "افتح الملف من الإشعارات. لو قالك التثبيت مش مسموح: فعّل «السماح من هذا المصدر» وارجع اضغط تثبيت." },
  };
  const PICK_ICON = {
    windows: [["rect", { x: 3, y: 3, width: 8, height: 8, rx: 1 }], ["rect", { x: 13, y: 3, width: 8, height: 8, rx: 1 }], ["rect", { x: 3, y: 13, width: 8, height: 8, rx: 1 }], ["rect", { x: 13, y: 13, width: 8, height: 8, rx: 1 }]],
    mac: ICONS.mac, ios: ICONS.phone, android: [["rect", { x: 5, y: 7, width: 14, height: 12, rx: 3 }], ["path", { d: "M8 7a4 4 0 0 1 8 0" }], ["path", { d: "M9 3l1.5 2M15 3l-1.5 2" }]],
  };

  /** "Which device?": one button per ready file; a tap starts that download right away. */
  function chooser(a) {
    let d = $("#chooser");
    if (!d) {
      d = h("dialog", { id: "chooser", class: "chooser", "aria-labelledby": "chooser-t" });
      d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
      document.body.append(d);
    }
    const mine = { windows: "windows", mac: "mac", ios: "ios", android: "android" }[state.os];
    const order = readyPlatforms(a).sort((x, y) => (y === mine) - (x === mine));
    const after = h("div", { class: "after", hidden: true });
    const mb = (n) => (n ? " · " + Math.max(1, Math.round(n / 1048576)) + " ميجا" : "");
    const picks = [];
    for (const k of order) {
      for (const dl of dlsOf(a, k)) {
        const p = PICK[k];
        const btn = h("a", { class: "pick" + (k === mine ? " mine" : ""), href: dl.url, rel: "noopener" },
          h("span", { class: "pick-i" }, pickIcon(k)),
          h("span", { class: "pick-t" }, h("b", { text: p.name + (k === mine ? " (جهازك)" : "") }), h("small", { text: p.note(dl) + mb(dl.size) })),
          icon("updates", 18));
        btn.addEventListener("click", () => {
          after.hidden = false;
          after.replaceChildren(h("b", { text: "التحميل بدأ ✓" }), h("p", { text: typeof p.after === "function" ? p.after(a) : p.after }),
            h("p", { text: a.activation === "control" ? "أول ما يفتح هتلاقي كود جهازك: اكتب اسمك ورقمك ودوس «اطلب التفعيل على واتساب»، والبرنامج بيفتح لوحده أول ما يتفعّل." : "" }));
        });
        picks.push(btn);
      }
    }
    d.replaceChildren(
      h("form", { method: "dialog" }, h("button", { class: "lb-close", "aria-label": "اقفل" }, "✕")),
      h("div", { class: "chooser-head" }, h("img", { src: asset(a.icon), alt: "", width: 56, height: 56 }),
        h("div", {}, h("h2", { id: "chooser-t", text: "نزّل " + a.name }), h("p", { text: "اختار جهازك والتحميل هيبدأ على طول" }))),
      h("div", { class: "picks" }, picks), after,
      h("a", { class: "more", href: "#/app/" + a.id, onclick: () => d.close(), text: "التفاصيل والأسعار وطريقة التفعيل" }));
    if (d.showModal) d.showModal(); else location.hash = "#/app/" + a.id;
  }

  function pickIcon(k) {
    const s = document.createElementNS(SVGNS, "svg");
    for (const [kk, v] of Object.entries({ viewBox: "0 0 24 24", width: 26, height: 26, fill: "none", stroke: "currentColor", "stroke-width": 1.8,
      "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true", focusable: "false" })) s.setAttribute(kk, String(v));
    for (const [tag, at] of PICK_ICON[k] || SQUARES) {
      const e = document.createElementNS(SVGNS, tag);
      for (const [kk, v] of Object.entries(at)) e.setAttribute(kk, String(v));
      s.append(e);
    }
    return s;
  }

  function copyBtn(v, name) {
    const b = h("button", { type: "button", class: "copy", "aria-label": "انسخ رقم " + name }, icon("copy", 16));
    b.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(v);
        b.dataset.done = "1"; b.setAttribute("aria-label", "اتنسخ"); b.replaceChildren(icon("check", 16, 2.4));
      } catch (_) { b.setAttribute("aria-label", "انسخ الرقم يدوي"); }
      setTimeout(() => { delete b.dataset.done; b.setAttribute("aria-label", "انسخ رقم " + name); b.replaceChildren(icon("copy", 16)); }, 1800);
    });
    return b;
  }

  function openShot(src) {
    const d = $("#lightbox");
    $("img", d).src = asset(src);
    if (d.showModal) d.showModal();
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
  const pendingUpdates = () => state.catalog.apps.filter((a) => winBuild(a) && state.installed[a.id] && newer(winBuild(a).version, state.installed[a.id].version));
  const updateAll = () => pendingUpdates().reduce((p, a) => p.then(() => install(a)), Promise.resolve());

  function actionButton(a) {
    const box = h("span", { class: "act", "data-act": a.id });
    fillAction(box, a);
    return box;
  }

  function fillAction(box, a) {
    box.textContent = "";
    const ph = state.phase[a.id];
    if (ph && ph.kind === "downloading") { box.append(h("progress", { max: 1, value: ph.p || 0, "aria-label": "بيتحمّل " + a.name })); return; }
    if (ph && ph.kind === "installing") { box.append(h("span", { class: "chip", text: "بيتثبّت…" })); return; }
    const b = winBuild(a), have = state.installed[a.id];
    if (b && have) {
      if (newer(b.version, have.version)) box.append(h("button", { type: "button", class: "pill on", text: "تحديث", "aria-label": "حدّث " + a.name, onclick: () => install(a) }));
      else box.append(h("button", { type: "button", class: "pill", text: "فتح", "aria-label": "افتح " + a.name, onclick: () => native.open(a.id) }));
    } else if (b) {
      box.append(h("button", { type: "button", class: "pill on", text: ph && ph.kind === "failed" ? "جرّب تاني" : "تثبيت", "aria-label": "ثبّت " + a.name, onclick: () => install(a) }));
    } else if (a.platforms.windows) {
      box.append(h("span", { class: "chip soon", text: "قريب" }));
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
    renderNav(currentRoute());
  }

  // ---- Sidebar

  function renderNav(r) {
    const nav = $("#nav");
    const item = (href, ic, label, on, badge) => h("a", { class: "nav-i", href, "aria-current": on ? "page" : null },
      icon(ic), h("span", { class: "nav-t", text: label }), badge ? h("span", { class: "badge", text: String(badge) }) : null);
    const kids = [item("#/", "discover", "اكتشف", r.view === "discover")];
    for (const c of state.catalog.categories) kids.push(item("#/c/" + c.id, ICONS[c.id] ? c.id : "grid", c.name, r.view === "cat" && r.id === c.id));
    if (native) {
      const n = pendingUpdates().length;
      kids.push(h("div", { class: "nav-sep", role: "presentation" }),
        item("#/mine", "grid", "برامجي", r.view === "mine"),
        item("#/updates", "updates", "التحديثات", r.view === "updates", n));
    }
    nav.replaceChildren(...kids);
  }

  function renderSideCard() {
    const box = $("#side-card");
    box.replaceChildren();
    box.hidden = true;
    const store = state.catalog.store || {};
    if (native) return;
    const mac = state.os === "mac" && store.mac && store.mac.downloads && store.mac.downloads[0];
    const win = state.os === "windows" && winStore() && winStore().downloads[0];
    const d = mac || win;
    if (!d) return;
    box.append(h("b", { text: mac ? "AS Store للماك" : "AS Store للويندوز" }),
      h("p", { text: "ثبّت كل البرامج وحدّثها من مكان واحد، من غير ملفات ولا رسايل تحذير." }),
      h("a", { class: "btn btn-primary", href: d.url, text: "نزّل المتجر" }));
    box.hidden = false;
  }

  // ---- Routing

  const MOVED = { "as-grab-mac": "as-grab" };   // AS Grab for Mac is now part of the one AS Grab page

  function currentRoute() {
    const hash = location.hash;
    let m;
    if ((m = hash.match(/^#\/app\/([a-z0-9-]+)$/)) && safeId(m[1])) return { view: "app", id: MOVED[m[1]] || m[1] };
    if ((m = hash.match(/^#\/c\/([a-z0-9-]+)$/)) && safeId(m[1])) return { view: "cat", id: m[1] };
    if ((m = hash.match(/^#\/get\/([a-z0-9-]+)$/)) && safeId(m[1])) return { view: "app", id: m[1], get: true };
    if ((m = hash.match(/^#\/search\/(.+)$/))) {
      let q = "";
      try { q = decodeURIComponent(m[1]); } catch (_) { q = ""; }
      q = q.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 60).trim();
      if (q) return { view: "search", q };
    }
    if (native && hash === "#/mine") return { view: "mine" };
    if (native && hash === "#/updates") return { view: "updates" };
    return { view: "discover" };
  }

  function render(focus) {
    const r = currentRoute();
    renderNav(r);
    let nodes;
    if (r.view === "app") {
      nodes = viewApp(r.id);
      const a = r.get && state.catalog.apps.find((x) => x.id === r.id);
      if (a && multi(a)) setTimeout(() => chooser(a), 0);
    }
    else if (r.view === "cat") nodes = viewCategory(r.id);
    else if (r.view === "search") nodes = viewSearch(r.q);
    else if (r.view === "mine" || r.view === "updates") nodes = viewMine(r.view === "updates");
    else nodes = viewDiscover();
    $("#view").replaceChildren(...nodes);
    if (r.view !== "search" && $("#q").value) $("#q").value = "";
    if (focus) { window.scrollTo(0, 0); $("#main").focus({ preventScroll: true }); }
  }

  let typing = null;
  $("#q").addEventListener("input", (e) => {
    clearTimeout(typing);
    typing = setTimeout(() => {
      const q = e.target.value.trim().slice(0, 60);
      if (!q) { if (currentRoute().view === "search") location.hash = "#/"; return; }
      const next = "#/search/" + encodeURIComponent(q);
      if (currentRoute().view === "search") { history.replaceState(null, "", next); render(false); }
      else location.hash = next;
    }, 160);
  });
  $("#q").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { const first = document.querySelector("#view .card-name"); if (first) first.focus(); }
  });

  async function getJSON(url) {
    const r = await fetch(url, { cache: "no-cache" });
    if (!r.ok) throw new Error(url + " " + r.status);
    return r.json();
  }

  async function start() {
    if (state.os === "mac") state.arch = macArch();
    try {
      state.catalog = await getJSON(SITE + "catalog.json");
      // Alias entries exist only for the programs' own update check (same program under its lock id): never shown.
      if (state.catalog && Array.isArray(state.catalog.apps)) state.catalog.apps = state.catalog.apps.filter((x) => x && !x.alias && x.category !== "_alias");
    } catch (e) {
      $("#view").replaceChildren(h("p", { class: "empty", text: "قايمة البرامج ما حمّلتش. اتأكد إن النت شغال واعمل تحديث للصفحة." }));
      return;
    }
    try { state.shop = await getJSON(SITE + "shop.json"); } catch (_) { state.shop = null; }
    if (native) {
      state.installed = await native.installed();
      native.onProgress((id, kind, p) => {
        if (kind === "downloading" || kind === "installing") { state.phase[id] = { kind, p }; refreshAction(id); }
      });
    }
    if (state.os === "android" || state.os === "ios") state.platform = "phone";
    if (location.hash === "#catalog") history.replaceState(null, "", "#/");
    renderSideCard();
    render(false);
    window.addEventListener("hashchange", () => render(true));
  }
  start();
})();
