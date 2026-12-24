// إدارة حسابات الموظفين. التفعيل الأول بكود مرة واحدة، وبعدها صاحب السيستم بس.
import { createClient } from "npm:@supabase/supabase-js@2";
const cors = { "Access-Control-Allow-Origin": "https://abdelsalamfarag614-byte.github.io", "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info", "Access-Control-Allow-Methods": "POST,OPTIONS", "Vary": "Origin" };
const out = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });
const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}").default;
const db = createClient(Deno.env.get("SUPABASE_URL")!, secret, { auth: { persistSession: false } });
const clean = (s: unknown) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");
// لازم تفضل زي اللي في db.js
const mail = (n: string) => "u" + [...new TextEncoder().encode(n)].map((b) => b.toString(16).padStart(2, "0")).join("") + "@abdelsalamfarag614-byte.github.io";
const hash = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

async function make(name: string, password: string, role: string) {
  const { data, error } = await db.auth.admin.createUser({ email: mail(name), password, email_confirm: true });
  if (error) return error.code === "email_exists" ? "الاسم ده مستخدم قبل كده" : error.code === "weak_password" ? "الرقم السري ضعيف" : "ما قدرتش أعمل الحساب";
  const r = await db.from("staff").insert({ user_id: data.user.id, name, role });
  if (r.error) { await db.auth.admin.deleteUser(data.user.id); return "ما قدرتش أعمل الحساب"; }
  return null;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  try {
    const b = await req.json(), name = clean(b.name), password = String(b.password ?? "");
    const badName = !name || name.length > 14, badPass = password.length < 8 || password.length > 72;
    if (b.action === "setup") {
      if (badName) return out({ error: "اكتب اسم لحد 14 حرف" }, 400);
      if (badPass) return out({ error: "الرقم السري لازم 8 حروف أو أكتر" }, 400);
      const h = await hash(String(b.code ?? "").trim().toUpperCase());
      const u = await db.from("setup").update({ used: true }).eq("code_hash", h).eq("used", false).select();
      if (u.error || !u.data.length) return out({ error: "كود التفعيل غلط أو اتستخدم" }, 403);
      const e = await make(name, password, "owner");
      if (e) { await db.from("setup").update({ used: false }).eq("code_hash", h); return out({ error: e }, 400); }
      return out({ ok: true });
    }
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
    const { data: me } = await db.auth.getUser(token);
    if (!me?.user) return out({ error: "سجّل دخول الأول" }, 401);
    const mine = await db.from("staff").select("role").eq("user_id", me.user.id).maybeSingle();
    if (mine.data?.role !== "owner") return out({ error: "الصلاحية دي لصاحب السيستم بس" }, 403);
    if (b.action === "add") {
      if (badName) return out({ error: "اكتب اسم لحد 14 حرف" }, 400);
      if (badPass) return out({ error: "الرقم السري لازم 8 حروف أو أكتر" }, 400);
      if (!["door", "hall"].includes(b.role)) return out({ error: "اختار الشغلانة" }, 400);
      const e = await make(name, password, b.role);
      return e ? out({ error: e }, 400) : out({ ok: true });
    }
    const t = await db.from("staff").select("role").eq("user_id", String(b.id ?? "")).maybeSingle();
    if (!t.data || t.data.role === "owner") return out({ error: "الحساب ده مش موجود" }, 404);
    if (b.action === "role") {
      if (!["door", "hall", "off"].includes(b.role)) return out({ error: "اختار الشغلانة" }, 400);
      const r = await db.from("staff").update({ role: b.role }).eq("user_id", b.id);
      return r.error ? out({ error: "ما اتحفظتش" }, 500) : out({ ok: true });
    }
    if (b.action === "pass") {
      if (badPass) return out({ error: "الرقم السري لازم 8 حروف أو أكتر" }, 400);
      const r = await db.auth.admin.updateUserById(b.id, { password });
      return r.error ? out({ error: "ما اتحفظتش" }, 500) : out({ ok: true });
    }
    return out({ error: "طلب مش معروف" }, 400);
  } catch (e) { console.error(e); return out({ error: "حصلت مشكلة، جرّب تاني" }, 500); }
});
