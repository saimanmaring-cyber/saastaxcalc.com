export type EcmCustomerStatus =
  | "missing"
  | "pending_review"
  | "valid"
  | "expiring_soon"
  | "expired"
  | "needs_fix";

export type EcmExemptionType =
  | "buyer_select"
  | "resale"
  | "ca_direct_pay_5m"
  | "ca_rd_partial"
  | "co_negotiated_msa"
  | "nonprofit"
  | "government"
  | "mpu_software";

export type EcmEmailType =
  | "initial_request"
  | "reminder_60d"
  | "reminder_30d"
  | "reminder_7d"
  | "fix_requested"
  | "approved_confirmation";

export type EcmDeliveryStatus =
  | "queued"
  | "scheduled"
  | "sent"
  | "delivered"
  | "opened"
  | "uploaded"
  | "failed"
  | "canceled"
  | "simulated";

export type EcmTeamRole = "owner" | "reviewer" | "operator" | "viewer";

export interface EcmRolePermissions {
  label: string;
  shortLabel: string;
  summary: string;
  canManageCustomers: boolean;
  canDeleteCustomers: boolean;
  canSendEmails: boolean;
  canReviewCerts: boolean;
  canExportAudit: boolean;
  canManageTeam: boolean;
}

export const ECM_ROLE_META: Record<EcmTeamRole, EcmRolePermissions> = {
  owner: {
    label: "Owner / Admin",
    shortLabel: "Owner",
    summary: "Full access, bulk delete & team settings",
    canManageCustomers: true,
    canDeleteCustomers: true,
    canSendEmails: true,
    canReviewCerts: true,
    canExportAudit: true,
    canManageTeam: true,
  },
  reviewer: {
    label: "Tax Reviewer",
    shortLabel: "Reviewer",
    summary: "Approve/reject certs, edit & export ZIP",
    canManageCustomers: true,
    canDeleteCustomers: false,
    canSendEmails: true,
    canReviewCerts: true,
    canExportAudit: true,
    canManageTeam: false,
  },
  operator: {
    label: "Sales / AR Staff",
    shortLabel: "Staff",
    summary: "Add/edit customers, CSV & send emails",
    canManageCustomers: true,
    canDeleteCustomers: false,
    canSendEmails: true,
    canReviewCerts: false,
    canExportAudit: false,
    canManageTeam: false,
  },
  viewer: {
    label: "CPA / Auditor (Read-Only)",
    shortLabel: "Auditor",
    summary: "Read-only records, audit trail & ZIP export",
    canManageCustomers: false,
    canDeleteCustomers: false,
    canSendEmails: false,
    canReviewCerts: false,
    canExportAudit: true,
    canManageTeam: false,
  },
};

export interface EcmTeamMember {
  id: string;
  name: string;
  email: string;
  role: EcmTeamRole;
  status: "active" | "invited";
  addedAt: string;
}

export interface EcmPlanLimits {
  label: string;
  priceMonthly: string;
  priceAnnual: string;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  maxCerts: number;
  maxSeats: number;
  maxEntities: number;
  customBranding: boolean;
  multiEntity: boolean;
  bulkImport: boolean;
  aiAssistant: boolean;
  stateReports: boolean;
}

export const ECM_PLAN_LIMITS: Record<EcmUserAccount["planTier"], EcmPlanLimits> = {
  starter: {
    label: "Starter",
    priceMonthly: "$29/mo",
    priceAnnual: "$279/yr",
    monthlyPriceUsd: 29,
    annualPriceUsd: 279,
    maxCerts: 100,
    maxSeats: 2,
    maxEntities: 1,
    customBranding: false,
    multiEntity: false,
    bulkImport: false,
    aiAssistant: true,
    stateReports: true,
  },
  growth: {
    label: "Growth",
    priceMonthly: "$79/mo",
    priceAnnual: "$749/yr",
    monthlyPriceUsd: 79,
    annualPriceUsd: 749,
    maxCerts: 500,
    maxSeats: 5,
    maxEntities: 1,
    customBranding: true,
    multiEntity: false,
    bulkImport: true,
    aiAssistant: true,
    stateReports: true,
  },
  firm: {
    label: "CPA / Firm",
    priceMonthly: "$149/mo",
    priceAnnual: "$1,429/yr",
    monthlyPriceUsd: 149,
    annualPriceUsd: 1429,
    maxCerts: 999999,
    maxSeats: 999,
    maxEntities: 999,
    customBranding: true,
    multiEntity: true,
    bulkImport: true,
    aiAssistant: true,
    stateReports: true,
  },
};

