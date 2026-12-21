import { NextResponse } from "next/server";
import { checkRateLimitDistributed, getClientIp } from "@/lib/ecm/ecmServerAuth";
import { redisGetJson, scheduleRedisSetJson } from "@/lib/ecm/ecmRedisCache";

export const dynamic = "force-dynamic";

export type TryVoiceStep =
  | "welcome"
  | "add_customer"
  | "save_customer"
  | "customer_added"
  | "collect_email"
  | "email_sent"
  | "upload_cert"
  | "go_certificates"
  | "review_approve"
  | "celebrate";

export const STEP_SCRIPTS: Record<TryVoiceStep, string> = {
  welcome:
    "Welcome. Let's walk through how customer tax exemptions work in your dashboard. Click Add Customer or press Continue to begin.",
  add_customer:
    "The customer's business details, state location, and tax IDs are filled in automatically for this demonstration.",
  save_customer:
    "The details are ready. Click Save Customer to add this account to your compliance list.",
  customer_added:
    "Apex Cloud Systems is now listed and flagged as missing an exemption certificate. Press Continue when you are ready to request it.",
  collect_email:
    "Next, enter your email below to receive the exact upload portal link your customer gets when you request a certificate.",
  email_sent:
    "We just sent the certificate request to your inbox. Take a moment to open your email and see the exact buyer link, then click Continue when you are ready.",
  upload_cert:
    "Now let's simulate your customer uploading their signed certificate. Click below to scan and validate the document.",
  go_certificates:
    "Your customer's signed certificate is in. Click Certificates in the sidebar or press Continue to inspect the full document.",
  review_approve:
    "Let's take a quick look at what they sent over. We've got the right California form, Apex Cloud Systems' name lines up, their tax ID checks out, and resale is selected. The signature and date are right there, and it stays valid with no expiration date. Everything looks great—go ahead and click Approve Certificate.",
  celebrate:
    "Nice work — Apex Cloud Systems is now officially verified and tax-exempt, and that whole workflow took less than a minute. Fill in your details right here to start your free 14-day trial — no credit card required, full 50-state access, and you can cancel anytime.",
};

const VOICE_MAP: Record<string, string> = {
  siren: "eXpIbVcVbLo8ZJQDlDnl",
  eric: "cjVigY5qzO86Huf0OWal",
  adam: "pNInz6obpgDQGcFmaJgB",
  brian: "nPczCjzI2devNBz1zQrb",
};

// Default primary voice: Siren (allowlisted)
const PRIMARY_VOICE_ID = VOICE_MAP.siren;
// Guaranteed fallback for free API keys: Eric (allowlisted)
const FALLBACK_VOICE_ID = VOICE_MAP.eric;

// Bounded in-memory cache per server instance (10 steps x 4 voices = 40 max)
const MAX_AUDIO_CACHE_ENTRIES = 40;
const AUDIO_REDIS_TTL_SEC = 30 * 24 * 60 * 60; // 30 days
const audioCache = new Map<string, ArrayBuffer>();

async function callElevenLabsTTS(
  apiKey: string,
  voiceId: string,
  text: string
): Promise<{ ok: boolean; status: number; buffer?: ArrayBuffer }> {
  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text,
          model_id: "eleven_turbo_v2_5",
          voice_settings: {
            stability: 0.55,
            similarity_boost: 0.8,
            style: 0.05,
            use_speaker_boost: true,
          },
        }),
        signal: AbortSignal.timeout(12_000),
      }
    );

    if (!res.ok) {
      return { ok: false, status: res.status };
    }

    const buffer = await res.arrayBuffer();
    return { ok: true, status: 200, buffer };
  } catch {
    return { ok: false, status: 500 };
  }
}

function storeInMemoryCache(key: string, buffer: ArrayBuffer): void {
  if (audioCache.size >= MAX_AUDIO_CACHE_ENTRIES) {
    const oldestKey = audioCache.keys().next().value;
    if (oldestKey) audioCache.delete(oldestKey);
  }
  audioCache.set(key, buffer);
}

