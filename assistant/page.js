"use strict";
// Knows the visitor's computer, starts the right download, and puts its steps first. On a phone it offers the link to send.
(() => {
  const $ = (id) => document.getElementById(id);
  const ua = navigator.userAgent;
  const os = /Windows NT/.test(ua) ? "win" : /Macintosh/.test(ua) && navigator.maxTouchPoints < 2 ? "mac" : /Android|iPhone|iPad|Mobile|Macintosh/.test(ua) ? "phone" : "";
  if (os === "win" || os === "mac") {
    const mine = $(os), other = $(os === "win" ? "mac" : "win");
    other.classList.add("other");
    mine.after(other);
    const steps = $("steps-" + os);
    steps.parentNode.insertBefore(steps, document.querySelector("section"));
    $("steps-" + (os === "win" ? "mac" : "win")).hidden = true;
    other.addEventListener("click", () => { $("steps-win").hidden = $("steps-mac").hidden = false; });
    // "?view" shows the page without downloading (a link for reading only).
    if (!/[?&]view\b/.test(location.search)) {
      $("said").textContent = "التحميل هيبدأ لوحده… لو ماحصلش، دوس الزرار.";
      setTimeout(() => { location.href = mine.href; }, 900);
    }
    mine.addEventListener("click", () => { $("said").textContent = "بينزل دلوقتي. الخطوات تحت."; });
  } else if (os === "phone") {
    $("computer").hidden = true;
    $("phone").hidden = false;
    $("copy").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText("https://ahmedsartist-ux.github.io/assistant/"); $("said").textContent = "اللينك اتنسخ."; }
      catch (_) { $("said").textContent = "اللينك: ahmedsartist-ux.github.io/assistant"; }
    });
  }
  fetch("../catalog.json").then((r) => r.json()).then((c) => {
    const p = c.apps.find((a) => a.id === "as-assistant").platforms;
    $("ver").textContent = "النسخة " + p.windows.version;
    const size = p.windows.downloads[0].size;
    if (size) document.querySelector("[data-size=windows]").textContent = "، " + Math.round(size / 1e6) + " ميجا";
  }).catch(() => {});   // the page works without it
})();
