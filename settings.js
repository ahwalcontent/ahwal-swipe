/*!
 * جميع الحقوق محفوظة © 2026 صحيفة أحوال الإلكترونية — عبدالله بن صالح بن خميس الكناني
 * يُمنع نسخ هذا البرنامج أو إعادة استخدامه أو توزيعه دون إذن كتابي من المالك.
 */
/* أحوال — لوحة المحررين: إعدادات المظهر (الألوان، الوضع، الشعار، الخط، الأقسام، العاجل، البانر).
   تُحفظ في /api/settings (عامل Cloudflare + KV) ويطبّقها التطبيق فوراً لكل القراء. */
(function () {
  "use strict";

  var API = "/api/settings";
  var WP = "https://ahwal.sa/wp-json/wp/v2";
  var STORE_KEY = "ahwal-editor-auth";
  var ROLES = ["administrator", "editor"];
  var DEFAULT_COLORS = { primary: "#1a8a96", accent: "#c60000", background: "#071422", backgroundLight: "#eef2f6" };
  var FONTS = [
    ["default", "الافتراضي (IBM Plex + نوتو كوفي)", '"IBM Plex Sans Arabic"'],
    ["ibm-plex", "IBM Plex Sans Arabic", '"IBM Plex Sans Arabic"'],
    ["tajawal", "تجوّل Tajawal", '"Tajawal"'],
    ["cairo", "القاهرة Cairo", '"Cairo"'],
    ["noto-kufi", "نوتو كوفي Noto Kufi", '"Noto Kufi Arabic"'],
    ["almarai", "المراعي Almarai", '"Almarai"'],
    ["readex", "ريدكس Readex Pro", '"Readex Pro"'],
  ];
  var FONTS_CSS = "https://fonts.googleapis.com/css2?family=Tajawal:wght@400;700&family=Cairo:wght@400;700&family=Noto+Kufi+Arabic:wght@400;700&family=Almarai:wght@400;700&family=Readex+Pro:wght@400;600&family=IBM+Plex+Sans+Arabic:wght@400;600&display=swap";

  var state = { settings: null, cats: [], dirty: false, ready: false, checkedFor: "" };
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

  function auth() {
    try { var a = JSON.parse(localStorage.getItem(STORE_KEY) || "null"); return a && a.user && a.pass ? a : null; } catch (e) { return null; }
  }
  function authHeader() {
    var a = auth();
    if (!a) return {};
    var raw = a.user + ":" + a.pass.replace(/\s+/g, " ").trim();
    return { Authorization: "Basic " + btoa(String.fromCharCode.apply(null, Array.from(new TextEncoder().encode(raw)))) };
  }

  // ———————— الواجهة ————————
  var ICON_BACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m9 18 6-6-6-6"/></svg>';
  var ICON_BRUSH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.06 11.9 17.6 3.36a2.12 2.12 0 0 1 3 3l-8.54 8.54"/><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z"/></svg>';

  function colorRow(key, label) {
    return '<div class="st-color"><span>' + label + '</span><input type="color" data-color="' + key + '" aria-label="' + label + '">' +
      '<input type="text" id="st-hex-' + key + '" data-hex="' + key + '" dir="ltr" maxlength="7" placeholder="#rrggbb" aria-label="' + label + ' (رمز)">' +
      '<button type="button" class="st-mini" data-reset="' + key + '" title="الرجوع للون الافتراضي">افتراضي</button></div>';
  }
  function mediaRow(key, label, hint) {
    return '<div class="ed-field"><span>' + label + ' <small>' + hint + '</small></span>' +
      '<div class="st-media"><div class="st-thumb" id="st-' + key + '-thumb"></div><div class="st-media-ctl">' +
      '<input id="st-' + key + '" type="url" dir="ltr" placeholder="https://">' +
      '<div class="ed-media-actions"><label class="ed-btn ed-btn-ghost ed-btn-sm st-upload">رفع صورة<input type="file" accept="image/*" data-upload="' + key + '" hidden></label>' +
      '<button type="button" class="ed-btn ed-btn-ghost ed-btn-sm" data-clear="' + key + '">إزالة</button></div>' +
      '<div class="ed-progress hidden" id="st-' + key + '-prog"><span></span></div></div></div></div>';
  }

  function buildView() {
    var sec = document.createElement("section");
    sec.className = "ed-view";
    sec.id = "view-settings";
    sec.hidden = true;
    sec.innerHTML =
      '<div class="ed-bar"><button class="ed-btn ed-btn-ghost ed-btn-sm" id="st-back" type="button">' + ICON_BACK + '<span class="ed-hide-xs">مقالاتي</span></button>' +
      '<strong class="st-title">إعدادات المظهر</strong><span class="ed-autosave" id="st-note" aria-live="polite"></span><span class="ed-bar-gap"></span>' +
      '<button class="ed-btn ed-btn-ghost ed-btn-sm" id="st-reset" type="button">استعادة الافتراضي</button>' +
      '<button class="ed-btn ed-btn-primary ed-btn-sm" id="st-save" type="button">حفظ ونشر</button></div>' +
      '<div class="ed-alert hidden" id="st-alert" role="alert"></div>' +
      '<div class="st-grid"><form class="st-form" id="st-form" autocomplete="off" onsubmit="return false">' +

      '<div class="ed-panel st-card"><h2>الهوية</h2>' +
      '<label class="ed-field"><span>اسم التطبيق <small>(يظهر في عنوان الصفحة وشاشة التحميل)</small></span><input id="st-appName" type="text" maxlength="60" placeholder="أحوال"></label>' +
      mediaRow("logoUrl", "الشعار", "(رابط صورة أو رفعها لمكتبة الموقع، يُفضّل PNG بخلفية شفافة)") + '</div>' +

      '<div class="ed-panel st-card"><h2>الألوان والوضع</h2>' +
      '<div class="ed-field"><span>الوضع الافتراضي</span><div class="st-seg" id="st-theme">' +
      '<button type="button" data-theme="dark">داكن</button><button type="button" data-theme="light">فاتح</button><button type="button" data-theme="auto">تلقائي حسب الجوال</button></div></div>' +
      colorRow("primary", "اللون الأساسي (الأزرار)") + colorRow("accent", "لون التمييز (التصنيفات والعاجل)") +
      colorRow("background", "الخلفية في الوضع الداكن") + colorRow("backgroundLight", "الخلفية في الوضع الفاتح") + '</div>' +

      '<div class="ed-panel st-card"><h2>الخط</h2>' +
      '<div class="st-fonts" id="st-fonts">' + FONTS.map(function (f) {
        return '<button type="button" data-font="' + f[0] + '" style="font-family:' + esc(f[2]) + ',system-ui"><b>' + esc(f[1]) + '</b><span>صحيفة أحوال الإلكترونية ١٢٣</span></button>';
      }).join("") + '</div>' +
      '<label class="ed-field st-range"><span>حجم الخط الأساسي <small id="st-fs-val">100٪</small></span><input id="st-fontScale" type="range" min="85" max="130" step="5" value="100"></label></div>' +

      '<div class="ed-panel st-card"><h2>الأقسام</h2>' +
      '<label class="ed-switch"><input type="checkbox" id="st-sec-on"> إظهار شريط الأقسام أعلى الموجز</label>' +
      '<label class="ed-field"><span>اسم زر «الكل»</span><input id="st-sec-all" type="text" maxlength="30" placeholder="الكل"></label>' +
      '<ol class="st-secs" id="st-secs"></ol>' +
      '<div class="st-add"><select id="st-cat-pick" aria-label="اختر تصنيفاً من الموقع"><option value="">جاري تحميل تصنيفات الموقع…</option></select>' +
      '<button type="button" class="ed-btn ed-btn-ghost ed-btn-sm" id="st-cat-add">إضافة</button></div>' +
      '<p class="ed-hint">الترتيب هنا هو ترتيب الأقسام في التطبيق. عند اختيار قسم يعرض الموجز أخبار ذلك التصنيف فقط.</p></div>' +

      '<div class="ed-panel st-card"><h2>شريط الأخبار العاجلة</h2>' +
      '<label class="ed-switch"><input type="checkbox" id="st-tk-on"> تفعيل شريط العاجل</label>' +
      '<label class="ed-field"><span>العنوان الجانبي</span><input id="st-tk-label" type="text" maxlength="20" placeholder="عاجل"></label>' +
      '<label class="ed-field"><span>نص الخبر</span><textarea id="st-tk-text" rows="2" maxlength="300"></textarea></label>' +
      '<label class="ed-field"><span>الرابط <small>(اختياري)</small></span><input id="st-tk-url" type="url" dir="ltr" placeholder="https://ahwal.sa/..."></label></div>' +

      '<div class="ed-panel st-card"><h2>البانر الإعلاني</h2>' +
      '<label class="ed-switch"><input type="checkbox" id="st-bn-on"> إظهار البانر أسفل الموجز</label>' +
      mediaRow("bannerImage", "صورة البانر", "(عرض عريض، مثل 1200×200)") +
      '<label class="ed-field"><span>رابط البانر <small>(اختياري)</small></span><input id="st-bn-url" type="url" dir="ltr" placeholder="https://"></label>' +
      '<label class="ed-field"><span>وصف الصورة</span><input id="st-bn-alt" type="text" maxlength="120" placeholder="إعلان"></label></div>' +
      '<p class="ed-hint" id="st-meta"></p></form>' +

      '<aside class="st-preview"><div class="ed-preview-head"><span>معاينة مباشرة</span><button type="button" class="ed-btn ed-btn-ghost ed-btn-sm" id="st-reload">تحديث</button></div>' +
      '<div class="ed-phone"><iframe id="st-frame" title="معاينة التطبيق" src="about:blank"></iframe></div>' +
      '<p class="ed-hint">المعاينة لا تُنشر للقراء إلا بعد «حفظ ونشر».</p></aside></div>';
    var main = document.querySelector(".ed-main");
    main.appendChild(sec);
  }

  function injectEntry() {
    var head = document.querySelector("#view-list .ed-list-head");
    if (!head || $("st-open")) return;
    var b = document.createElement("button");
    b.type = "button";
    b.id = "st-open";
    b.className = "ed-btn ed-btn-ghost hidden";
    b.innerHTML = ICON_BRUSH + " المظهر";
    b.title = "إعدادات مظهر التطبيق";
    var wrap = document.createElement("div");
    wrap.className = "st-head-actions";
    var nb = $("new-btn");
    head.insertBefore(wrap, nb);
    wrap.appendChild(b);
    wrap.appendChild(nb);
    b.addEventListener("click", open);
  }

  async function checkRole() {
    var a = auth();
    var key = a ? a.user : "";
    if (key === state.checkedFor) return;
    state.checkedFor = key;
    var btn = $("st-open");
    if (!a || !btn) { if (btn) btn.classList.add("hidden"); return; }
    try {
      var res = await fetch(WP + "/users/me?context=edit&_fields=roles", { headers: Object.assign({ Accept: "application/json" }, authHeader()), cache: "no-store", credentials: "omit" });
      var me = res.ok ? await res.json() : null;
      var ok = !!(me && Array.isArray(me.roles) && me.roles.some(function (r) { return ROLES.indexOf(r) >= 0; }));
      btn.classList.toggle("hidden", !ok);
    } catch (e) { btn.classList.add("hidden"); }
  }

  // ———————— الحالة ↔ النموذج ————————
  function fill(s) {
    s = s || {};
    var c = s.colors || {}, sec = s.sections || {}, t = s.ticker || {}, b = s.banner || {};
    $("st-appName").value = s.appName || "";
    $("st-logoUrl").value = s.logoUrl || "";
    setTheme(s.theme || "dark");
    Object.keys(DEFAULT_COLORS).forEach(function (k) { setColor(k, c[k] || ""); });
    setFont(s.font || "default");
    $("st-fontScale").value = s.fontScale || 100;
    $("st-sec-on").checked = !!sec.enabled;
    $("st-sec-all").value = sec.allLabel || "";
    state.sections = (sec.items || []).slice();
    renderSections();
    $("st-tk-on").checked = !!t.enabled;
    $("st-tk-label").value = t.label || "";
    $("st-tk-text").value = t.text || "";
    $("st-tk-url").value = t.url || "";
    $("st-bn-on").checked = !!b.enabled;
    $("st-bannerImage").value = b.image || "";
    $("st-bn-url").value = b.url || "";
    $("st-bn-alt").value = b.alt || "";
    $("st-meta").textContent = s.updatedAt ? "آخر حفظ: " + new Intl.DateTimeFormat("ar-SA", { timeZone: "Asia/Riyadh", dateStyle: "medium", timeStyle: "short" }).format(new Date(s.updatedAt)) + (s.updatedBy ? " — " + s.updatedBy : "") : "لم تُحفظ إعدادات بعد، التطبيق يعمل بالمظهر الافتراضي.";
    refreshUi();
  }

  function collect() {
    var colors = {};
    Object.keys(DEFAULT_COLORS).forEach(function (k) { colors[k] = $("st-hex-" + k).value.trim().toLowerCase(); });
    return {
      appName: $("st-appName").value.trim(),
      logoUrl: $("st-logoUrl").value.trim(),
      theme: document.querySelector("#st-theme .is-on").getAttribute("data-theme"),
      colors: colors,
      font: document.querySelector("#st-fonts .is-on").getAttribute("data-font"),
      fontScale: Number($("st-fontScale").value) || 100,
      sections: { enabled: $("st-sec-on").checked, allLabel: $("st-sec-all").value.trim(), items: state.sections.slice() },
      ticker: { enabled: $("st-tk-on").checked, label: $("st-tk-label").value.trim(), text: $("st-tk-text").value.trim(), url: $("st-tk-url").value.trim() },
      banner: { enabled: $("st-bn-on").checked, image: $("st-bannerImage").value.trim(), url: $("st-bn-url").value.trim(), alt: $("st-bn-alt").value.trim() },
    };
  }

  function setTheme(v) { document.querySelectorAll("#st-theme button").forEach(function (b) { b.classList.toggle("is-on", b.getAttribute("data-theme") === v); }); }
  function setFont(v) {
    var found = false;
    document.querySelectorAll("#st-fonts button").forEach(function (b) { var on = b.getAttribute("data-font") === v; b.classList.toggle("is-on", on); found = found || on; });
    if (!found) setFont("default");
  }
  function setColor(k, v) {
    var hex = /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : "";
    var hexInput = document.querySelector('[data-hex="' + k + '"]');
    hexInput.value = hex;
    document.querySelector('[data-color="' + k + '"]').value = hex || DEFAULT_COLORS[k];
  }

  function refreshUi() {
    $("st-fs-val").textContent = String($("st-fontScale").value).replace(/\d/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[d]; }) + "٪";
    ["logoUrl", "bannerImage"].forEach(function (k) {
      var u = $("st-" + k).value.trim();
      var th = $("st-" + k + "-thumb");
      th.innerHTML = /^https:\/\//.test(u) ? '<img alt="" src="' + esc(u) + '">' : "<span>لا توجد صورة</span>";
    });
  }

  function renderSections() {
    var ol = $("st-secs");
    if (!state.sections.length) { ol.innerHTML = '<li class="st-empty">لا توجد أقسام مختارة، أضف من القائمة بالأسفل.</li>'; return; }
    ol.innerHTML = state.sections.map(function (x, i) {
      return '<li><span class="st-sec-name">' + esc(x.name) + '</span>' +
        '<button type="button" class="st-mini" data-up="' + i + '"' + (i === 0 ? " disabled" : "") + ' aria-label="أعلى">▲</button>' +
        '<button type="button" class="st-mini" data-down="' + i + '"' + (i === state.sections.length - 1 ? " disabled" : "") + ' aria-label="أسفل">▼</button>' +
        '<button type="button" class="st-mini st-del" data-del="' + i + '" aria-label="حذف">✕</button></li>';
    }).join("");
    renderCatPicker();
  }
  function renderCatPicker() {
    var sel = $("st-cat-pick");
    if (!state.cats.length) return;
    var chosen = new Set(state.sections.map(function (x) { return x.id; }));
    sel.innerHTML = '<option value="">اختر تصنيفاً من الموقع…</option>' + state.cats.filter(function (c) { return !chosen.has(c.id); }).map(function (c) {
      return '<option value="' + c.id + '">' + esc(c.name) + " (" + c.count + ")</option>";
    }).join("");
  }
  async function loadCats() {
    try {
      var all = [];
      for (var page = 1; page <= 3; page++) {
        var r = await fetch(WP + "/categories?per_page=100&orderby=count&order=desc&hide_empty=true&_fields=id,name,count&page=" + page, { credentials: "omit" });
        if (!r.ok) break;
        var data = await r.json();
        all = all.concat(data);
        if (data.length < 100) break;
      }
      var t = document.createElement("textarea");
      state.cats = all.map(function (c) { t.innerHTML = c.name; return { id: c.id, name: t.value, count: c.count }; });
      renderCatPicker();
    } catch (e) {
      $("st-cat-pick").innerHTML = '<option value="">تعذّر تحميل التصنيفات</option>';
    }
  }

  // ———————— المعاينة ————————
  var pvTimer = 0;
  function pushPreview() {
    clearTimeout(pvTimer);
    pvTimer = setTimeout(function () {
      var f = $("st-frame");
      if (f && f.contentWindow) f.contentWindow.postMessage({ type: "ahwal-settings-preview", settings: collect() }, location.origin);
    }, 120);
  }
  window.addEventListener("message", function (e) {
    if (e.origin === location.origin && e.data && e.data.type === "ahwal-preview-ready") pushPreview();
  });

  function changed() { state.dirty = true; $("st-note").textContent = "تغييرات غير محفوظة"; refreshUi(); pushPreview(); }

  // ———————— الرفع إلى مكتبة الموقع ————————
  function upload(key, file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { alert("اختر ملف صورة."); return; }
    var prog = $("st-" + key + "-prog");
    prog.classList.remove("hidden");
    var xhr = new XMLHttpRequest();
    xhr.open("POST", WP + "/media");
    var h = authHeader();
    Object.keys(h).forEach(function (k) { xhr.setRequestHeader(k, h[k]); });
    xhr.setRequestHeader("Content-Type", file.type);
    var name = (file.name || "image").replace(/[^\w.\-]+/g, "-").slice(-80) || "image.png";
    xhr.setRequestHeader("Content-Disposition", 'attachment; filename="app-' + key + "-" + name + '"');
    xhr.upload.onprogress = function (e) { if (e.lengthComputable) prog.firstChild.style.width = Math.round(e.loaded / e.total * 100) + "%"; };
    xhr.onloadend = function () {
      prog.classList.add("hidden");
      prog.firstChild.style.width = "0";
      var data = null; try { data = JSON.parse(xhr.responseText); } catch (e) { data = null; }
      if (xhr.status >= 200 && xhr.status < 300 && data && data.source_url) {
        $("st-" + key).value = data.source_url;
        changed();
      } else {
        showAlert(xhr.status === 403 || xhr.status === 401 ? "صلاحيتك لا تسمح برفع الصور إلى مكتبة الموقع." : "تعذّر رفع الصورة. حاول مرة أخرى أو الصق رابطها.");
      }
    };
    xhr.send(file);
  }

  function showAlert(text, info) {
    var el = $("st-alert");
    if (!text) { el.classList.add("hidden"); return; }
    el.textContent = text;
    el.classList.toggle("is-info", !!info);
    el.classList.remove("hidden");
  }

  // ———————— فتح / حفظ ————————
  var prevView = null;
  async function open() {
    if (!state.ready) init();
    prevView = Array.prototype.find.call(document.querySelectorAll(".ed-main > .ed-view"), function (v) { return !v.hidden; });
    document.querySelectorAll(".ed-main > .ed-view").forEach(function (v) { v.hidden = v.id !== "view-settings"; });
    window.scrollTo(0, 0);
    showAlert("");
    $("st-note").textContent = "جاري التحميل…";
    var f = $("st-frame");
    if (f.getAttribute("src") === "about:blank") f.setAttribute("src", "./?preview=1");
    try {
      var r = await fetch(API, { cache: "no-store" });
      state.settings = r.ok ? await r.json() : {};
    } catch (e) { state.settings = {}; showAlert("تعذّر قراءة الإعدادات الحالية، يمكنك المتابعة وسيُحفظ ما تختاره."); }
    fill(state.settings);
    state.dirty = false;
    $("st-note").textContent = "";
    pushPreview();
  }
  function close() {
    if (state.dirty && !confirm("لديك تغييرات غير محفوظة. الخروج بدون حفظ؟")) return;
    state.dirty = false;
    $("view-settings").hidden = true;
    (prevView && prevView.id !== "view-settings" ? prevView : $("view-list")).hidden = false;
  }
  async function save() {
    var btn = $("st-save");
    btn.disabled = true;
    showAlert("");
    $("st-note").textContent = "جاري الحفظ…";
    try {
      var res = await fetch(API, { method: "PUT", headers: Object.assign({ "Content-Type": "application/json" }, authHeader()), body: JSON.stringify(collect()), cache: "no-store" });
      var data = null; try { data = await res.json(); } catch (e) { data = null; }
      if (!res.ok) throw new Error((data && data.message) || "تعذّر الحفظ (" + res.status + ").");
      state.settings = data;
      fill(data);
      state.dirty = false;
      $("st-note").textContent = "تم الحفظ ✓";
      showAlert("تم نشر المظهر الجديد. يظهر للقراء خلال دقيقة تقريباً.", true);
      try { localStorage.setItem("ahwal-settings-v1", JSON.stringify(data)); } catch (e) { /* */ }
    } catch (e) {
      $("st-note").textContent = "";
      showAlert(e.message || "تعذّر الحفظ.");
    } finally {
      btn.disabled = false;
    }
  }

  function init() {
    state.ready = true;
    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = FONTS_CSS;
    document.head.appendChild(link);
    var form = $("st-form");
    form.addEventListener("input", function (e) {
      var k = e.target.getAttribute("data-color");
      if (k) { $("st-hex-" + k).value = e.target.value; }
      var hk = e.target.getAttribute("data-hex");
      if (hk && /^#[0-9a-f]{6}$/i.test(e.target.value)) document.querySelector('[data-color="' + hk + '"]').value = e.target.value;
      changed();
    });
    form.addEventListener("change", function (e) {
      var up = e.target.getAttribute("data-upload");
      if (up) { upload(up, e.target.files && e.target.files[0]); e.target.value = ""; }
    });
    form.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      var v;
      if ((v = b.getAttribute("data-theme"))) { setTheme(v); changed(); }
      else if ((v = b.getAttribute("data-font"))) { setFont(v); changed(); }
      else if ((v = b.getAttribute("data-reset"))) { setColor(v, ""); changed(); }
      else if ((v = b.getAttribute("data-clear"))) { $("st-" + v).value = ""; changed(); }
      else if (b.hasAttribute("data-up")) { var i = +b.getAttribute("data-up"); state.sections.splice(i - 1, 0, state.sections.splice(i, 1)[0]); renderSections(); changed(); }
      else if (b.hasAttribute("data-down")) { var j = +b.getAttribute("data-down"); state.sections.splice(j + 1, 0, state.sections.splice(j, 1)[0]); renderSections(); changed(); }
      else if (b.hasAttribute("data-del")) { state.sections.splice(+b.getAttribute("data-del"), 1); renderSections(); changed(); }
      else if (b.id === "st-cat-add") {
        var id = Number($("st-cat-pick").value);
        var c = state.cats.find(function (x) { return x.id === id; });
        if (c && state.sections.length < 20) { state.sections.push({ id: c.id, name: c.name }); if (!$("st-sec-on").checked) $("st-sec-on").checked = true; renderSections(); changed(); }
      }
    });
    $("st-back").addEventListener("click", close);
    $("st-save").addEventListener("click", save);
    $("st-reset").addEventListener("click", function () {
      if (!confirm("استعادة المظهر الافتراضي في النموذج؟ لن يُنشر إلا بعد «حفظ ونشر».")) return;
      fill({ updatedAt: state.settings && state.settings.updatedAt, updatedBy: state.settings && state.settings.updatedBy });
      changed();
    });
    $("st-reload").addEventListener("click", function () { $("st-frame").contentWindow.location.reload(); });
    window.addEventListener("beforeunload", function (e) { if (state.dirty && !$("view-settings").hidden) { e.preventDefault(); e.returnValue = ""; } });
    loadCats();
  }

  buildView();
  injectEntry();
  var list = $("view-list");
  if (list) new MutationObserver(function () { if (!list.hidden) checkRole(); }).observe(list, { attributes: true, attributeFilter: ["hidden"] });
  window.addEventListener("storage", function (e) { if (e.key === STORE_KEY) { state.checkedFor = null; checkRole(); } });
  checkRole();
})();