export interface EcmCustomPlanLimits {
  customMaxCerts: number | null;
  customMaxSeats: number | null;
}

export interface EcmEffectivePlanLimits extends EcmPlanLimits, EcmCustomPlanLimits {
  hasCustomLimits: boolean;
}

function parsePositiveLimit(value: unknown, maxAllowed: number): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num) || num < 1) return null;
  return Math.max(1, Math.min(maxAllowed, Math.round(num)));
}

export function readCustomLimitsFromBranding(
  branding?: Record<string, unknown> | null
): EcmCustomPlanLimits {
  const raw =
    branding && typeof branding === "object" && branding._customLimits && typeof branding._customLimits === "object"
      ? (branding._customLimits as { maxCerts?: unknown; maxSeats?: unknown })
      : null;
  return {
    customMaxCerts: parsePositiveLimit(raw?.maxCerts, 100000),
    customMaxSeats: parsePositiveLimit(raw?.maxSeats, 500),
  };
}

export function getEffectivePlanLimits(
  planTier?: string | null,
  source?: {
    customMaxCerts?: number | null;
    customMaxSeats?: number | null;
    branding?: Record<string, unknown> | null;
  } | null
): EcmEffectivePlanLimits {
  const tier: EcmUserAccount["planTier"] =
    planTier === "growth" || planTier === "firm" ? planTier : "starter";
  const base = ECM_PLAN_LIMITS[tier] || ECM_PLAN_LIMITS.starter;
  const fromBranding = readCustomLimitsFromBranding(source?.branding);
  const customMaxCerts =
    parsePositiveLimit(source?.customMaxCerts, 100000) ?? fromBranding.customMaxCerts;
  const customMaxSeats =
    parsePositiveLimit(source?.customMaxSeats, 500) ?? fromBranding.customMaxSeats;
  return {
    ...base,
    maxCerts: customMaxCerts ?? base.maxCerts,
    maxSeats: customMaxSeats ?? base.maxSeats,
    customMaxCerts,
    customMaxSeats,
    hasCustomLimits: customMaxCerts !== null || customMaxSeats !== null,
  };
}

export function getPlanPriceUsd(
  tier: EcmUserAccount["planTier"],
  interval: "monthly" | "annual"
): number {
  const limits = ECM_PLAN_LIMITS[tier] || ECM_PLAN_LIMITS.starter;
  return interval === "annual" ? limits.annualPriceUsd : limits.monthlyPriceUsd;
}

export interface EcmPaymentMethodSummary {
  brand?: string;
  last4?: string;
  expMonth?: number;
  expYear?: number;
  type?: string;
}

export interface EcmUserAccount {
  id: string;
  email: string;
  /** Firm / parent account login email for multi-entity & CPA workspaces */
  parentEmail?: string;
  /** Optional client code or subsidiary code (e.g. CLIENT-01, EU-SUB) */
  entityCode?: string;
  /** Marks the primary workspace so at least one root entity is preserved */
  isPrimaryEntity?: boolean;
  fullName: string;
  companyName: string;
  replyToEmail: string;
  planTier: "starter" | "growth" | "firm";
  customMaxCerts?: number | null;
  customMaxSeats?: number | null;
  subscriptionStatus?: "pending_payment" | "trialing" | "active" | "on_hold" | "cancelled" | "expired";
  billingInterval?: "monthly" | "annual";
  dodoCustomerId?: string;
  dodoSubscriptionId?: string;
  onHoldSince?: string;
  trialStartedAt?: string;
  trialEndsAt?: string;
  trialUsed?: boolean;
  currentPeriodEnd?: string;
  cancelAtPeriodEnd?: boolean;
  cancelledAt?: string;
  cancelReason?: string;
  requiresCardSetup?: boolean;
  paymentMethodSummary?: EcmPaymentMethodSummary;
  createdAt: string;
  authMode: "supabase" | "local";
  /** Authoritative signed-in team member role (owner | reviewer | operator | viewer) */
  memberRole?: EcmTeamRole;
  /** Signed-in user's own email (may differ from org replyToEmail for invited staff) */
  memberEmail?: string;
  /** Signed-in team member's display name */
  memberName?: string;
}

