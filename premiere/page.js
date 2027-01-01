"use strict";
// Knows the visitor's computer: its download comes first and only its steps are shown. On a phone it offers the link to send.
// Prices and the version come from the store's own files, so a price changed in AS Control shows here too.
(() => {
  const $ = (id) => document.getElementById(id);
  const ua = navigator.userAgent;
  const os = /Windows NT/.test(ua) ? "win" : /Macintosh/.test(ua) && navigator.maxTouchPoints < 2 ? "mac" : /Android|iPhone|iPad|Mobile|Macintosh/.test(ua) ? "phone" : "";
  const el = (tag, text) => { const e = document.createElement(tag); e.textContent = text; return e; };
  const said = (strong, rest) => $("said").replaceChildren(el("b", strong), " " + rest);
  const AFTER = { win: "افتح الملف ودوس «تنصيب».", mac: "افتح الملف ودوس «سطّبه»." };

  if (os === "win" || os === "mac") {
    const mine = $(os), other = $(os === "win" ? "mac" : "win"), theirs = $("steps-" + (os === "win" ? "mac" : "win"));
    other.classList.add("other");
    mine.after(other);
    theirs.hidden = true;
    other.addEventListener("click", () => { theirs.hidden = false; });
  } else if (os === "phone") {
    $("computer").hidden = true;
    $("phone").hidden = false;
    $("copy").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText("https://ahmedsartist-ux.github.io/premiere/"); said("اللينك اتنسخ.", ""); }
      catch (_) { said("اللينك:", "ahmedsartist-ux.github.io/premiere"); }
    });
  }
  for (const k of ["win", "mac"]) $(k).addEventListener("click", () => said("بينزل دلوقتي.", AFTER[k]));

  const load = (file) => fetch(file).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
  load("../shop.json").then((shop) => {
    const plans = (shop.plans || {})["as-grab-plugin"] || [];
    const one = plans.filter((p) => !/-\d$/.test(p.id));
    const more = one.map((p) => [p.name, plans.filter((x) => x.id.startsWith(p.id + "-")).map((x) => `${x.name.split("·").pop().trim()} ${x.price}`)]).filter(([, list]) => list.length);
    if (!one.length) return;
    $("plans").replaceChildren(...one.map((p) => {
      const box = el("div", "");
      box.className = "plan";
      box.append(el("b", p.name), el("strong", p.price), el("span", p.id === "lifetime" ? "تدفع مرة واحدة، والتحديثات ببلاش" : "جهاز واحد، والتحديثات ببلاش"));
      return box;
    }));
    $("more").textContent = more.map(([name, list]) => `${name} لأكتر من جهاز: ${list.join("، ")}.`).join(" ");
    $("prices").hidden = false;
    if (!$("said").childNodes.length) said(one.map((p) => `${p.name} ${p.price}`).join("، أو ") + ".", "");
  }).catch((e) => console.warn("prices:", e.message));       // the page works without them
  load("../catalog.json").then((c) => {
    const app = c.apps.find((a) => a.id === "as-grab-plugin");
    if (app) $("ver").textContent = "النسخة " + app.platforms.windows.version + ".";
  }).catch((e) => console.warn("version:", e.message));
})();
