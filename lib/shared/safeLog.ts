/**
 * Safe observability helpers for billing, webhook, and cron routes.
 *
 * Never logs raw Error objects (which in HTTP/SDK clients can embed request headers,
 * API keys, or response bodies) and redacts bearer tokens, API keys, JWTs, and emails.
 */

const SECRET_PATTERNS: Array<[RegExp, string]> = [
  [/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]"],
  [/\b(?:dodo_live|dodo_test|sk_live|sk_test|pk_live|pk_test|whsec|re)_[A-Za-z0-9_-]{6,}\b/g, "[REDACTED_KEY]"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{6,}\b/g, "[REDACTED_JWT]"],
];

const EMAIL_PATTERN = /\b([A-Za-z0-9._%+-])([A-Za-z0-9._%+-]*)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g;

export function sanitizeLogString(raw: unknown, maxLen = 500): string {
  let str = typeof raw === "string" ? raw : String(raw ?? "");
  for (const [pattern, replacement] of SECRET_PATTERNS) {
    str = str.replace(pattern, replacement);
  }
  str = str.replace(EMAIL_PATTERN, (_m, first: string, _rest: string, domain: string) => {
    return `${first}***@${domain}`;
  });
  if (str.length > maxLen) {
    return `${str.slice(0, maxLen)}…`;
  }
  return str;
}

export interface SafeLogError {
  name?: string;
  message: string;
  status?: number;
  code?: string;
}

export function sanitizeErrorForLog(err: unknown): SafeLogError {
  if (err && typeof err === "object") {
    const obj = err as Record<string, unknown>;
    const name = typeof obj.name === "string" ? obj.name : undefined;
    const status = typeof obj.status === "number" ? obj.status : undefined;
    const code =
      typeof obj.code === "string" || typeof obj.code === "number"
        ? String(obj.code)
        : undefined;
    let rawMsg = typeof obj.message === "string" ? obj.message : "";
    if (!rawMsg && obj.error && typeof obj.error === "object") {
      const inner = obj.error as Record<string, unknown>;
      if (typeof inner.message === "string") rawMsg = inner.message;
    }
    return {
      ...(name ? { name } : {}),
      message: sanitizeLogString(rawMsg || "Unknown error"),
      ...(status !== undefined ? { status } : {}),
      ...(code ? { code: sanitizeLogString(code, 64) } : {}),
    };
  }
  return {
    message: sanitizeLogString(err || "Unknown error"),
  };
}

function sanitizeContextValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (typeof val === "number" || typeof val === "boolean") return val;
  if (typeof val === "string") return sanitizeLogString(val, 240);
  if (val instanceof Error) return sanitizeErrorForLog(val);
  if (Array.isArray(val)) return val.slice(0, 10).map(sanitizeContextValue);
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    if ("message" in obj || "status" in obj || "stack" in obj) {
      return sanitizeErrorForLog(obj);
    }
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj).slice(0, 20)) {
      const lower = k.toLowerCase();
      if (
        lower.includes("secret") ||
        lower.includes("token") ||
        lower.includes("password") ||
        lower.includes("apikey") ||
        lower.includes("api_key") ||
        lower.includes("authorization")
      ) {
        clean[k] = "[REDACTED]";
      } else {
        clean[k] = sanitizeContextValue(v);
      }
    }
    return clean;
  }
  return sanitizeLogString(val, 120);
}

export function logBillingSafe(
  level: "info" | "warn" | "error",
  scope: string,
  message: string,
  context?: Record<string, unknown>
): void {
  const safeMsg = sanitizeLogString(message, 400);
  const safeCtx = context ? (sanitizeContextValue(context) as Record<string, unknown>) : undefined;
  const line = safeCtx ? `[${scope}] ${safeMsg} ${JSON.stringify(safeCtx)}` : `[${scope}] ${safeMsg}`;
  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}
