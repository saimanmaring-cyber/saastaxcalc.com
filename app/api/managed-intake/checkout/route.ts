import crypto from "crypto";
import { NextResponse } from "next/server";
import { isTrustedRequestOrigin } from "@/lib/ecm/ecmOrigin";
import { checkRateLimitDistributed, getClientIp } from "@/lib/ecm/ecmServerAuth";
import { extractDodoError, getDodoClient } from "@/lib/billing/dodoClient";
import {
  getManagedServiceMeta,
  resolveManagedDodoProductId,
  type ManagedServiceKey,
} from "@/lib/ecm/ecmDodoPlans";
import {
  findSupportThreadByTicketId,
  upsertSupportThreadToTable,
} from "@/lib/ecm/ecmSupportStore";
import { logBillingSafe } from "@/lib/shared/safeLog";

export const runtime = "nodejs";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function buildSafeReturnUrl(req: Request, service: ManagedServiceKey, ticketId: string): string {
  const reqOrigin = (() => {
    try {
      const origin = req.headers.get("origin");
      if (
        origin &&
        /^https?:\/\/(localhost(:\d+)?|127\.0\.0\.1(:\d+)?|([a-z0-9-]+\.)?saastaxcalc\.com)$/i.test(
          origin
        )
      ) {
        return origin.replace(/\/$/, "");
      }
      const host = req.headers.get("host");
      if (
        host &&
        /^(localhost(:\d+)?|127\.0\.0\.1(:\d+)?|([a-z0-9-]+\.)?saastaxcalc\.com)$/i.test(host)
      ) {
        const proto = host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https";
        return `${proto}://${host}`;
      }
    } catch {
      // Fall back to canonical site URL
    }
    return "https://saastaxcalc.com";
  })();

  const params = new URLSearchParams({
    service,
    paid: "1",
    ref: ticketId,
  });
  return `${reqOrigin}/managed-intake/?${params.toString()}`;
}

export async function POST(req: Request) {
  if (!isTrustedRequestOrigin(req)) {
    return NextResponse.json({ ok: false, error: "Cross-site request blocked." }, { status: 403 });
  }

  try {
    const ip = getClientIp(req);
    const rate = await checkRateLimitDistributed(`managed_checkout:${ip}`, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: `Too many checkout attempts. Please wait ${rate.retryAfterSec}s and try again.`,
        },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      service?: string;
      name?: string;
      email?: string;
      company?: string;
      ticketId?: string;
      customerCount?: string;
      stateCount?: string;
    };

    const service: ManagedServiceKey | null =
      body.service === "scan" || body.service === "managed" ? body.service : null;
    if (!service) {
      return NextResponse.json(
        { ok: false, error: "Choose either the Audit-Risk Scan or Managed Certificate Service." },
        { status: 400 }
      );
    }

    const name = String(body.name || "").trim().slice(0, 120);
    const email = String(body.email || "").trim().toLowerCase().slice(0, 160);
    const company = String(body.company || "").trim().slice(0, 140);
    const ticketId = String(body.ticketId || "").trim().toUpperCase().slice(0, 32);
    const customerCount = String(body.customerCount || "").trim().slice(0, 80);
    const stateCount = String(body.stateCount || "").trim().slice(0, 80);

    if (!name || !email || !company || !EMAIL_RE.test(email)) {
      return NextResponse.json(
        { ok: false, error: "Name, work email, and company name are required before checkout." },
        { status: 400 }
      );
    }

    // Enforce custom-quote-first for high-volume companies (>250 exempt customers)
    if (customerCount.toLowerCase().includes("more than 250")) {
      return NextResponse.json(
        {
          ok: false,
          code: "custom_quote_required",
          error:
            "For more than 250 exempt customers, we send a flat quote after reviewing your scope. No card is needed today.",
        },
        { status: 400 }
      );
    }

    const dodo = getDodoClient({
      unconfiguredError:
        "Online checkout is not available right now. Reply to your confirmation email and we will send your payment link directly.",
    });
    if (!dodo.ok) {
      return NextResponse.json({ ok: false, error: dodo.error }, { status: 503 });
    }

    const meta = getManagedServiceMeta(service);
    const productId = resolveManagedDodoProductId(service, dodo.environment);
    if (!productId) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Online checkout is not configured for this environment. Reply to your confirmation email and we will send your payment link directly.",
        },
        { status: 503 }
      );
    }

    // Verify caller owns any referenced intake ticket before creating a checkout session
    let matchedThread:
      | Awaited<ReturnType<typeof findSupportThreadByTicketId>>["thread"]
      | undefined;
    if (ticketId) {
      const found = await findSupportThreadByTicketId(ticketId).catch(() => ({ ok: false as const }));
      if (found.ok && "thread" in found && found.thread) {
        const threadEmail = String(found.thread.userEmail || "").trim().toLowerCase();
        if (!threadEmail || threadEmail !== email) {
          return NextResponse.json(
            { ok: false, error: "This intake reference does not match your email address." },
            { status: 403 }
          );
        }
        matchedThread = found.thread;
      }
    }

    const safeTicketId =
      matchedThread?.ticketId || `MGD-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const returnUrl = buildSafeReturnUrl(req, service, safeTicketId);

    const sessionRes = await dodo.client.checkoutSessions.create({
      product_cart: [{ product_id: productId, quantity: 1 }],
      customer: {
        email,
        name,
      },
      metadata: {
        managed_service: service,
        ticket_id: safeTicketId,
        company_name: company,
        customer_name: name,
        customer_count: customerCount,
        state_count: stateCount,
      },
      return_url: returnUrl,
      feature_flags: {
        redirect_immediately: true,
      },
    });

    const checkoutUrl =
      (typeof sessionRes.checkout_url === "string" && sessionRes.checkout_url) || "";
    const sessionId =
      (typeof sessionRes.session_id === "string" && sessionRes.session_id) || "";

    if (!checkoutUrl) {
      return NextResponse.json(
        { ok: false, error: "Could not start checkout right now. Please try again." },
        { status: 400 }
      );
    }

    // Log checkout initiation on the verified intake ticket (best-effort)
    if (matchedThread) {
      const nowIso = new Date().toISOString();
      const checkoutMsg = {
        id: `msg_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`,
        sender: "system" as const,
        senderName: "Billing System",
        text: `Checkout started for ${meta.name} (${meta.priceDisplay} ${meta.cadence}). Waiting for payment confirmation.${sessionId ? ` Session: ${sessionId}` : ""}`,
        createdAt: nowIso,
      };
      await upsertSupportThreadToTable({
        thread: {
          ...matchedThread,
          updatedAt: nowIso,
          messages: [...matchedThread.messages, checkoutMsg],
        },
        source: "public_contact",
        newMessages: [checkoutMsg],
      }).catch(() => {});
    }

    return NextResponse.json({
      ok: true,
      checkout_url: checkoutUrl,
      session_id: sessionId,
      ticketId: safeTicketId,
    });
  } catch (err) {
    const dodoErr = extractDodoError(err, "Could not start checkout right now. Please try again.");
    logBillingSafe("error", "managed-intake-checkout", "Failed to create managed checkout session", {
      error: err,
    });
    return NextResponse.json({ ok: false, error: dodoErr.message }, { status: 400 });
  }
}
