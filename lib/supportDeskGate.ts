import crypto from "crypto";

function cleanEnv(val?: string | null): string {
  return (val || "").replace(/^["']|["']$/g, "").trim();
}

export function getConfiguredSupportDeskGate(): string | null {
  const slug = cleanEnv(process.env.SUPPORT_DESK_GATE_SLUG);
  // Require at least 16 characters so a weak/guessable slug can never accidentally unlock the gate
  if (!slug || slug.length < 16) return null;
  return slug;
}

export function isValidSupportDeskGate(candidate: string | null | undefined): boolean {
  const configured = getConfiguredSupportDeskGate();
  const cleanCandidate = (candidate || "").trim();
  if (!configured || !cleanCandidate) return false;

  const a = Buffer.from(cleanCandidate);
  const b = Buffer.from(configured);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function getSupportDeskPath(): string | null {
  const slug = getConfiguredSupportDeskGate();
  if (!slug) return null;
  return `/desk/${slug}/`;
}