export interface ValidationIssue {
  severity: "error" | "warning";
  code: string;
  message: string;
}

export type EcmFormFamily = "state_specific" | "sst_f0003" | "mtc_uniform";

export type StateAcceptanceStatus =
  | "accepted"
  | "conditional"
  | "not_accepted"
  | "no_tax_state";

export interface StateAcceptanceEvaluation {
  stateCode: string;
  status: StateAcceptanceStatus;
  reason: string;
  recommendedForm?: string;
  validityLabel?: string;
}

export interface EcmCertificate {
  id: string;
  customerId: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  /** Data URL or signed URL for side-by-side preview & Audit ZIP export */
  fileDataUrl?: string;
  filePath?: string;
  storagePath?: string;
  hasStoredFile?: boolean;
  formNumber: string;
  /** Identifies whether this is a single-state form or a multi-state form (SSTGB F0003 / MTC Uniform) */
  formFamily?: EcmFormFamily;
  /** Exemption category claimed on this specific certificate (1 exemption reason per document) */
  exemptionType?: EcmExemptionType;
  buyerLegalName: string;
  /** Primary issuing / filing state for this certificate */
  stateCode: string;
  /** All states claimed on this certificate (defaults to [stateCode] for single-state forms) */
  coveredStates?: string[];
  /** Per-state acceptance evaluation so multi-state forms never blindly turn unsupported states green */
  stateEvaluations?: StateAcceptanceEvaluation[];
  taxId: string;
  hasSignature: boolean;
  signedDate: string;
  expirationDate: string; // YYYY-MM-DD or "" for blanket/no-expiry
  validationScore: number;
  validationIssues: ValidationIssue[];
  reviewStatus: "pending_review" | "approved" | "rejected";
  reviewerNotes?: string;
  reviewedAt?: string;
  uploadedAt: string;
  /** Buyer-confirmed exemption reason (synced back to customer row when imported as buyer_select) */
  confirmedExemptionType?: EcmExemptionType;
  /** Name of the person who uploaded or signed this certificate (portal or staff) */
  submittedByName?: string;
  /** Email of the person who uploaded or signed this certificate */
  submittedByEmail?: string;
}

export interface EcmCustomerContact {
  id: string;
  name: string;
  email: string;
  role: string;
  /** Whether this contact should be CC'd on automated & default renewal reminders (default true if unset) */
  receivesReminders?: boolean;
  /** Optional 2-letter state codes this contact handles. Empty or omitted means all states. */
  assignedStates?: string[];
  /** How this contact was added to the customer record */
  source?: "manual" | "portal_upload" | "csv";
  addedAt?: string;
}

export const MAX_REMINDER_CC_RECIPIENTS = 10;
export const MAX_ASSOCIATED_USERS_PER_CUSTOMER = 50;

/**
 * Returns the deduplicated list of opted-in reminder CC emails from a customer's associatedUsers.
 * Contacts with `receivesReminders === false` are excluded so opted-out contacts are never emailed by default.
 */
export function deriveReminderCcEmails(
  associatedUsers: EcmCustomerContact[] | undefined,
  primaryEmail?: string
): string[] {
  const primaryLower = (primaryEmail || "").trim().toLowerCase();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const u of associatedUsers || []) {
    if (u.receivesReminders === false) continue;
    const em = (u.email || "").trim().toLowerCase();
    if (!em || !em.includes("@") || em === primaryLower || seen.has(em)) continue;
    seen.add(em);
    out.push(em);
  }
  return out;
}

