import DodoPayments from "dodopayments";

export type DodoEnvironment = "live_mode" | "test_mode";

export type DodoClientResult =
  | {
      ok: true;
      client: DodoPayments;
      apiKey: string;
      environment: DodoEnvironment;
    }
  | {
      ok: false;
      error: string;
    };

export interface DodoEnvironmentValidation {
  ok: boolean;
  hasApiKey: boolean;
  hasWebhookKey: boolean;
  environment: DodoEnvironment | null;
  issues: string[];
}

/**
 * Validates Dodo Payments SDK environment variables without exposing any secret values.
 * Fails closed if DODO_PAYMENTS_ENVIRONMENT is set to an unrecognized value or mismatches the key prefix.
 */
export function validateDodoEnvironmentConfig(): DodoEnvironmentValidation {
  const apiKey = (process.env.DODO_PAYMENTS_API_KEY || process.env.DODO_API_KEY || "").trim();
  const webhookKey = getDodoWebhookKey();
  const rawEnv = (process.env.DODO_PAYMENTS_ENVIRONMENT || "").trim().toLowerCase();
  const issues: string[] = [];

  if (!apiKey) {
    issues.push("Missing DODO_PAYMENTS_API_KEY (or DODO_API_KEY).");
  }
  if (!webhookKey) {
    issues.push("Missing DODO_PAYMENTS_WEBHOOK_KEY (or DODO_WEBHOOK_SECRET).");
  }

  let environment: DodoEnvironment | null = null;
  if (rawEnv && rawEnv !== "live_mode" && rawEnv !== "test_mode") {
    issues.push(
      `Invalid DODO_PAYMENTS_ENVIRONMENT value "${rawEnv}". Expected "live_mode" or "test_mode".`
    );
  } else {
    const isLiveKey = apiKey.startsWith("dodo_live_");
    const isTestKey = apiKey.startsWith("dodo_test_");

    if (rawEnv === "test_mode" && isLiveKey) {
      issues.push("Configuration mismatch: live API key cannot be used with test_mode.");
    } else if (rawEnv === "live_mode" && isTestKey) {
      issues.push("Configuration mismatch: test API key cannot be used with live_mode.");
    } else {
      environment =
        rawEnv === "test_mode"
          ? "test_mode"
          : rawEnv === "live_mode"
            ? "live_mode"
            : isTestKey
              ? "test_mode"
              : "live_mode";
    }
  }

  return {
    ok: issues.length === 0,
    hasApiKey: Boolean(apiKey),
    hasWebhookKey: Boolean(webhookKey),
    environment,
    issues,
  };
}

/**
 * Resolves the server-side Dodo Payments SDK client with environment/key mismatch protection.
 * Never returns a client if DODO_PAYMENTS_ENVIRONMENT is invalid or a test key is paired with live_mode.
 */
export function getDodoClient(opts?: { unconfiguredError?: string }): DodoClientResult {
  const apiKey = (process.env.DODO_PAYMENTS_API_KEY || process.env.DODO_API_KEY || "").trim();
  if (!apiKey) {
    return {
      ok: false,
      error: opts?.unconfiguredError || "Dodo Payments API key is not configured on the server.",
    };
  }

  const rawEnv = (process.env.DODO_PAYMENTS_ENVIRONMENT || "").trim().toLowerCase();
  if (rawEnv && rawEnv !== "live_mode" && rawEnv !== "test_mode") {
    return {
      ok: false,
      error: "Invalid Dodo Payments environment configuration.",
    };
  }

  const isLiveKey = apiKey.startsWith("dodo_live_");
  const isTestKey = apiKey.startsWith("dodo_test_");

  if (rawEnv === "test_mode" && isLiveKey) {
    return {
      ok: false,
      error: "Configuration mismatch: live API key cannot be used with test_mode.",
    };
  }
  if (rawEnv === "live_mode" && isTestKey) {
    return {
      ok: false,
      error: "Configuration mismatch: test API key cannot be used with live_mode.",
    };
  }

  const environment: DodoEnvironment =
    rawEnv === "test_mode"
      ? "test_mode"
      : rawEnv === "live_mode"
        ? "live_mode"
        : isTestKey
          ? "test_mode"
          : "live_mode";

  const webhookKey = getDodoWebhookKey() || undefined;

  const client = new DodoPayments({
    bearerToken: apiKey,
    webhookKey,
    environment,
  });

  return { ok: true, client, apiKey, environment };
}

/**
 * Returns the configured Dodo Payments webhook signing secret, or an empty string if unset.
 */
export function getDodoWebhookKey(): string {
  return (
    process.env.DODO_PAYMENTS_WEBHOOK_KEY ||
    process.env.DODO_WEBHOOK_SECRET ||
    ""
  ).trim();
}

/**
 * Extracts a clean user-facing error message and HTTP status from a Dodo SDK APIError or Error.
 */
export function extractDodoError(err: unknown, fallback: string): { status?: number; message: string } {
  if (err && typeof err === "object") {
    const anyErr = err as {
      status?: unknown;
      message?: unknown;
      error?: unknown;
    };
    const status = typeof anyErr.status === "number" ? anyErr.status : undefined;
    if (anyErr.error && typeof anyErr.error === "object") {
      const inner = anyErr.error as { message?: unknown; error?: unknown };
      if (typeof inner.message === "string" && inner.message.trim()) {
        return { status, message: inner.message.trim() };
      }
      if (typeof inner.error === "string" && inner.error.trim()) {
        return { status, message: inner.error.trim() };
      }
    }
    if (typeof anyErr.message === "string" && anyErr.message.trim()) {
      return { status, message: anyErr.message.trim() };
    }
  }
  return { message: fallback };
}
