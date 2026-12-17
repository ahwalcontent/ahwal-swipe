/*!
 * جميع الحقوق محفوظة © 2026 صحيفة أحوال الإلكترونية — عبدالله بن صالح بن خميس الكناني
 * يُمنع نسخ هذا البرنامج أو إعادة استخدامه أو توزيعه دون إذن كتابي من المالك.
 */
/* أحوال — تطبيق إعدادات المظهر من /api/settings (مع نسخة محفوظة محلياً حتى لا يتأخر الموجز أبداً) */
(function () {
  "use strict";

  var CACHE_KEY = "ahwal-settings-v1";
  var API = "/api/settings";
  var root = document.documentElement;
  var HEX = /^#[0-9a-f]{6}$/i;
  var FONTS = {
    "ibm-plex": { family: '"IBM Plex Sans Arabic"' },
    "tajawal": { family: '"Tajawal"', css: "Tajawal:wght@400;500;700;800" },
    "cairo": { family: '"Cairo"', css: "Cairo:wght@400;600;700;800" },
    "noto-kufi": { family: '"Noto Kufi Arabic"', css: "Noto+Kufi+Arabic:wght@400;500;600;700;800" },
    "almarai": { family: '"Almarai"', css: "Almarai:wght@400;700;800" },
    "readex": { family: '"Readex Pro"', css: "Readex+Pro:wght@400;500;600;700" },
  };
  var DEFAULT_TITLE = document.title;
  var current = {};
  var mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  function $(id) { return document.getElementById(id); }
  function obj(v) { return v && typeof v === "object" ? v : {}; }
  function safeUrl(v) {
    if (typeof v !== "string" || !v) return "";
    try { var u = new URL(v, location.href); return /^https?:$/.test(u.protocol) ? u.href : ""; } catch (e) { return ""; }
  }
  function setVar(name, value) {
    if (value) root.style.setProperty(name, value); else root.style.removeProperty(name);
  }

  function applyTheme(mode) {
    var m = mode === "auto" ? (mq && mq.matches ? "dark" : "light") : mode;
    if (m === "light") root.setAttribute("data-theme", "light"); else root.removeAttribute("data-theme");
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", getComputedStyle(root).getPropertyValue("--navy").trim() || "#071422");
    var cs = document.querySelector('meta[name="color-scheme"]');
    if (cs) cs.setAttribute("content", m === "light" ? "light" : "dark");
  }

  function applyColors(c) {
    var p = HEX.test(c.primary || "") ? c.primary : "";
    var a = HEX.test(c.accent || "") ? c.accent : "";
    var bg = HEX.test(c.background || "") ? c.background : "";
    var bgl = HEX.test(c.backgroundLight || "") ? c.backgroundLight : "";
    setVar("--teal", p);
    setVar("--teal-dark", p && "color-mix(in srgb, " + p + ", #000 16%)");
    setVar("--teal-light", p && "color-mix(in srgb, " + p + ", #fff 45%)");
    setVar("--red", a);
    setVar("--bg-dark", bg);
    setVar("--bg-light", bgl);
  }

  function applyFont(key, scale) {
    var f = FONTS[key];
    if (f && f.css && !document.querySelector('link[data-font="' + key + '"]')) {
      var l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = "https://fonts.googleapis.com/css2?family=" + f.css + "&display=swap";
      l.setAttribute("data-font", key);
      document.head.appendChild(l);
    }
    var stack = f ? f.family + ', "Tajawal", system-ui, sans-serif' : "";
    setVar("--font-body", stack);
    setVar("--font-head", stack);
    var s = Number(scale);
    setVar("--fs", s && s !== 100 && s >= 85 && s <= 130 ? String(s / 100) : "");
  }

  function applyBrand(s) {
    var name = typeof s.appName === "string" ? s.appName.trim() : "";
    var logo = safeUrl(s.logoUrl);
    document.title = name ? name + " — موجز السحب" : DEFAULT_TITLE;
    document.querySelectorAll(".brand img, .loader-mark").forEach(function (img) {
      if (!img.dataset.defaultSrc) img.dataset.defaultSrc = img.getAttribute("src");
      img.setAttribute("src", logo || img.dataset.defaultSrc);
      if (name) img.setAttribute("alt", name);
    });
    var lp = document.querySelector(".loader p");
    if (lp) { if (!lp.dataset.defaultText) lp.dataset.defaultText = lp.textContent; lp.textContent = name || lp.dataset.defaultText; }
  }

  function stack() {
    var el = $("top-stack");
    if (!el) {
      el = document.createElement("div");
      el.id = "top-stack";
      el.className = "top-stack";
      var app = $("app");
      var dots = $("dots");
      if (app) app.insertBefore(el, dots || null);
    }
    return el;
  }

  function applyTicker(t) {
    var host = stack();
    var el = $("ticker");
    var on = t.enabled && typeof t.text === "string" && t.text.trim();
    if (!on) { if (el) el.remove(); return; }
    if (!el) {
      el = document.createElement("div");
      el.id = "ticker";
      el.className = "ticker";
      el.setAttribute("role", "marquee");
      host.insertBefore(el, host.firstChild);
    }
    var link = safeUrl(t.url);
    var label = (typeof t.label === "string" && t.label.trim()) || "عاجل";
    el.innerHTML = '<span class="ticker-label"></span><div class="ticker-track"><' + (link ? 'a target="_blank" rel="noopener"' : "span") + ' class="ticker-text"></' + (link ? "a" : "span") + "></div>";
    el.querySelector(".ticker-label").textContent = label;
    var tx = el.querySelector(".ticker-text");
    tx.textContent = t.text.trim();
    if (link) tx.setAttribute("href", link);
    requestAnimationFrame(function () {
      var track = el.querySelector(".ticker-track");
      if (!track) return;
      var w = track.clientWidth, tw = tx.scrollWidth;
      tx.style.setProperty("--track-w", w + "px");
      tx.style.animationDuration = Math.max(8, (w + tw) / 55) + "s";
    });
  }

  var activeSection = null;
  function applySections(sec) {
    var host = stack();
    var el = $("sections");
    var list = (Array.isArray(sec.items) ? sec.items : []).filter(function (x) { return x && x.id && x.name; });
    if (!sec.enabled || !list.length) {
      if (el) el.remove();
      if (activeSection != null) selectSection(null);
      return;
    }
    if (!el) {
      el = document.createElement("nav");
      el.id = "sections";
      el.className = "sections";
      el.setAttribute("aria-label", "الأقسام");
      host.appendChild(el);
      el.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-cat]");
        if (!b) return;
        var id = b.getAttribute("data-cat") ? Number(b.getAttribute("data-cat")) : null;
        if (id === activeSection) return;
        selectSection(id);
      });
    }
    if (activeSection != null && !list.some(function (x) { return Number(x.id) === activeSection; })) selectSection(null);
    var allLabel = (typeof sec.allLabel === "string" && sec.allLabel.trim()) || "الكل";
    el.innerHTML = "";
    [{ id: "", name: allLabel }].concat(list).forEach(function (x) {
      var b = document.createElement("button");
      b.type = "button";
      b.setAttribute("data-cat", String(x.id));
      b.textContent = x.name;
      if ((x.id === "" && activeSection == null) || Number(x.id) === activeSection) b.className = "is-on";
      el.appendChild(b);
    });
  }
  function selectSection(id) {
    activeSection = id;
    window.AHWAL_CATEGORY = id;
    var el = $("sections");
    if (el) el.querySelectorAll("button").forEach(function (b) {
      var v = b.getAttribute("data-cat");
      b.classList.toggle("is-on", v === "" ? id == null : Number(v) === id);
    });
    window.dispatchEvent(new CustomEvent("ahwal:section", { detail: { id: id } }));
  }

  function applyBanner(b) {
    var app = $("app");
    var el = $("promo");
    var img = safeUrl(b.image);
    var dismissed = false;
    try { dismissed = sessionStorage.getItem("ahwal-promo-closed") === img; } catch (e) { /* */ }
    if (!b.enabled || !img || dismissed) {
      if (el) el.remove();
      if (app) app.classList.remove("has-promo");
      return;
    }
    if (!el) {
      el = document.createElement("aside");
      el.id = "promo";
      el.className = "promo";
      if (app) app.appendChild(el);
    }
    var link = safeUrl(b.url);
    el.innerHTML = (link ? '<a target="_blank" rel="noopener sponsored">' : "<div>") + "<img alt=\"\">" + (link ? "</a>" : "</div>") +
      '<button type="button" aria-label="إغلاق الإعلان">×</button>';
    if (link) el.querySelector("a").setAttribute("href", link);
    var im = el.querySelector("img");
    im.setAttribute("src", img);
    im.setAttribute("alt", (typeof b.alt === "string" && b.alt) || "إعلان");
    el.querySelector("button").addEventListener("click", function () {
      try { sessionStorage.setItem("ahwal-promo-closed", img); } catch (e) { /* */ }
      el.remove();
      if (app) app.classList.remove("has-promo");
    });
    if (app) app.classList.add("has-promo");
  }

  function apply(s) {
    s = obj(s);
    current = s;
    try {
      applyColors(obj(s.colors));
      applyTheme(s.theme === "light" || s.theme === "auto" ? s.theme : "dark");
      applyFont(s.font, s.fontScale);
      applyBrand(s);
      applyTicker(obj(s.ticker));
      applySections(obj(s.sections));
      applyBanner(obj(s.banner));
      var host = $("top-stack");
      if (host) host.hidden = !host.children.length;
    } catch (e) { /* لا يكسر الإعداد الخاطئ التطبيق أبداً */ }
  }

  if (mq && mq.addEventListener) mq.addEventListener("change", function () { if (current.theme === "auto") applyTheme("auto"); });

  var preview = /[?&]preview=1\b/.test(location.search);
  function boot() {
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem(CACHE_KEY) || "null"); } catch (e) { cached = null; }
    if (cached) apply(cached);
    if (preview) {
      window.addEventListener("message", function (e) {
        if (e.origin !== location.origin || !e.data || e.data.type !== "ahwal-settings-preview") return;
        apply(e.data.settings);
      });
      if (window.parent !== window) window.parent.postMessage({ type: "ahwal-preview-ready" }, location.origin);
    }
    var ctrl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 5000);
    fetch(API, { cache: "no-cache", signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (s) {
        if (!s || typeof s !== "object") return;
        var text = JSON.stringify(s);
        try { localStorage.setItem(CACHE_KEY, text); } catch (e) { /* */ }
        if (!preview && text !== JSON.stringify(cached)) apply(s);
        if (preview && !cached) apply(s);
      })
      .catch(function () { /* بلا اتصال: تبقى النسخة المحفوظة */ })
      .then(function () { clearTimeout(timer); });
  }

  window.AHWAL_CATEGORY = null;
  window.AhwalTheme = { apply: apply };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
