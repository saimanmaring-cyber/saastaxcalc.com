import { validateDodoEnvironmentConfig, type DodoEnvironment } from "@/lib/billing/dodoClient";

/**
 * Maps between the app's plans and the product ids configured at the payment provider.
 *
 * The product a subscription is actually billed for is the ground truth for which plan a
 * workspace is on. Free-text metadata attached to a subscription or a payment can be stale (for
 * example after an in-place plan change), so billing code resolves the plan from the product id
 * first and only falls back to metadata when the product is not one of ours.
 */

export type DodoPlanTier = "starter" | "growth" | "firm";
export type DodoBillingInterval = "monthly" | "annual";

export interface ConfiguredDodoProduct {
  planTier: DodoPlanTier;
  billingInterval: DodoBillingInterval;
  envVar: string;
  productId: string;
}

const PLACEHOLDER_PRODUCT_IDS = new Set([
  "pdt_starter_monthly",
  "pdt_starter_annual",
  "pdt_growth_monthly",
  "pdt_growth_annual",
  "pdt_firm_monthly",
  "pdt_firm_annual",
]);

const GENERIC_PLACEHOLDER_PATTERNS = [
  /^changeme$/i,
  /^todo/i,
  /^replace[_-]?me/i,
  /^your[_-]/i,
  /^placeholder/i,
  /^example/i,
  /^pdt_x+$/i,
  /^xxx+$/i,
];

function isValidConfiguredProductId(value: string): boolean {
  const clean = value.trim();
  if (!clean || PLACEHOLDER_PRODUCT_IDS.has(clean)) return false;
  if (GENERIC_PLACEHOLDER_PATTERNS.some((re) => re.test(clean))) return false;
  return /^pdt_[a-zA-Z0-9_-]{4,}$/.test(clean);
}

function readRawProductEntries(): Array<{
  planTier: DodoPlanTier;
  billingInterval: DodoBillingInterval;
  envVar: string;
  rawValue: string;
}> {
  return [
    {
      planTier: "starter",
      billingInterval: "monthly",
      envVar: "DODO_PRODUCT_STARTER_MONTHLY",
      rawValue: (process.env.DODO_PRODUCT_STARTER_MONTHLY || "").trim(),
    },
    {
      planTier: "starter",
      billingInterval: "annual",
      envVar: "DODO_PRODUCT_STARTER_ANNUAL",
      rawValue: (process.env.DODO_PRODUCT_STARTER_ANNUAL || "").trim(),
    },
    {
      planTier: "growth",
      billingInterval: "monthly",
      envVar: "DODO_PRODUCT_GROWTH_MONTHLY",
      rawValue: (process.env.DODO_PRODUCT_GROWTH_MONTHLY || "").trim(),
    },
    {
      planTier: "growth",
      billingInterval: "annual",
      envVar: "DODO_PRODUCT_GROWTH_ANNUAL",
      rawValue: (process.env.DODO_PRODUCT_GROWTH_ANNUAL || "").trim(),
    },
    {
      planTier: "firm",
      billingInterval: "monthly",
      envVar: "DODO_PRODUCT_FIRM_MONTHLY",
      rawValue: (process.env.DODO_PRODUCT_FIRM_MONTHLY || "").trim(),
    },
    {
      planTier: "firm",
      billingInterval: "annual",
      envVar: "DODO_PRODUCT_FIRM_ANNUAL",
      rawValue: (process.env.DODO_PRODUCT_FIRM_ANNUAL || "").trim(),
    },
  ];
}

export function listConfiguredDodoProducts(): ConfiguredDodoProduct[] {
  const out: ConfiguredDodoProduct[] = [];
  for (const entry of readRawProductEntries()) {
    if (!isValidConfiguredProductId(entry.rawValue)) continue;
    out.push({
      planTier: entry.planTier,
      billingInterval: entry.billingInterval,
      envVar: entry.envVar,
      productId: entry.rawValue,
    });
  }
  return out;
}

/** Product id configured for a plan, or null when it is missing or still a placeholder. */
export function resolveDodoProductId(planTier: DodoPlanTier, billingInterval: DodoBillingInterval): string | null {
  const match = listConfiguredDodoProducts().find(
    (p) => p.planTier === planTier && p.billingInterval === billingInterval
  );
  return match ? match.productId : null;
}

/**
 * Plan that a product id stands for. Returns null when the id is unknown, or when the same id
 * was configured for more than one plan (then it cannot say which plan is meant).
 */
export function resolvePlanFromDodoProductId(
  productId: unknown
): { planTier: DodoPlanTier; billingInterval: DodoBillingInterval } | null {
  const clean = typeof productId === "string" ? productId.trim() : "";
  if (!clean) return null;
  const matches = listConfiguredDodoProducts().filter((p) => p.productId === clean);
  if (matches.length !== 1) return null;
  return { planTier: matches[0].planTier, billingInterval: matches[0].billingInterval };
}

export interface DodoProductMappingValidation {
  ok: boolean;
  configuredCount: number;
  expectedCount: number;
  missingEnvVars: string[];
  invalidEnvVars: string[];
  duplicateProductIds: Array<{ productId: string; envVars: string[] }>;
  issues: string[];
}