export interface ResolvedReminderRecipients {
  to: string;
  cc: string[];
  totalMatchedCc: number;
  cappedCount: number;
  eligibleContacts: Array<EcmCustomerContact & { isPrimary: boolean }>;
  allContacts: Array<EcmCustomerContact & { isPrimary: boolean }>;
}

/**
 * Resolves the primary recipient and smart-filtered CC recipients for a customer reminder.
 * - Respects per-contact `receivesReminders` toggle (opt-out contacts are skipped).
 * - Filters by `assignedStates` when `targetStateCode` is provided (contacts with no assignedStates apply to all states).
 * - Caps CC list at `maxCc` (default 10) to avoid email provider recipient limits and spam walls.
 */
export function resolveCustomerReminderRecipients(
  customer: Pick<EcmCustomer, "id" | "contactName" | "contactEmail" | "ccEmails" | "associatedUsers">,
  targetStateCode?: string,
  maxCc: number = MAX_REMINDER_CC_RECIPIENTS
): ResolvedReminderRecipients {
  const primaryEmail = (customer.contactEmail || "").trim().toLowerCase();
  const targetSt = (targetStateCode || "").trim().toUpperCase();
  const allContacts: Array<EcmCustomerContact & { isPrimary: boolean }> = [];
  const seen = new Set<string>();

  if (primaryEmail) {
    seen.add(primaryEmail);
    allContacts.push({
      id: `primary_${customer.id}`,
      name: (customer.contactName || "").trim() || primaryEmail.split("@")[0],
      email: primaryEmail,
      role: "Primary Contact",
      receivesReminders: true,
      isPrimary: true,
    });
  }

  for (const u of customer.associatedUsers || []) {
    const em = (u.email || "").trim().toLowerCase();
    if (!em || !em.includes("@") || seen.has(em)) continue;
    seen.add(em);
    const states = Array.isArray(u.assignedStates)
      ? Array.from(
          new Set(
            u.assignedStates
              .map((s) => String(s || "").trim().toUpperCase())
              .filter((s) => /^[A-Z]{2}$/.test(s))
          )
        )
      : undefined;
    allContacts.push({
      ...u,
      email: em,
      receivesReminders: u.receivesReminders !== false,
      assignedStates: states && states.length > 0 ? states : undefined,
      isPrimary: false,
    });
  }

  // Backward compatibility: include any legacy ccEmails not yet represented in associatedUsers
  for (const rawCc of customer.ccEmails || []) {
    const em = (rawCc || "").trim().toLowerCase();
    if (!em || !em.includes("@") || seen.has(em)) continue;
    seen.add(em);
    const guessedName = em
      .split("@")[0]
      .replace(/[._-]+/g, " ")
      .replace(/\b\w/g, (m) => m.toUpperCase());
    allContacts.push({
      id: `cc_${customer.id}_${em}`,
      name: guessedName,
      email: em,
      role: "Finance",
      receivesReminders: true,
      isPrimary: false,
    });
  }

  const eligibleSecondary = allContacts.filter((c) => {
    if (c.isPrimary) return false;
    if (c.receivesReminders === false) return false;
    if (targetSt && c.assignedStates && c.assignedStates.length > 0) {
      return c.assignedStates.includes(targetSt);
    }
    return true;
  });

  const safeCap = Math.max(0, Math.min(maxCc, MAX_REMINDER_CC_RECIPIENTS));
  const cc = eligibleSecondary.slice(0, safeCap).map((c) => c.email);
  const eligibleContacts = [
    ...(allContacts[0]?.isPrimary ? [allContacts[0]] : []),
    ...eligibleSecondary.slice(0, safeCap),
  ];

  return {
    to: primaryEmail,
    cc,
    totalMatchedCc: eligibleSecondary.length,
    cappedCount: Math.max(0, eligibleSecondary.length - cc.length),
    eligibleContacts,
    allContacts,
  };
}

