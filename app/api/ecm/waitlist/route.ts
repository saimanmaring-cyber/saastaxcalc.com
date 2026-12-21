import { NextResponse } from "next/server";
import { resolveFrom } from "@/lib/shared/resendFrom";
import { checkRateLimitDistributed, getClientIp } from "@/lib/ecm/ecmServerAuth";

interface WaitlistBody {
  email?: string;
  fullName?: string;
  companyName?: string;
  planTier?: string;
  billingInterval?: string;
  source?: string;
}

const PLAN_LABELS: Record<string, string> = {
  starter: "Starter ($29/mo)",
  growth: "Growth ($79/mo)",
  firm: "CPA / Firm ($149/mo)",
};

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function addContactToResendWaitlist(params: {
  resendKey: string;
  email: string;
  fullName: string;
  companyName: string;
  planLabel: string;
  billingInterval: string;
}): Promise<{ ok: boolean; audienceId?: string; error?: string }> {
  const hdrs = new Headers({ "Content-Type": "application/json" });
  hdrs.set("Authorization", `Bearer ${params.resendKey}`);

  try {
    const listRes = await fetch("https://api.resend.com/audiences", {
      headers: hdrs,
      cache: "no-store",
    });

    let audienceId: string | undefined;
    if (listRes.ok) {
      const listJson = (await listRes.json().catch(() => ({}))) as {
        data?: Array<{ id: string; name: string }>;
      };
      const audiences = Array.isArray(listJson.data) ? listJson.data : [];
      const targetName = "ECM Paid Plan Waitlist";
      const match = audiences.find((a) => a.name === targetName);
      if (match) {
        audienceId = match.id;
      } else {
        const createRes = await fetch("https://api.resend.com/audiences", {
          method: "POST",
          headers: hdrs,
          body: JSON.stringify({ name: targetName }),
        });
        if (createRes.ok) {
          const created = (await createRes.json().catch(() => ({}))) as { id?: string };
          audienceId = created.id;
        }
      }
    }

    if (!audienceId) {
      return { ok: false, error: "Could not resolve Resend audience." };
    }

    const firstName = (params.fullName || params.companyName || params.email.split("@")[0]).slice(0, 80);
    const intervalTag = params.billingInterval === "annual" ? "Annual" : "Monthly";
    const lastName = `${params.planLabel} · ${intervalTag}${params.companyName ? ` · ${params.companyName}` : ""}`.slice(0, 120);

    const contactRes = await fetch(
      `https://api.resend.com/audiences/${encodeURIComponent(audienceId)}/contacts`,
      {
        method: "POST",
        headers: hdrs,
        body: JSON.stringify({
          email: params.email,
          first_name: firstName,
          last_name: lastName,
          unsubscribed: false,
        }),
      }
    );

    if (!contactRes.ok) {
      const errText = await contactRes.text().catch(() => "");
      return { ok: false, audienceId, error: errText || "Could not save contact to Resend." };
    }
    return { ok: true, audienceId };
  } catch (err) {
    return { ok: false, error: (err as Error).message || "Resend audience request failed." };
  }
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const ipLimit = await checkRateLimitDistributed(`waitlist_ip:${ip}`, 3, 60 * 60 * 1000);
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { ok: false, error: "Too many requests. Please try again later." },
        { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } }
      );
    }

    const body = (await req.json().catch(() => ({}))) as WaitlistBody;
    const email = (body.email || "").trim().toLowerCase();
    const fullName = (body.fullName || "").trim();
    const companyName = (body.companyName || "").trim();
    const planTier = (body.planTier || "growth").trim().toLowerCase();
    const billingInterval = body.billingInterval === "annual" ? "annual" : "monthly";
    const planLabel = PLAN_LABELS[planTier] || "Growth ($79/mo)";

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { ok: false, error: "Please enter a valid work email address." },
        { status: 400 }
      );
    }

    const emailLimit = await checkRateLimitDistributed(`waitlist_email:${email}`, 2, 60 * 60 * 1000);
    if (!emailLimit.allowed) {
      return NextResponse.json(
        { ok: false, error: "This email was already submitted recently. Please check your inbox." },
        { status: 429, headers: { "Retry-After": String(emailLimit.retryAfterSec) } }
      );
    }

    const resendKey = (process.env.RESEND_API_KEY || "").trim();
    if (!resendKey) {
      return NextResponse.json(
        { ok: false, error: "Email service is not configured on the server yet." },
        { status: 503 }
      );
    }

    const audienceResult = await addContactToResendWaitlist({
      resendKey,
      email,
      fullName,
      companyName,
      planLabel,
      billingInterval,
    });

    // Send a clean confirmation email to the user via Resend
    const fromEmail =
      resolveFrom(process.env.RESEND_FROM_EMAIL || "", "SaaSTaxCalc <noreply@saastaxcalc.com>");
    const intervalLabel = billingInterval === "annual" ? "Annual (20% off)" : "Monthly";
    const greeting = fullName || companyName || "there";
    let confirmationSent = false;

    try {
      const emailRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [email],
          subject: `You're on the SaaSTaxCalc ECM Waitlist (${planLabel})`,
          text: [
            `Hi ${greeting},`,
            "",
            `Thanks for joining the SaaSTaxCalc Exemption Certificate Manager waitlist for the ${planLabel} plan (${intervalLabel}).`,
            "",
            "We're finalizing our payment gateway approval right now. You'll be the first to know as soon as paid upgrades go live — and your workspace stays accessible in the meantime.",
            "",
            "— SaaSTaxCalc.com",
          ].join("\n"),
          html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:20px;border:1px solid #cbd5e1;border-radius:8px;color:#0f172a;"><h3 style="margin:0 0 10px;color:#0b2247;">You're on the SaaSTaxCalc ECM Waitlist</h3><p>Hi ${escapeHtml(greeting)},</p><p>Thanks for reserving your spot for the <strong>${escapeHtml(planLabel)}</strong> plan (${escapeHtml(intervalLabel)}).</p><p>We're finalizing our payment gateway approval right now. We'll email you as soon as paid billing opens — and your workspace stays accessible in the meantime.</p><p style="margin-top:16px;font-size:12px;color:#475569;">— SaaSTaxCalc.com</p></div>`,
        }),
      });
      confirmationSent = emailRes.ok;
    } catch {
      confirmationSent = false;
    }

    if (!audienceResult.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: "Could not save your email right now. Please try again in a moment.",
          confirmationSent,
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      recordedInResend: true,
      confirmationSent,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: (err as Error).message || "Could not join waitlist." },
      { status: 500 }
    );
  }
}