export function validateDodoProductMappings(): DodoProductMappingValidation {
  const entries = readRawProductEntries();
  const missingEnvVars: string[] = [];
  const invalidEnvVars: string[] = [];
  const byProductId = new Map<string, string[]>();
  let configuredCount = 0;

  for (const entry of entries) {
    if (!entry.rawValue) {
      missingEnvVars.push(entry.envVar);
      continue;
    }
    if (!isValidConfiguredProductId(entry.rawValue)) {
      invalidEnvVars.push(entry.envVar);
      continue;
    }
    configuredCount++;
    const list = byProductId.get(entry.rawValue) || [];
    list.push(entry.envVar);
    byProductId.set(entry.rawValue, list);
  }

  const duplicateProductIds: Array<{ productId: string; envVars: string[] }> = [];
  for (const [productId, envVars] of byProductId.entries()) {
    if (envVars.length > 1) {
      duplicateProductIds.push({ productId, envVars });
    }
  }

  const issues: string[] = [];
  if (missingEnvVars.length > 0) {
    issues.push(`Missing Dodo product mappings: ${missingEnvVars.join(", ")}.`);
  }
  if (invalidEnvVars.length > 0) {
    issues.push(`Placeholder or invalid Dodo product IDs in: ${invalidEnvVars.join(", ")}.`);
  }
  for (const dup of duplicateProductIds) {
    issues.push(`Duplicate Dodo product ID "${dup.productId}" assigned to: ${dup.envVars.join(", ")}.`);
  }

  return {
    ok: issues.length === 0,
    configuredCount,
    expectedCount: entries.length,
    missingEnvVars,
    invalidEnvVars,
    duplicateProductIds,
    issues,
  };
}

export interface DodoBillingConfigValidation {
  ok: boolean;
  environment: DodoEnvironment | null;
  hasApiKey: boolean;
  hasWebhookKey: boolean;
  missingEnvVars: string[];
  invalidEnvVars: string[];
  duplicateProductIds: Array<{ productId: string; envVars: string[] }>;
  issues: string[];
}

/**
 * Full startup/diagnostic validation for Dodo Payments credentials, environment mode,
 * webhook signing secret, and all 6 plan/interval product mappings. Never returns secret values.
 */
export function validateDodoBillingConfig(): DodoBillingConfigValidation {
  const envCheck = validateDodoEnvironmentConfig();
  const mapCheck = validateDodoProductMappings();
  const issues = [...envCheck.issues, ...mapCheck.issues];
  return {
    ok: issues.length === 0,
    environment: envCheck.environment,
    hasApiKey: envCheck.hasApiKey,
    hasWebhookKey: envCheck.hasWebhookKey,
    missingEnvVars: mapCheck.missingEnvVars,
    invalidEnvVars: mapCheck.invalidEnvVars,
    duplicateProductIds: mapCheck.duplicateProductIds,
    issues,
  };
}

// ---------------------------------------------------------------------------
// Managed Services (Done-for-You) Dodo Product Mapping
// ---------------------------------------------------------------------------

export type ManagedServiceKey = "scan" | "managed";

export interface ManagedServiceMeta {
  key: ManagedServiceKey;
  name: string;
  priceDisplay: string;
  cadence: string;
  amountCents: number;
  isRecurring: boolean;
  envVar: string;
  defaultProductId: string;
}

const MANAGED_SERVICES_META: Record<ManagedServiceKey, ManagedServiceMeta> = {
  scan: {
    key: "scan",
    name: "Audit-Risk Scan",
    priceDisplay: "$299",
    cadence: "one-time",
    amountCents: 29900,
    isRecurring: false,
    envVar: "DODO_PRODUCT_MANAGED_SCAN",
    defaultProductId: "pdt_0NuqNcFnxb7lyyVYsZZqv",
  },
  managed: {
    key: "managed",
    name: "Managed Certificate Service",
    priceDisplay: "$399",
    cadence: "per month",
    amountCents: 39900,
    isRecurring: true,
    envVar: "DODO_PRODUCT_MANAGED_MONTHLY",
    defaultProductId: "pdt_0NuqNcII40JALvRJwdoFp",
  },
};

export function getManagedServiceMeta(key: ManagedServiceKey): ManagedServiceMeta {
  return MANAGED_SERVICES_META[key];
}

function isDodoTestMode(env?: DodoEnvironment): boolean {
  if (env === "test_mode") return true;
  if (env === "live_mode") return false;
  const rawEnv = (process.env.DODO_PAYMENTS_ENVIRONMENT || "").trim().toLowerCase();
  if (rawEnv === "test_mode") return true;
  if (rawEnv === "live_mode") return false;
  const apiKey = (process.env.DODO_PAYMENTS_API_KEY || process.env.DODO_API_KEY || "").trim();
  return apiKey.startsWith("dodo_test_");
}

export function resolveManagedDodoProductId(
  key: ManagedServiceKey,
  env?: DodoEnvironment
): string | null {
  const meta = MANAGED_SERVICES_META[key];
  const fromEnv = (process.env[meta.envVar] || "").trim();
  if (fromEnv && isValidConfiguredProductId(fromEnv)) {
    return fromEnv;
  }
  // Never fall back to live product IDs when running in test_mode.
  if (isDodoTestMode(env)) {
    return null;
  }
  return meta.defaultProductId;
}

export function resolveManagedServiceFromDodoProductId(
  productId: unknown,
  env?: DodoEnvironment
): ManagedServiceMeta | null {
  const clean = typeof productId === "string" ? productId.trim() : "";
  if (!clean) return null;
  const testMode = isDodoTestMode(env);
  for (const key of ["scan", "managed"] as ManagedServiceKey[]) {
    const meta = MANAGED_SERVICES_META[key];
    const configured = resolveManagedDodoProductId(key, env);
    if (configured && clean === configured) {
      return meta;
    }
    if (!testMode && clean === meta.defaultProductId) {
      return meta;
    }
  }
  return null;
}