export interface EcmCustomer {
  id: string;
  /** ERP / Billing / Accounting Customer Code (e.g., CUS-1042, NS-884) */
  customerCode?: string;
  companyName: string;
  contactName: string;
  contactEmail: string;
  /** Additional CC recipients (e.g., tax@, ap@, controller@) who receive requests & expiry reminders */
  ccEmails?: string[];
  /** Multiple named contacts (Name, Email, Role) associated with this business */
  associatedUsers?: EcmCustomerContact[];
  stateCode: string;
  /** Additional covered states for multi-state buyers or MTC/SST multijurisdictional certificates */
  additionalStates?: string[];
  exemptionType: EcmExemptionType;
  expectedForm: string;
  /** Compliance tags/labels (e.g., DROP SHIP, VIP, AUDIT-PRIORITY) */
  labels?: string[];
  /** Internal compliance notes visible only to staff/reviewers (not shared with buyer) */
  internalNotes?: string;
  uploadToken: string;
  status: EcmCustomerStatus;
  lastRemindedAt?: string;
  createdAt: string;
  updatedAt: string;
  /** Primary / most recent certificate (kept in sync for backward compatibility) */
  certificate?: EcmCertificate;
  /** Full 1-to-Many list of all digital exemption certificates attached to this customer */
  certificates?: EcmCertificate[];
}

export function getCustomerCertificates(
  c: Pick<EcmCustomer, "certificate" | "certificates">
): EcmCertificate[] {
  const list: EcmCertificate[] = [];
  const seen = new Set<string>();
  for (const cert of c.certificates || []) {
    if (cert && cert.id && !seen.has(cert.id)) {
      seen.add(cert.id);
      list.push(cert);
    }
  }
  if (c.certificate && c.certificate.id && !seen.has(c.certificate.id)) {
    seen.add(c.certificate.id);
    list.unshift(c.certificate);
  }
  return list;
}

export function getCustomerAllStates(
  c: Pick<EcmCustomer, "stateCode" | "additionalStates" | "certificate" | "certificates">
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const addState = (raw?: string) => {
    const clean = (raw || "").trim().toUpperCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  };
  addState(c.stateCode);
  for (const st of c.additionalStates || []) addState(st);
  for (const cert of getCustomerCertificates(c)) {
    addState(cert.stateCode);
    for (const st of cert.coveredStates || []) addState(st);
  }
  return out;
}

export type EcmEmailSource = "auto" | "ai_chat" | "manual";

export interface EcmEmailLog {
  id: string;
  customerId?: string;
  recipientEmail: string;
  ccEmails?: string[];
  recipientCompany: string;
  emailType: EcmEmailType;
  subject: string;
  bodyText: string;
  providerMessageId?: string;
  deliveryStatus: EcmDeliveryStatus;
  deliveryError?: string;
  sentAt: string;
  scheduledAt?: string;
  source?: EcmEmailSource;
}

export interface EcmAuditEvent {
  id: string;
  customerId?: string;
  actor: string;
  action: string;
  details: string;
  createdAt: string;
  /** Explicit server-recorded outcome for compliance badges */
  outcome?: "success" | "warning" | "failed";
  /** Structured JSON payload recorded at event time */
  metadata?: Record<string, unknown>;
  /** Client IP address recorded at event time */
  ipAddress?: string;
  /** Client User-Agent recorded at event time */
  userAgent?: string;
  /** Tamper-evident SHA-256 chain hash */
  eventHash?: string;
  /**
   * Provenance marker. "local" = generated in the browser (never written to the
   * server-side `ecm_audit_events` log); "server" or undefined = the server log.
   * Exports label the two so an auditor can always tell verifiable records from
   * device-only annotations.
   */
  source?: "server" | "local";
}

/**
 * True when an audit event exists only on this device (client-generated, not present in
 * the immutable server log). Server events carry Postgres UUIDs; locally generated ones
 * use `aud…` ids (randomId("aud") / `aud_${Date.now()}`), so older cached workspaces are
 * classified correctly too.
 */
export function isLocalAuditEvent(ev: Pick<EcmAuditEvent, "id" | "source">): boolean {
  if (ev.source === "local") return true;
  return ev.source !== "server" && Boolean(ev.id) && ev.id.startsWith("aud");
}

export interface EcmNexusStateDetail {
  thresholdRevenue?: number;
  thresholdTransactions?: number;
  registered?: boolean;
  physical?: boolean;
  economic?: boolean;
  registration?: "permit_active" | "in_progress" | "not_registered";
  effectiveDate?: string;
  taxId?: string;
  notes?: string;
}

