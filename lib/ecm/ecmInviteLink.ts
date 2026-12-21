/**
 * Shared team-invitation URL builder and parser.
 *
 * Kept in one pure module so the auth API (team_invite / team_resend) and the
 * login page always agree on the canonical `/login/` path and `?token=` parameter.
 */

const DEFAULT_APP_ORIGIN = "https://app.saastaxcalc.com";

/**
 * Resolves the canonical app origin for invite links.
 * - Prefers `envAppUrl` when configured, falling back to `requestUrl` origin, then `https://app.saastaxcalc.com`.
 * - Upgrades `saastaxcalc.com` / `www.saastaxcalc.com` to `https://app.saastaxcalc.com` so
 *   invite emails land directly on the app host without an extra redirect hop.
 */
export function resolveInviteAppBase(params?: {
  envAppUrl?: string | null;
  requestUrl?: string | null;
}): string {
  const candidates = [params?.envAppUrl, params?.requestUrl];
  for (const raw of candidates) {
    const trimmed = (raw || "").trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
      const hostLower = parsed.hostname.toLowerCase();
      if (hostLower === "saastaxcalc.com" || hostLower === "www.saastaxcalc.com") {
        return DEFAULT_APP_ORIGIN;
      }
      return parsed.origin.replace(/\/$/, "");
    } catch {
      // Try next candidate
    }
  }
  return DEFAULT_APP_ORIGIN;
}

/**
 * Builds the canonical team-invitation URL on `/login/` (which rewrites directly to
 * `/exemptions/login/` without triggering the `/exemptions/login/` -> `/login/` redirect).
 */
export function buildTeamInviteUrl(params: {
  email: string;
  token: string;
  envAppUrl?: string | null;
  requestUrl?: string | null;
}): string {
  const appBase = resolveInviteAppBase({
    envAppUrl: params.envAppUrl,
    requestUrl: params.requestUrl,
  });
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanToken = params.token.trim();
  return `${appBase}/login/?invite=1&email=${encodeURIComponent(cleanEmail)}&token=${encodeURIComponent(cleanToken)}`;
}

export interface ParsedTeamInviteParams {
  /** True when the URL indicates a team-invite flow (even if the token was stripped/truncated). */
  isInviteMode: boolean;
  /** The secret invite token extracted from `?token=` (or legacy `?invite=<longToken>`), or null. */
  token: string | null;
  /** Pre-filled invitee email from `?email=`, if present. */
  email: string;
  /** True when `?invite=1` is present but the secret `token` parameter is missing. */
  missingToken: boolean;
}

/**
 * Extracts team-invite parameters from a URL query string (`window.location.search`).
 *
 * Standard format: `?invite=1&email=user@company.com&token=<inviteToken>`
 * Never treats the boolean flag `invite=1` (or `invite=true`) as the invite token.
 */
export function parseTeamInviteParams(search: string): ParsedTeamInviteParams {
  const params = new URLSearchParams(search || "");
  const rawToken = (params.get("token") || "").trim();
  const rawInvite = (params.get("invite") || "").trim();
  const email = (params.get("email") || "").trim();

  if (rawToken) {
    return {
      isInviteMode: true,
      token: rawToken,
      email,
      missingToken: false,
    };
  }

  const inviteFlagLower = rawInvite.toLowerCase();
  const isBooleanInviteFlag = inviteFlagLower === "1" || inviteFlagLower === "true";

  // Legacy support: only treat `?invite=<value>` as a raw token when it is clearly a token, not a flag.
  if (rawInvite && !isBooleanInviteFlag && rawInvite.length >= 16) {
    return {
      isInviteMode: true,
      token: rawInvite,
      email,
      missingToken: false,
    };
  }

  if (rawInvite) {
    return {
      isInviteMode: true,
      token: null,
      email,
      missingToken: true,
    };
  }

  return {
    isInviteMode: false,
    token: null,
    email,
    missingToken: false,
  };
}

/**
 * Returns a sanitized URL string with the secret `token` parameter removed so it does not
 * remain in browser history, Referer headers, or screenshots. Returns null if no token was present.
 */
export function stripInviteTokenFromUrl(href: string): string | null {
  try {
    const parsed = new URL(href);
    let changed = false;
    if (parsed.searchParams.has("token")) {
      parsed.searchParams.delete("token");
      changed = true;
    }
    const rawInvite = (parsed.searchParams.get("invite") || "").trim();
    if (rawInvite && rawInvite !== "1" && rawInvite.toLowerCase() !== "true" && rawInvite.length >= 16) {
      parsed.searchParams.set("invite", "1");
      changed = true;
    }
    if (!changed) return null;
    const qs = parsed.searchParams.toString();
    return `${parsed.pathname}${qs ? `?${qs}` : ""}${parsed.hash}`;
  } catch {
    return null;
  }
}
