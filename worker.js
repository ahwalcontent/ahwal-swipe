/*!
 * جميع الحقوق محفوظة © 2026 صحيفة أحوال الإلكترونية — عبدالله بن صالح بن خميس الكناني
 * يُمنع نسخ هذا البرنامج أو إعادة استخدامه أو توزيعه دون إذن كتابي من المالك.
 */
/* أحوال — عامل Cloudflare: يخدم ملفات التطبيق، وواجهة إعدادات المظهر /api/settings (تخزين KV).
   القراءة عامة، والحفظ لمدير/محرر في ahwal.sa فقط (يُتحقق من كلمة مرور التطبيق عبر واجهة ووردبريس). */
const KEY = "settings";
const WP_ME = "https://ahwal.sa/wp-json/wp/v2/users/me?context=edit&_fields=id,name,roles";
const ALLOWED_ROLES = ["administrator", "editor"];
const FONTS = ["default", "ibm-plex", "tajawal", "cairo", "noto-kufi", "almarai", "readex"];
const HEX = /^#[0-9a-f]{6}$/i;

const json = (data, status = 200, extra = {}) =>
  new Response(typeof data === "string" ? data : JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "x-content-type-options": "nosniff", ...extra },
  });
const err = (status, code, message) => json({ code, message }, status, { "cache-control": "no-store" });

const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const str = (v, max) => (typeof v === "string" ? v.replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max) : "");
const color = (v) => (HEX.test(v || "") ? v.toLowerCase() : "");
const url = (v) => {
  const s = str(v, 1000);
  if (!s) return "";
  try { const u = new URL(s); return u.protocol === "https:" ? u.href : ""; } catch { return ""; }
};

export function sanitize(input) {
  const s = obj(input), c = obj(s.colors), sec = obj(s.sections), t = obj(s.ticker), b = obj(s.banner);
  const scale = Math.round(Number(s.fontScale) || 100);
  const seen = new Set();
  return {
    version: 1,
    appName: str(s.appName, 60),
    logoUrl: url(s.logoUrl),
    theme: ["light", "dark", "auto"].includes(s.theme) ? s.theme : "dark",
    colors: { primary: color(c.primary), accent: color(c.accent), background: color(c.background), backgroundLight: color(c.backgroundLight) },
    font: FONTS.includes(s.font) ? s.font : "default",
    fontScale: Math.min(130, Math.max(85, scale)),
    sections: {
      enabled: !!sec.enabled,
      allLabel: str(sec.allLabel, 30),
      items: (Array.isArray(sec.items) ? sec.items : [])
        .map((x) => ({ id: Math.trunc(Number(obj(x).id)) || 0, name: str(obj(x).name, 40) }))
        .filter((x) => x.id > 0 && x.name && !seen.has(x.id) && seen.add(x.id))
        .slice(0, 20),
    },
    ticker: { enabled: !!t.enabled, label: str(t.label, 20), text: str(t.text, 300), url: url(t.url) },
    banner: { enabled: !!b.enabled, image: url(b.image), url: url(b.url), alt: str(b.alt, 120) },
  };
}

async function verifyEditor(request) {
  const auth = request.headers.get("authorization") || "";
  if (!/^Basic [A-Za-z0-9+/=]{4,1024}$/.test(auth)) return { error: err(401, "not_logged_in", "سجّل الدخول من لوحة المحررين أولاً.") };
  let res;
  try {
    res = await fetch(WP_ME, { headers: { Authorization: auth, Accept: "application/json", "User-Agent": "ahwal-swipe-settings/1.0" } });
  } catch {
    return { error: err(502, "wp_unreachable", "تعذّر التحقق من الحساب عبر موقع أحوال.") };
  }
  if (!/json/i.test(res.headers.get("content-type") || "")) return { error: err(502, "wp_blocked", "موقع أحوال لم يرد بصيغة متوقعة، حاول لاحقاً.") };
  if (res.status === 401 || res.status === 403) return { error: err(401, "invalid_login", "بيانات الدخول غير صحيحة أو انتهت.") };
  if (!res.ok) return { error: err(502, "wp_error", "تعذّر التحقق من الحساب عبر موقع أحوال.") };
  const me = await res.json().catch(() => null);
  const roles = (me && Array.isArray(me.roles) && me.roles) || [];
  if (!roles.some((r) => ALLOWED_ROLES.includes(r))) return { error: err(403, "forbidden", "تعديل المظهر متاح للمدير ورئيس التحرير فقط.") };
  return { me };
}

async function settingsApi(request, env) {
  if (request.method === "GET" || request.method === "HEAD") {
    const raw = await env.SETTINGS.get(KEY, { cacheTtl: 60 });
    return json(raw || "{}", 200, { "cache-control": "public, max-age=30, stale-while-revalidate=300", "access-control-allow-origin": "*" });
  }
  if (request.method === "PUT") {
    const { me, error } = await verifyEditor(request);
    if (error) return error;
    const text = await request.text();
    if (text.length > 20000) return err(413, "too_large", "الإعدادات أكبر من المسموح.");
    let body;
    try { body = JSON.parse(text); } catch { return err(400, "bad_json", "صيغة الإعدادات غير صحيحة."); }
    const saved = { ...sanitize(body), updatedAt: new Date().toISOString(), updatedBy: str(me.name, 80) };
    await env.SETTINGS.put(KEY, JSON.stringify(saved));
    return json(saved, 200, { "cache-control": "no-store" });
  }
  return err(405, "method_not_allowed", "الطريقة غير مدعومة.");
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/settings") return settingsApi(request, env);
    if (pathname.startsWith("/api/")) return err(404, "not_found", "غير موجود.");
    return env.ASSETS.fetch(request);
  },
};
