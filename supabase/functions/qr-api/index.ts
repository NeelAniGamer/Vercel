import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-api-key",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}

function isSafeDestination(raw: string): boolean {
  const v = raw.trim();
  if (!v || v.length > 4096) return false;
  if (/^(javascript|vbscript|data):/i.test(v) && !/^data:image\/(png|jpe?g|webp|gif);/i.test(v)) {
    return false;
  }
  return true;
}

function isValidShortCode(code: string): boolean {
  return /^[A-Za-z0-9_-]{3,32}$/.test(code);
}

function isAllowedCnameTarget(raw: string): boolean {
  const host = raw.trim().toLowerCase().replace(/\.+$/, "");
  if (!host) return false;
  return (
    host === "cname.vercel-dns.com" ||
    host.endsWith(".vercel-dns.com") ||
    host.endsWith(".vercel.app") ||
    host === "advancedlogiclabs.dpdns.org" ||
    host.endsWith(".advancedlogiclabs.dpdns.org")
  );
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function genShortCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const maxValid = Math.floor(256 / chars.length) * chars.length;
  let out = "";
  while (out.length < 7) {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    for (let i = 0; i < bytes.length && out.length < 7; i++) {
      if (bytes[i] < maxValid) {
        out += chars[bytes[i] % chars.length];
      }
    }
  }
  return out;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const url = new URL(req.url);
  const parts = url.pathname.split("/").filter(Boolean);
  const idx = parts.lastIndexOf("qr-api");
  const sub = idx >= 0 ? parts.slice(idx + 1) : parts;
  const route = sub[0] || "";

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

  const admin = createClient(supabaseUrl, serviceRoleKey);

  // 1. Public Geo + IP-hash helper (zero external tracking)
  if (route === "geo" && req.method === "GET") {
    const rawIp =
      req.headers.get("cf-connecting-ip") ||
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "";
    const ipHash = rawIp ? "ip_" + (await sha256Hex(rawIp)).slice(0, 20) : "";
    const country =
      req.headers.get("x-vercel-ip-country") ||
      req.headers.get("cf-ipcountry") ||
      req.headers.get("x-country-code") ||
      "";
    const city =
      req.headers.get("x-vercel-ip-city") ||
      req.headers.get("cf-ipcity") ||
      "";
    return json({ country, city: decodeURIComponent(city || ""), ipHash });
  }

  // Resolve authenticated user from either x-api-key or Bearer JWT
  async function authenticate(): Promise<{ userId: string } | null> {
    const apiKey = req.headers.get("x-api-key")?.trim();
    if (apiKey) {
      const hash = await sha256Hex(apiKey);
      const { data } = await admin
        .from("qr_api_keys")
        .select("id, user_id, revoked_at")
        .eq("key_hash", hash)
        .maybeSingle();
      if (!data || data.revoked_at) return null;
      await admin.from("qr_api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
      return { userId: data.user_id };
    }
    const authHeader = req.headers.get("authorization");
    if (authHeader && anonKey) {
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data } = await userClient.auth.getUser();
      if (data?.user?.id) return { userId: data.user.id };
    }
    return null;
  }

  // 2. DNS CNAME verification for custom domains
  if (route === "verify-domain" && req.method === "POST") {
    const auth = await authenticate();
    if (!auth) return json({ error: "Unauthorized" }, 401);
    const body = await req.json().catch(() => ({}));
    const domainId = String(body.domainId || "").trim();
    if (!domainId) return json({ error: "domainId is required" }, 400);

    const { data: dom } = await admin
      .from("qr_custom_domains")
      .select("*")
      .eq("id", domainId)
      .eq("user_id", auth.userId)
      .maybeSingle();
    if (!dom) return json({ error: "Domain not found" }, 404);

    let cnameOk = false;
    let txtOk = false;
    try {
      const cnameRes = await fetch(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(dom.domain)}&type=CNAME`,
        { headers: { Accept: "application/dns-json" } }
      );
      if (cnameRes.ok) {
        const dns = await cnameRes.json();
        const ans = Array.isArray(dns.Answer) ? dns.Answer : [];
        cnameOk = ans.some((a: { data?: string }) =>
          isAllowedCnameTarget(String(a.data || ""))
        );
      }
      const txtRes = await fetch(
        `https://cloudflare-dns.com/dns-query?name=_koraqr.${encodeURIComponent(dom.domain)}&type=TXT`,
        { headers: { Accept: "application/dns-json" } }
      );
      if (txtRes.ok) {
        const dns = await txtRes.json();
        const ans = Array.isArray(dns.Answer) ? dns.Answer : [];
        txtOk = ans.some((a: { data?: string }) =>
          String(a.data || "").includes(dom.verification_token)
        );
      }
    } catch (_e) {}

    const verified = cnameOk || txtOk;
    const sslStatus = verified ? "active" : "pending";
    await admin
      .from("qr_custom_domains")
      .update({ verified, ssl_status: sslStatus, updated_at: new Date().toISOString() })
      .eq("id", dom.id);

    return json({ verified, ssl_status: sslStatus, cnameOk, txtOk });
  }

  // 3. REST API for QR codes & bulk creation
  if (route === "codes" || route === "bulk") {
    const auth = await authenticate();
    if (!auth) return json({ error: "Invalid or missing API key / Bearer token" }, 401);

    if (route === "codes" && req.method === "GET") {
      const code = sub[1];
      if (code) {
        const { data, error } = await admin
          .from("qr_codes")
          .select("id, short_code, title, qr_type, destination_url, is_dynamic, is_paused, scans_count, unique_scans_count, created_at, updated_at")
          .eq("user_id", auth.userId)
          .eq("short_code", code)
          .maybeSingle();
        if (error || !data) return json({ error: "Not found" }, 404);
        return json({ code: data });
      }
      const { data, error } = await admin
        .from("qr_codes")
        .select("id, short_code, title, qr_type, destination_url, is_dynamic, is_paused, scans_count, unique_scans_count, created_at, updated_at")
        .eq("user_id", auth.userId)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) return json({ error: error.message }, 500);
      return json({ codes: data || [] });
    }

    if (route === "codes" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const destination = String(body.destination_url || body.url || "").trim();
      if (!destination || !isSafeDestination(destination)) {
        return json({ error: "Valid destination_url is required" }, 400);
      }
      const shortCode = String(body.short_code || genShortCode()).trim();
      if (!isValidShortCode(shortCode)) {
        return json({ error: "Invalid short_code format" }, 400);
      }
      const row = {
        user_id: auth.userId,
        short_code: shortCode,
        title: String(body.title || "API QR Code").slice(0, 120),
        qr_type: String(body.qr_type || "url"),
        destination_url: destination,
        is_dynamic: body.is_dynamic !== false,
        folder_id: body.folder_id || null,
        pixel_config: body.pixel_config || {},
        design_config: body.design_config || {},
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await admin.from("qr_codes").insert([row]).select().single();
      if (error) return json({ error: error.message }, 400);
      return json({
        code: data,
        short_url: `https://advancedlogiclabs.dpdns.org/q.html?id=${data.short_code}`,
      }, 201);
    }

    if (route === "codes" && req.method === "PATCH") {
      const code = sub[1];
      if (!code) return json({ error: "short_code required in path" }, 400);
      const body = await req.json().catch(() => ({}));
      const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (body.destination_url !== undefined) {
        const nextDest = String(body.destination_url).trim();
        if (!isSafeDestination(nextDest)) return json({ error: "Invalid destination_url" }, 400);
        patch.destination_url = nextDest;
      }
      if (body.title !== undefined) patch.title = String(body.title).slice(0, 120);
      if (body.qr_type !== undefined) patch.qr_type = String(body.qr_type);
      if (body.is_paused !== undefined) patch.is_paused = Boolean(body.is_paused);
      if (body.pixel_config !== undefined) patch.pixel_config = body.pixel_config;
      const { data, error } = await admin
        .from("qr_codes")
        .update(patch)
        .eq("user_id", auth.userId)
        .eq("short_code", code)
        .select()
        .maybeSingle();
      if (error) return json({ error: error.message }, 400);
      if (!data) return json({ error: "Not found" }, 404);
      return json({ code: data });
    }

    if (route === "codes" && req.method === "DELETE") {
      const code = sub[1];
      if (!code) return json({ error: "short_code required in path" }, 400);
      const { error } = await admin
        .from("qr_codes")
        .delete()
        .eq("user_id", auth.userId)
        .eq("short_code", code);
      if (error) return json({ error: error.message }, 400);
      return json({ deleted: true, short_code: code });
    }

    if (route === "bulk" && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const items = Array.isArray(body.items) ? body.items.slice(0, 500) : [];
      if (!items.length) return json({ error: "items array is required (max 500)" }, 400);
      const rows = items
        .map((it: Record<string, unknown>, idx: number) => {
          const dest = String(it.destination_url || it.url || "").trim();
          if (!dest || !isSafeDestination(dest)) return null;
          const sc = String(it.short_code || genShortCode()).trim();
          if (!isValidShortCode(sc)) return null;
          return {
            user_id: auth.userId,
            short_code: sc,
            title: String(it.title || it.name || `Bulk QR ${idx + 1}`).slice(0, 120),
            qr_type: String(it.qr_type || body.qr_type || "url"),
            destination_url: dest,
            is_dynamic: it.is_dynamic !== false,
            folder_id: body.folder_id || null,
            design_config: body.design_config || {},
            updated_at: new Date().toISOString(),
          };
        })
        .filter(Boolean);
      const { data, error } = await admin.from("qr_codes").insert(rows).select("id, short_code, title, destination_url");
      if (error) return json({ error: error.message }, 400);
      return json({
        created: (data || []).length,
        codes: (data || []).map((c: { short_code: string; title: string; destination_url: string }) => ({
          ...c,
          short_url: `https://advancedlogiclabs.dpdns.org/q.html?id=${c.short_code}`,
        })),
      }, 201);
    }
  }

  return json({ error: "Not found" }, 404);
});
