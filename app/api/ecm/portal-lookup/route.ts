import { NextResponse } from "next/server";
import { checkRateLimitDistributed, getClientIp } from "@/lib/ecm/ecmServerAuth";
import { getOrgComplianceReplyTo, getServerOrgTrialSummary, ServerOrgRow } from "@/lib/ecm/ecmServerOrg";
import { isPortalTokenExpired } from "@/lib/ecm/ecmUploadLimits";

// Optional short-lived warm-instance cache (Supabase Postgres is always primary source of truth)
export const tokenMemoryCache = new Map<
  string,
  {
    vendorCompany: string;
    customerCompany: string;
    contactEmail: string;
    contactName?: string;
    ccEmails?: string[];
    stateCode: string;
    additionalStates?: string[];
    expectedForm: string;
    exemptionType: string;
    uploadToken: string;
    cachedAt: number;
  }
>();

function sanitizePortalAccentColor(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : undefined;
}

function sanitizePortalLogoUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500_000) return undefined;
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") return parsed.toString();
  } catch {
    return undefined;
  }
  return undefined;
}

const MEMORY_CACHE_TTL_MS = 5 * 60 * 1000;
const NO_STORE_HEADERS = { "Cache-Control": "private, no-store" };

export async function GET(req: Request) {
  const clientIp = getClientIp(req);
  const limit = await checkRateLimitDistributed(`portal_lookup:${clientIp}`, 30, 60_000);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Too many requests. Please wait a moment and try again." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  const { searchParams } = new URL(req.url);
  const token = searchParams.get("token")?.trim() || "";
  const expParam = searchParams.get("exp")?.trim() || "";

  if (!token || token.length < 6 || token.length > 160) {
    return NextResponse.json({ ok: false, error: "Invalid or missing token" }, { status: 400 });
  }

  // Enforce explicit expiration timestamp if supplied
  if (expParam && /^\d+$/.test(expParam)) {
    const expMs = Number(expParam);
    if (Number.isFinite(expMs) && expMs > 0 && Date.now() > expMs) {
      return NextResponse.json(
        { ok: true, found: true, expired: true, error: "This upload link has expired. Please request a fresh link from your vendor." },
        { status: 410 }
      );
    }
  }

  // 1. Primary source of truth: Supabase PostgreSQL direct via PostgREST
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/$/, "");
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .trim();

  if (supabaseUrl && serviceKey) {
    try {
      const restUrl = `${supabaseUrl}/rest/v1/ecm_customers?upload_token=eq.${encodeURIComponent(token)}&select=id,company_name,contact_name,contact_email,cc_emails,state_code,additional_states,expected_form,exemption_type,upload_token,status,org_id,created_at,updated_at,ecm_organizations(id,company_name,reply_to_email,plan_tier,subscription_status,current_period_end,dodo_subscription_id,created_at,branding)`;
      const res = await fetch(restUrl, {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
        cache: "no-store",
      });

      if (res.ok) {
        const rows = await res.json().catch(() => null);
        if (Array.isArray(rows) && rows.length > 0) {
          const row = rows[0];
          const orgInfo = row.ecm_organizations as {
            id?: string;
            company_name?: string;
            reply_to_email?: string;
            plan_tier?: string;
            subscription_status?: string;
            current_period_end?: string | null;
            dodo_subscription_id?: string | null;
            created_at?: string;
            branding?: Record<string, unknown>;
          } | null;

          // If this customer belongs to a CPA / Firm child client workspace, inherit subscription status & tier from the parent Firm org
          let billingOrgInfo = orgInfo;
          const orgBrandingObj =
            orgInfo?.branding && typeof orgInfo.branding === "object"
              ? (orgInfo.branding as Record<string, unknown>)
              : {};
          const parentOrgId =
            orgBrandingObj._isChildEntity === true && typeof orgBrandingObj._parentOrgId === "string"
              ? orgBrandingObj._parentOrgId.trim()
              : "";
          if (parentOrgId) {
            const pRes = await fetch(
              `${supabaseUrl}/rest/v1/ecm_organizations?id=eq.${encodeURIComponent(parentOrgId)}&select=id,company_name,reply_to_email,plan_tier,subscription_status,current_period_end,dodo_subscription_id,created_at,branding&limit=1`,
              {
                headers: {
                  apikey: serviceKey,
                  Authorization: `Bearer ${serviceKey}`,
                },
                cache: "no-store",
              }
            ).catch(() => null);
            if (pRes?.ok) {
              const pRows = (await pRes.json().catch(() => [])) as Array<NonNullable<typeof orgInfo>>;
              if (pRows[0]?.id) {
                billingOrgInfo = pRows[0];
              }
            }
          }

          // Check vendor trial/subscription status up front so buyers don't fill out a locked portal
          if (billingOrgInfo && getServerOrgTrialSummary(billingOrgInfo as unknown as ServerOrgRow).isLocked) {
            return NextResponse.json(
              {
                ok: true,
                found: true,
                vendor_inactive: true,
                error: "This vendor's certificate upload portal is currently inactive. Please contact the vendor directly.",
              },
              { status: 402 }
            );
          }

          if (orgBrandingObj.portalEnabled === false) {
            return NextResponse.json(
              {
                ok: true,
                found: true,
                portal_disabled: true,
                error: "This vendor has disabled their certificate upload portal. Please contact the vendor directly.",
              },
              { status: 403 }
            );
          }

          // Server-side link expiration check (90 days since last customer/link update)
          if (isPortalTokenExpired(row)) {
            return NextResponse.json(
              { ok: true, found: true, expired: true, error: "This upload link has expired. Please request a fresh link from your vendor." },
              { status: 410 }
            );
          }

          const alreadySubmitted = row.status === "pending_review" || row.status === "valid";
          const submittedAt = alreadySubmitted ? (row.updated_at || row.created_at || null) : null;

          const tier = String(billingOrgInfo?.plan_tier || orgInfo?.plan_tier || "starter");
          const allowCustomBranding = tier === "growth" || tier === "firm";
          const rawBranding =
            orgInfo?.branding && typeof orgInfo.branding === "object"
              ? orgInfo.branding
              : {};
          let safeLogoUrl = sanitizePortalLogoUrl(rawBranding.logoUrl);
          const rawLogoPath =
            typeof rawBranding.logoStoragePath === "string"
              ? rawBranding.logoStoragePath.trim()
              : "";
          if (
            allowCustomBranding &&
            orgInfo?.id &&
            rawLogoPath.startsWith(`org_${String(orgInfo.id)}/`) &&
            !rawLogoPath.includes("..")
          ) {
            try {
              const signRes = await fetch(
                `${supabaseUrl}/storage/v1/object/sign/ecm-certificates/${rawLogoPath}`,
                {
                  method: "POST",
                  headers: {
                    apikey: serviceKey,
                    Authorization: `Bearer ${serviceKey}`,
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify({ expiresIn: 3600 }),
                  cache: "no-store",
                }
              );
              const signData = (await signRes.json().catch(() => ({}))) as {
                signedURL?: string;
                signedUrl?: string;
              };
              const signed = signData?.signedURL || signData?.signedUrl || "";
              if (signRes.ok && signed) {
                safeLogoUrl = signed.startsWith("http")
                  ? signed
                  : `${supabaseUrl}/storage/v1${signed.startsWith("/") ? "" : "/"}${signed}`;
              }
            } catch {
              // Fall back to existing safeLogoUrl if signing fails
            }
          }
          const safeAccentColor = sanitizePortalAccentColor(rawBranding.accentColor);
          const publicBranding: Record<string, unknown> = allowCustomBranding
            ? {
                ...(safeLogoUrl ? { logoUrl: safeLogoUrl } : {}),
                ...(safeAccentColor ? { accentColor: safeAccentColor } : {}),
                ...(typeof rawBranding.portalHeadline === "string" && rawBranding.portalHeadline.trim() ? { portalHeadline: rawBranding.portalHeadline.trim().slice(0, 120) } : {}),
                ...(typeof rawBranding.portalNote === "string" && rawBranding.portalNote.trim() ? { portalNote: rawBranding.portalNote.trim().slice(0, 400) } : {}),
                ...(typeof rawBranding.emailFooterSignature === "string" && rawBranding.emailFooterSignature.trim() ? { emailFooterSignature: rawBranding.emailFooterSignature.trim().slice(0, 300) } : {}),
              }
            : {};

          return NextResponse.json(
            {
              ok: true,
              found: true,
              source: "supabase_direct",
              already_submitted: alreadySubmitted,
              submitted_at: submittedAt,
              customer: {
                companyName: row.company_name,
                company_name: row.company_name,
                contactName: row.contact_name || "",
                contact_name: row.contact_name || "",
                contactEmail: row.contact_email,
                contact_email: row.contact_email,
                stateCode: row.state_code,
                state_code: row.state_code,
                additionalStates: Array.isArray(row.additional_states) ? row.additional_states : [],
                expectedForm: row.expected_form,
                expected_form: row.expected_form,
                exemptionType: row.exemption_type,
                exemption_type: row.exemption_type,
                uploadToken: row.upload_token,
                status: row.status,
              },
              vendor: {
                companyName: orgInfo?.company_name || "Vendor",
                email: getOrgComplianceReplyTo(orgInfo as unknown as ServerOrgRow, "certs@saastaxcalc.com"),
                planTier: tier,
                branding: publicBranding,
              },
              org: {
                company_name: orgInfo?.company_name || "Vendor",
                reply_to_email: getOrgComplianceReplyTo(orgInfo as unknown as ServerOrgRow, "certs@saastaxcalc.com"),
                plan_tier: tier,
                branding: publicBranding,
              },
            },
            { headers: NO_STORE_HEADERS }
          );
        }
      }
    } catch {
      // Fall through to warm-instance cache if Supabase query had network issue
    }
  }

  // 2. Fallback: warm-instance cache (only within short TTL if just emailed before DB write settled)
  const cached = tokenMemoryCache.get(token);
  if (cached && Date.now() - cached.cachedAt <= MEMORY_CACHE_TTL_MS) {
    return NextResponse.json(
      {
        ok: true,
        found: true,
        source: "cache",
        customer: {
          companyName: cached.customerCompany,
          contactName: cached.contactName || "",
          contactEmail: cached.contactEmail,
          stateCode: cached.stateCode,
          additionalStates: cached.additionalStates || [],
          expectedForm: cached.expectedForm,
          exemptionType: cached.exemptionType,
          uploadToken: token,
        },
        vendor: {
          companyName: cached.vendorCompany,
          email: "certs@saastaxcalc.com",
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      found: false,
      message: "Token not found in Supabase database.",
    },
    { headers: NO_STORE_HEADERS }
  );
}