export type EcmReminderRepeatMode = "none" | "auto_renew" | "weekly" | "monthly";

export interface EcmFollowUpRule {
  id: string;
  campaignId: string;
  customerIds: string[];
  mode: "follow_up" | "weekly" | "monthly";
  delayDays: number;
  nextRunAt: string;
  remainingRuns: number;
  autoStopOnUpload: boolean;
  skipRecentlyEmailed: boolean;
  timeZone?: string;
  createdAt: string;
}

export interface EcmReminderCampaignOptions {
  repeatMode?: EcmReminderRepeatMode;
  addFollowUp?: boolean;
  followUpDays?: number;
  autoStopOnUpload?: boolean;
  skipRecentlyEmailed?: boolean;
  timeZone?: string;
}

export interface EcmBrandingSettings {
  portalEnabled?: boolean;
  logoUrl?: string;
  logoStoragePath?: string;
  accentColor?: string;
  portalHeadline?: string;
  portalNote?: string;
  emailSubjectTemplate?: string;
  emailIntroTemplate?: string;
  emailFooterSignature?: string;
  senderDisplayFormat?: "via_platform" | "direct";
  autoRemindersEnabled?: boolean;
  autoReminderHour?: string;
  autoReminderMinute?: string;
  autoReminderMeridiem?: "AM" | "PM";
  autoReminderTimeZone?: string;
  snoozedCustomers?: Record<string, string>;
  nexusDetails?: Record<string, EcmNexusStateDetail>;
  digestCadence?: "off" | "weekly" | "monthly";
  digestRecipientEmail?: string;
  savedReports?: EcmSavedReportEntry[];
  followUpRules?: EcmFollowUpRule[];
}

export interface EcmSavedReportEntry {
  id: string;
  reportId: string;
  title: string;
  scope: string;
  format: "csv" | "xlsx" | "zip";
  recordCount: number;
  createdAt: string;
}

export interface EcmCampaignRecipient {
  customerId?: string;
  customerName: string;
  email: string;
  stateCode?: string;
  status: EcmDeliveryStatus;
  sentAt?: string;
  error?: string;
  logId?: string;
}

export interface EcmCampaign {
  id: string;
  name: string;
  type: "bulk_reminder" | "scheduled_campaign" | "auto_cadence" | "initial_requests";
  status: "running" | "scheduled" | "succeeded" | "failed" | "canceled";
  createdAt: string;
  scheduledAt?: string;
  completedAt?: string;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  recipients: EcmCampaignRecipient[];
  source?: EcmEmailSource;
  repeatMode?: EcmReminderRepeatMode;
  followUpDays?: number;
  autoStopOnUpload?: boolean;
  skipRecentlyEmailed?: boolean;
  skippedCooldownCount?: number;
}

export interface EcmWorkspaceState {
  org: EcmUserAccount;
  customers: EcmCustomer[];
  emailLogs: EcmEmailLog[];
  auditEvents: EcmAuditEvent[];
  reminderDays: number[];
  /** Active sales tax nexus states (Exposure Zones). Empty/undefined = track all 45 sales-tax states + AK/DC. */
  nexusStates?: string[];
  teamMembers?: EcmTeamMember[];
  activeMemberId?: string;
  branding?: EcmBrandingSettings;
  campaigns?: EcmCampaign[];
}

/** Four NOMAD states with zero statewide general sales tax (DE, MT, NH, OR). */
export const NOMAD_NO_TAX_STATES: readonly string[] = ["DE", "MT", "NH", "OR"];

/** Alaska has no statewide sales tax, but local municipalities levy sales tax (ARSSTC). */
export const ALASKA_LOCAL_TAX_STATE = "AK";

