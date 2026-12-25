import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const HEALTH_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
  "X-Robots-Tag": "noindex, nofollow",
};

const DB_TIMEOUT_MS = 4000;

async function checkDatabase(): Promise<{
  status: "ok" | "error" | "unconfigured";
  latencyMs: number;
}> {
  const startedAt = Date.now();
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "")
    .trim()
    .replace(/\/$/, "");
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim();

  if (!supabaseUrl || !serviceKey) {
    return { status: "unconfigured", latencyMs: Date.now() - startedAt };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DB_TIMEOUT_MS);

  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/ecm_organizations?select=id&limit=1`,
      {
        method: "GET",
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
        cache: "no-store",
        signal: controller.signal,
      }
    );
    return {
      status: res.ok ? "ok" : "error",
      latencyMs: Date.now() - startedAt,
    };
  } catch {
    return { status: "error", latencyMs: Date.now() - startedAt };
  } finally {
    clearTimeout(timeout);
  }
}

export async function GET() {
  const db = await checkDatabase();
  const healthy = db.status === "ok";

  return NextResponse.json(
    {
      ok: healthy,
      status: healthy ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      checks: {
        app: "ok",
        database: db.status,
        databaseLatencyMs: db.latencyMs,
      },
    },
    { status: healthy ? 200 : 503, headers: HEALTH_HEADERS }
  );
}

export async function HEAD() {
  const db = await checkDatabase();
  return new NextResponse(null, {
    status: db.status === "ok" ? 200 : 503,
    headers: HEALTH_HEADERS,
  });
}
