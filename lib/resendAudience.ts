/** Small server-side helpers for the Resend "audience" that holds blog checklist subscribers. */

export const DEADLINE_AUDIENCE_NAME = "SaaSTaxCalc 2027 Deadline List";

const RESEND_API = "https://api.resend.com";
const TIMEOUT_MS = 8000;

function resendHeaders(resendKey: string): Headers {
  const headers = new Headers({ "Content-Type": "application/json" });
  headers.set("Authorization", `Bearer ${resendKey}`);
  return headers;
}

/** Finds the audience id by name; optionally creates the audience when it does not exist yet. */
export async function findDeadlineAudienceId(resendKey: string, createIfMissing: boolean): Promise<string | null> {
  const headers = resendHeaders(resendKey);
  const listRes = await fetch(`${RESEND_API}/audiences`, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!listRes.ok) return null;
  const listJson = (await listRes.json().catch(() => ({}))) as { data?: Array<{ id: string; name: string }> };
  const audiences = Array.isArray(listJson.data) ? listJson.data : [];
  const existing = audiences.find((a) => a.name === DEADLINE_AUDIENCE_NAME)?.id;
  if (existing || !createIfMissing) return existing || null;

  const createRes = await fetch(`${RESEND_API}/audiences`, {
    method: "POST",
    headers,
    body: JSON.stringify({ name: DEADLINE_AUDIENCE_NAME }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!createRes.ok) return null;
  const created = (await createRes.json().catch(() => ({}))) as { id?: string };
  return created.id || null;
}

export type AudienceContactState = "subscribed" | "unsubscribed" | "absent" | "unknown";

/** Reads the current subscription state of one address, so an earlier opt-out is never undone. */
export async function getAudienceContactState(
  resendKey: string,
  audienceId: string,
  email: string
): Promise<AudienceContactState> {
  const res = await fetch(
    `${RESEND_API}/audiences/${encodeURIComponent(audienceId)}/contacts/${encodeURIComponent(email)}`,
    { headers: resendHeaders(resendKey), cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) }
  );
  if (res.status === 404) return "absent";
  if (!res.ok) return "unknown";
  const json = (await res.json().catch(() => ({}))) as { unsubscribed?: boolean; data?: { unsubscribed?: boolean } };
  const unsubscribed = json.unsubscribed ?? json.data?.unsubscribed;
  return unsubscribed === true ? "unsubscribed" : "subscribed";
}

export async function addAudienceContact(
  resendKey: string,
  audienceId: string,
  email: string,
  source: string
): Promise<boolean> {
  const res = await fetch(`${RESEND_API}/audiences/${encodeURIComponent(audienceId)}/contacts`, {
    method: "POST",
    headers: resendHeaders(resendKey),
    body: JSON.stringify({ email, first_name: source.slice(0, 80), unsubscribed: false }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return res.ok;
}

/** Marks an address as unsubscribed. A contact that does not exist counts as already unsubscribed. */
export async function unsubscribeAudienceContact(
  resendKey: string,
  audienceId: string,
  email: string
): Promise<boolean> {
  const res = await fetch(
    `${RESEND_API}/audiences/${encodeURIComponent(audienceId)}/contacts/${encodeURIComponent(email)}`,
    {
      method: "PATCH",
      headers: resendHeaders(resendKey),
      body: JSON.stringify({ unsubscribed: true }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }
  );
  return res.ok || res.status === 404;
}