export const ALL_US_STATES_51: {
  code: string;
  name: string;
  threshold: string;
  noStateTax?: boolean;
  localTaxOnly?: boolean;
}[] = [
  { code: "AL", name: "Alabama", threshold: "$250K" },
  { code: "AK", name: "Alaska", threshold: "$100K local", localTaxOnly: true },
  { code: "AZ", name: "Arizona", threshold: "$100K" },
  { code: "AR", name: "Arkansas", threshold: "$100K / 200" },
  { code: "CA", name: "California", threshold: "$500K" },
  { code: "CO", name: "Colorado", threshold: "$100K" },
  { code: "CT", name: "Connecticut", threshold: "$100K & 200" },
  { code: "DE", name: "Delaware", threshold: "No Tax", noStateTax: true },
  { code: "DC", name: "District of Columbia", threshold: "$100K / 200" },
  { code: "FL", name: "Florida", threshold: "$100K" },
  { code: "GA", name: "Georgia", threshold: "$100K / 200" },
  { code: "HI", name: "Hawaii", threshold: "$100K / 200" },
  { code: "ID", name: "Idaho", threshold: "$100K" },
  { code: "IL", name: "Illinois", threshold: "$100K" },
  { code: "IN", name: "Indiana", threshold: "$100K" },
  { code: "IA", name: "Iowa", threshold: "$100K" },
  { code: "KS", name: "Kansas", threshold: "$100K" },
  { code: "KY", name: "Kentucky", threshold: "$100K" },
  { code: "LA", name: "Louisiana", threshold: "$100K" },
  { code: "ME", name: "Maine", threshold: "$100K" },
  { code: "MD", name: "Maryland", threshold: "$100K / 200" },
  { code: "MA", name: "Massachusetts", threshold: "$100K" },
  { code: "MI", name: "Michigan", threshold: "$100K / 200" },
  { code: "MN", name: "Minnesota", threshold: "$100K / 200" },
  { code: "MS", name: "Mississippi", threshold: "$250K" },
  { code: "MO", name: "Missouri", threshold: "$100K" },
  { code: "MT", name: "Montana", threshold: "No Tax", noStateTax: true },
  { code: "NE", name: "Nebraska", threshold: "$100K / 200" },
  { code: "NV", name: "Nevada", threshold: "$100K / 200" },
  { code: "NH", name: "New Hampshire", threshold: "No Tax", noStateTax: true },
  { code: "NJ", name: "New Jersey", threshold: "$100K / 200" },
  { code: "NM", name: "New Mexico", threshold: "$100K" },
  { code: "NY", name: "New York", threshold: "$500K & 100" },
  { code: "NC", name: "North Carolina", threshold: "$100K" },
  { code: "ND", name: "North Dakota", threshold: "$100K" },
  { code: "OH", name: "Ohio", threshold: "$100K / 200" },
  { code: "OK", name: "Oklahoma", threshold: "$100K" },
  { code: "OR", name: "Oregon", threshold: "No Tax", noStateTax: true },
  { code: "PA", name: "Pennsylvania", threshold: "$100K" },
  { code: "RI", name: "Rhode Island", threshold: "$100K / 200" },
  { code: "SC", name: "South Carolina", threshold: "$100K" },
  { code: "SD", name: "South Dakota", threshold: "$100K" },
  { code: "TN", name: "Tennessee", threshold: "$100K" },
  { code: "TX", name: "Texas", threshold: "$500K" },
  { code: "UT", name: "Utah", threshold: "$100K" },
  { code: "VT", name: "Vermont", threshold: "$100K / 200" },
  { code: "VA", name: "Virginia", threshold: "$100K / 200" },
  { code: "WA", name: "Washington", threshold: "$100K" },
  { code: "WV", name: "West Virginia", threshold: "$100K / 200" },
  { code: "WI", name: "Wisconsin", threshold: "$100K" },
  { code: "WY", name: "Wyoming", threshold: "$100K" },
];

export type NexusExposureStatus = "in_nexus" | "out_of_nexus" | "no_sales_tax";