export async function GET(req: Request) {
  try {
    const ip = getClientIp(req);
    const ipLimit = await checkRateLimitDistributed(`try_voice_ip:${ip}`, 120, 60 * 60 * 1000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { ok: false, error: "Voice rate limit reached." },
        { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
      );
    }

    const { searchParams } = new URL(req.url);
    const rawStep = (searchParams.get("step") || "").trim();

    // Security: strictly restrict to predefined STEP_SCRIPTS keys only (no public text= proxy)
    if (!Object.prototype.hasOwnProperty.call(STEP_SCRIPTS, rawStep)) {
      return NextResponse.json({ ok: false, error: "Invalid tutorial step." }, { status: 400 });
    }
    const stepKey = rawStep as TryVoiceStep;
    const script = STEP_SCRIPTS[stepKey];

    // Security: strictly allowlist voice parameter against VOICE_MAP only
    const rawVoice = (searchParams.get("voice") || "siren").toLowerCase().trim();
    const targetVoiceId = Object.prototype.hasOwnProperty.call(VOICE_MAP, rawVoice)
      ? VOICE_MAP[rawVoice]
      : PRIMARY_VOICE_ID;

    const cacheKey = `v9:${stepKey}:${targetVoiceId}`;
    const cached = audioCache.get(cacheKey);
    if (cached) {
      return new NextResponse(cached, {
        status: 200,
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        },
      });
    }

    // 1. Check Upstash Redis shared 30-day audio cache (avoids cold-start ElevenLabs bursts)
    const redisKey = `ecm:tryvoice:${cacheKey}`;
    const cachedBase64 = await redisGetJson<string>(redisKey);
    if (typeof cachedBase64 === "string" && cachedBase64.length > 100) {
      const buf = Buffer.from(cachedBase64, "base64");
      const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
      storeInMemoryCache(cacheKey, ab);
      return new NextResponse(ab, {
        status: 200,
        headers: {
          "Content-Type": "audio/mpeg",
          "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        },
      });
    }

    const elevenKey = (process.env.ELEVENLABS_API_KEY || "").trim();
    if (!elevenKey) {
      return NextResponse.json(
        { ok: false, error: "ElevenLabs voice service not configured." },
        { status: 503 }
      );
    }

    // 2. Try allowlisted target voice
    let result = await callElevenLabsTTS(elevenKey, targetVoiceId, script);

    // 3. If rate-limited (429), wait briefly and retry once instead of firing a second voice concurrently
    if (!result.ok && result.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 650));
      result = await callElevenLabsTTS(elevenKey, targetVoiceId, script);
    }

    // 4. Fallback to allowlisted premade voice only if primary library voice is restricted/unavailable
    if (!result.ok && result.status !== 429 && targetVoiceId !== FALLBACK_VOICE_ID) {
      console.warn(
        `[try-voice] Voice ${targetVoiceId} unavailable (${result.status}), falling back to allowlisted voice.`
      );
      result = await callElevenLabsTTS(elevenKey, FALLBACK_VOICE_ID, script);
    }

    if (!result.ok || !result.buffer || result.buffer.byteLength === 0) {
      return NextResponse.json(
        { ok: false, error: "Voice synthesis failed in ElevenLabs." },
        { status: 502 }
      );
    }

    storeInMemoryCache(cacheKey, result.buffer);
    // Persist generated MP3 in Upstash Redis for 30 days in the background
    const b64 = Buffer.from(result.buffer).toString("base64");
    scheduleRedisSetJson(redisKey, b64, AUDIO_REDIS_TTL_SEC);

    return new NextResponse(result.buffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
      },
    });
  } catch (err) {
    console.error("[try-voice] Unexpected error:", err);
    return NextResponse.json({ ok: false, error: "Voice synthesis failed." }, { status: 500 });
  }
}
