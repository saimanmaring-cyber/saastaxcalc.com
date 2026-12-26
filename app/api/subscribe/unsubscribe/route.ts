import { NextResponse } from "next/server";
import { checkRateLimitDistributed, getClientIp } from "@/lib/ecm/ecmServerAuth";
import { findDeadlineAudienceId, unsubscribeAudienceContact } from "@/lib/shared/resendAudience";
import { unsubscribeBrevoContact } from "@/lib/shared/brevoDrip";
import { normalizeSubscriberEmail, verifyUnsubscribeToken } from "@/lib/shared/subscribeTokens";

export const dynamic = "force-dynamic";

/**
 * A plain link click (GET) never unsubscribes by itself: mail security scanners open every link
 * in a message. It forwards to the confirmation page; the change itself happens only on POST.
 */
export async function GET(req: Request) {
  const incoming = new URL(req.url).searchParams;
  const qs = new URLSearchParams();
  const e = incoming.get("e");
  const t = incoming.get("t");
  if (e) qs.set("e", e);
  if (t) qs.set("t", t);
  const query = qs.toString();
  // Relative Location: stays on whichever host the visitor used
  return new Response(null, {
    status: 303,
    headers: { Location: `/unsubscribe/${query ? `?${query}` : ""}`, "Cache-Control": "no-store" },
  });
}

/**
 * Unsubscribes one address. Called by
 *  - the confirmation page (JSON body), and
 *  - mail providers for one-click unsubscribe (RFC 8058: POST to the List-Unsubscribe URL, with
 *    the address and its signature in the query string).
 * No login or cookie is involved; the signed token is the proof that the request is legitimate.
 */
export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rl = await checkRateLimitDistributed(`unsubscribe:${ip}`, 30, 60 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many requests. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const url = new URL(req.url);
  let rawEmail: unknown = url.searchParams.get("e");
  let rawToken: unknown = url.searchParams.get("t");
  if (!rawEmail || !rawToken) {
    const contentType = (req.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("application/json")) {
      const body = (await req.json().catch(() => null)) as { e?: unknown; t?: unknown } | null;
      rawEmail = body?.e;
      rawToken = body?.t;
    }
  }

  const email = normalizeSubscriberEmail(rawEmail);
  if (!email || !verifyUnsubscribeToken(email, rawToken)) {
    return NextResponse.json(
      { ok: false, error: "This unsubscribe link is not valid. Email support@saastaxcalc.com and we will remove you." },
      { status: 400 }
    );
  }

  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  if (!resendKey) {
    return NextResponse.json(
      { ok: false, error: "Unsubscribe is temporarily unavailable. Email support@saastaxcalc.com and we will remove you." },
      { status: 503 }
    );
  }

  try {
    const audienceId = await findDeadlineAudienceId(resendKey, false);
    // No audience yet means nobody is subscribed, which is the requested end state
    const [done] = await Promise.all([
      audienceId ? unsubscribeAudienceContact(resendKey, audienceId, email) : Promise.resolve(true),
      unsubscribeBrevoContact(email).catch(() => false),
    ]);
    if (!done) throw new Error("unsubscribe failed");
  } catch {
    return NextResponse.json(
      { ok: false, error: "We could not process this right now. Please try again in a minute." },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true });
}