export function evaluateCustomerNexus(
  customer: Pick<EcmCustomer, "stateCode" | "additionalStates">,
  nexusStates?: string[]
): { status: NexusExposureStatus; matchedStates: string[] } {
  const states = getCustomerAllStates(customer);
  if (states.length === 0) return { status: "in_nexus", matchedStates: [] };

  const nonNomad = states.filter((st) => !NOMAD_NO_TAX_STATES.includes(st));
  if (nonNomad.length === 0) {
    return { status: "no_sales_tax", matchedStates: [] };
  }

  const active = (nexusStates || []).map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (active.length === 0) {
    return { status: "in_nexus", matchedStates: nonNomad };
  }

  const matched = nonNomad.filter((st) => active.includes(st));
  if (matched.length > 0) {
    return { status: "in_nexus", matchedStates: matched };
  }
  return { status: "out_of_nexus", matchedStates: [] };
}

export const US_STATES: { code: string; name: string; defaultForm: string; annualExpiry?: boolean }[] = [
  { code: "CA", name: "California", defaultForm: "CDTFA-230 (Resale) / CDTFA-400-DP (Direct-Pay)" },
  { code: "CO", name: "Colorado", defaultForm: "DR 5002 / Signed Negotiated MSA (HB 26-1223)" },
  { code: "NY", name: "New York", defaultForm: "Form ST-120 (Resale) / ST-119.1" },
  { code: "TX", name: "Texas", defaultForm: "Form 01-339 (Sales & Use Tax Resale)" },
  { code: "FL", name: "Florida", defaultForm: "Form DR-13 (Annual Resale — Expires Dec 31)", annualExpiry: true },
  { code: "WA", name: "Washington", defaultForm: "Reseller Permit / Digital Goods MPU" },
  { code: "IL", name: "Illinois", defaultForm: "Form CRT-61 (Certificate of Resale)" },
  { code: "PA", name: "Pennsylvania", defaultForm: "Form REV-1220 (Exemption Certificate)" },
  { code: "MA", name: "Massachusetts", defaultForm: "Form ST-4 (Resale) / ST-12" },
  { code: "OH", name: "Ohio", defaultForm: "Unit / Blanket Exemption Certificate" },
  { code: "GA", name: "Georgia", defaultForm: "Form ST-5 (Sales Tax Certificate)" },
  { code: "NC", name: "North Carolina", defaultForm: "Form E-595E (Streamlined Sales Tax)" },
  { code: "NJ", name: "New Jersey", defaultForm: "Form ST-3 (Resale Certificate)" },
  { code: "VA", name: "Virginia", defaultForm: "Form ST-10 (Resale Certificate)" },
  { code: "AZ", name: "Arizona", defaultForm: "Form 5000 (TPT Exemption Certificate)" },
  { code: "UT", name: "Utah", defaultForm: "Form TC-721 (Exemption Certificate)" },
  { code: "CT", name: "Connecticut", defaultForm: "Sales and Use Tax Resale Certificate" },
  { code: "MN", name: "Minnesota", defaultForm: "Form ST3 (Certificate of Exemption)" },
  { code: "MI", name: "Michigan", defaultForm: "Form 3372 (Sales & Use Tax Exemption)" },
  { code: "TN", name: "Tennessee", defaultForm: "Blanket Certificate of Resale" },
];

export const EXEMPTION_TYPE_LABELS: Record<EcmExemptionType, { label: string; defaultForm: string }> = {
  buyer_select: { label: "To Be Confirmed by Buyer", defaultForm: "Buyer Confirms in Portal" },
  resale: { label: "Resale / Distributor", defaultForm: "State Resale Certificate" },
  ca_direct_pay_5m: { label: "CA SB 122 >$5M Direct-Pay", defaultForm: "CDTFA-400-DP (Direct-Pay Permit)" },
  ca_rd_partial: { label: "CA R&D Partial Exemption", defaultForm: "CDTFA-230-M (Reg. 1525.4)" },
  co_negotiated_msa: { label: "CO Signed Negotiated MSA", defaultForm: "Executed Enterprise MSA (HB 26-1223)" },
  nonprofit: { label: "Nonprofit 501(c)(3)", defaultForm: "State Nonprofit Exemption Cert" },
  government: { label: "Government / Education", defaultForm: "Gov / Public Agency Exemption Cert" },
  mpu_software: { label: "Multiple Points of Use (MPU)", defaultForm: "MPU Software Exemption Cert" },
};
