import crypto from "crypto";

/**
 * Stateless, signed unsubscribe links for marketing email.
 *
 * The link carries the address and an HMAC of it, so nobody can unsubscribe (or probe) an address
 * they were not emailed about, and no database lookup is needed. Tokens do not expire: an
 * unsubscribe link must keep working for as long as the email exists in someone's inbox.
 */

const TOKEN_CONTEXT = "newsletter-unsubscribe:v1";

function getSubscribeSecret(): string {
  const configured = (
    process.env.ECM_SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.RESEND_API_KEY ||
    ""
  )
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim();
  if (!configured) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Missing server signing secret in production environment.");
    }
    return "saastaxcalc-local-dev-secret";
  }
  return configured;
}

export function normalizeSubscriberEmail(raw: unknown): string {
  const email = String(raw || "").trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

export function createUnsubscribeToken(email: string): string {
  return crypto
    .createHmac("sha256", getSubscribeSecret())
    .update(`${TOKEN_CONTEXT}:${email.trim().toLowerCase()}`)
    .digest("base64url");
}

export function verifyUnsubscribeToken(email: string, token: unknown): boolean {
  if (!email || typeof token !== "string" || token.length < 20 || token.length > 128) return false;
  const expected = Buffer.from(createUnsubscribeToken(email));
  const given = Buffer.from(token);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

/** Short, non-reversible key for rate limiting by address without storing the address itself. */
export function subscriberRateKey(email: string): string {
  return crypto.createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 32);
}

/** Page a person lands on from the email footer (asks for confirmation before unsubscribing). */
export function buildUnsubscribePageUrl(origin: string, email: string): string {
  const qs = new URLSearchParams({ e: email, t: createUnsubscribeToken(email) });
  return `${origin.replace(/\/$/, "")}/unsubscribe/?${qs.toString()}`;
}

/** Endpoint mail providers POST to for RFC 8058 one-click unsubscribe. */
export function buildOneClickUnsubscribeUrl(origin: string, email: string): string {
  const qs = new URLSearchParams({ e: email, t: createUnsubscribeToken(email) });
  return `${origin.replace(/\/$/, "")}/api/subscribe/unsubscribe/?${qs.toString()}`;
}
