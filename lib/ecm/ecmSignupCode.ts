import crypto from "crypto";
import { hashSignupCode } from "@/lib/ecm/ecmServerAuth";

type Database = { supabaseUrl: string; headers: Record<string, string> };
type CodeRow = { id: string; code_hash: string; attempts: number; expires_at: string; consumed_at: string | null };
const MAX_ATTEMPTS = 5;

function config(): Database {
  const clean = (value: string | undefined) => (value || "").trim().replace(/^["']|["']$/g, "").trim();
  const url = clean(process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL).replace(/\/$/, "");
  const key = clean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!url || !key) throw new Error("Verification service is not configured.");
  return { supabaseUrl: url, headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" } };
}

/** A fresh id makes resends and conditional cleanup safe even with concurrent requests. */
export async function storeSignupCode(email: string, code: string, ip: string): Promise<string> {
  const db = config();
  const id = crypto.randomUUID();
  const response = await fetch(`${db.supabaseUrl}/rest/v1/ecm_verification_codes?on_conflict=email,purpose`, {
    method: "POST",
    headers: { ...db.headers, Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ id, email, purpose: "signup_verification", code_hash: hashSignupCode(email, code), expires_at: new Date(Date.now() + 600_000).toISOString(), attempts: 0, consumed_at: null, request_ip: ip, created_at: new Date().toISOString() }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error("Could not store verification code.");
  return id;
}

export async function discardSignupCode(id: string): Promise<void> {
  const db = config();
  const response = await fetch(`${db.supabaseUrl}/rest/v1/ecm_verification_codes?id=eq.${encodeURIComponent(id)}`, {
    method: "DELETE", headers: db.headers, signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) console.error("Could not discard undelivered signup code");
}

/** Each attempt is a compare-and-swap against the exact row/version. Only one correct attempt can consume it. */
export async function consumeSignupCode(email: string, code: string): Promise<boolean> {
  if (!/^\d{6}$/.test(code)) return false;
  const db = config();
  const base = `${db.supabaseUrl}/rest/v1/ecm_verification_codes`;
  for (let retries = 0; retries < 6; retries++) {
    const query = `email=eq.${encodeURIComponent(email)}&purpose=eq.signup_verification&select=id,code_hash,attempts,expires_at,consumed_at&limit=1`;
    const response = await fetch(`${base}?${query}`, { headers: db.headers, cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error("Verification service unavailable.");
    const rows = await response.json() as CodeRow[];
    const row = rows[0];
    if (!row || row.consumed_at || row.attempts >= MAX_ATTEMPTS || Date.parse(row.expires_at) <= Date.now()) return false;
    const candidate = Buffer.from(hashSignupCode(email, code), "hex");
    const expected = Buffer.from(row.code_hash, "hex");
    const matches = candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
    const now = new Date().toISOString();
    const condition = `id=eq.${encodeURIComponent(row.id)}&attempts=eq.${row.attempts}&consumed_at=is.null&expires_at=gt.${encodeURIComponent(now)}`;
    const updated = await fetch(`${base}?${condition}`, {
      method: "PATCH", headers: { ...db.headers, Prefer: "return=representation" },
      body: JSON.stringify({ attempts: row.attempts + 1, ...(matches ? { consumed_at: now } : {}) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!updated.ok) throw new Error("Verification service unavailable.");
    const changed = await updated.json() as CodeRow[];
    if (changed.length) return matches;
  }
  return false;
}
