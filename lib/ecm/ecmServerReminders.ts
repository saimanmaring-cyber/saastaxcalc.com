import { writeAuditEvent } from "@/lib/ecm/ecmAuditLog";
import { atomicPatchOrgBranding } from "@/lib/ecm/ecmBrandingPatch";
import { invalidateWorkspaceLoadCacheNow } from "@/lib/ecm/ecmRedisCache";
import type { EcmCampaign, EcmFollowUpRule } from "@/lib/ecm/ecmTypes";

export interface SupabaseRestConfig {
  supabaseUrl: string;
  headers: Record<string, string>;
}

interface EmailLogDbRow {
  id: string;
  org_id: string;
  customer_id?: string | null;
  recipient_email?: string;
  recipient_company?: string;
  provider_message_id?: string | null;
  delivery_status?: string;
  sent_at?: string;
}

export function validateScheduledAtIso(raw: unknown):
  | { ok: true; iso: string }
  | { ok: false; error: string } {
  if (typeof raw !== "string" || !raw.trim()) {
    return { ok: false, error: "Please choose a valid future date and time." };
  }
  const parsedMs = Date.parse(raw);
  const nowMs = Date.now();
  const maxWindowMs = 30 * 24 * 60 * 60 * 1000;
  if (!Number.isFinite(parsedMs)) {
    return { ok: false, error: "Invalid scheduled date/time format." };
  }
  if (parsedMs <= nowMs + 30 * 1000) {
    return {
      ok: false,
      error: "Scheduled time must be at least 1 minute in the future.",
    };
  }
  if (parsedMs > nowMs + maxWindowMs) {
    return {
      ok: false,
      error: "Scheduled time cannot be more than 30 days in the future.",
    };
  }
  return { ok: true, iso: new Date(parsedMs).toISOString() };
}

export async function cancelResendScheduledEmail(
  providerMessageId: string
): Promise<{ ok: boolean; alreadyFinalized?: boolean; error?: string }> {
  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  if (!resendKey) {
    return { ok: false, error: "RESEND_API_KEY is not configured on the server." };
  }
  try {
    const res = await fetch(
      `https://api.resend.com/emails/${encodeURIComponent(providerMessageId)}/cancel`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        signal: AbortSignal.timeout(8000),
      }
    );
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    const msg = String(body?.message || `Resend cancel failed (${res.status})`);
    if (
      res.status === 404 ||
      res.status === 409 ||
      res.status === 422 ||
      /already|cannot be canceled|not scheduled|not found/i.test(msg)
    ) {
      return { ok: true, alreadyFinalized: true };
    }
    return { ok: false, error: msg };
  } catch (err) {
    return { ok: false, error: (err as Error).message || "Network error canceling email." };
  }
}

export async function rescheduleResendScheduledEmail(
  providerMessageId: string,
  scheduledAtIso: string
): Promise<{ ok: boolean; error?: string }> {
  const resendKey = (process.env.RESEND_API_KEY || "").trim();
  if (!resendKey) {
    return { ok: false, error: "RESEND_API_KEY is not configured on the server." };
  }
  try {
    const res = await fetch(
      `https://api.resend.com/emails/${encodeURIComponent(providerMessageId)}`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ scheduled_at: scheduledAtIso }),
        signal: AbortSignal.timeout(8000),
      }
    );
    if (res.ok) return { ok: true };
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    return {
      ok: false,
      error: String(body?.message || `Resend reschedule failed (${res.status})`),
    };
  } catch (err) {
    return { ok: false, error: (err as Error).message || "Network error rescheduling email." };
  }
}

async function loadLatestWorkspaceSnapshot(
  cfg: SupabaseRestConfig,
  orgId: string
): Promise<{ orgEmail: string; workspaceJson: Record<string, unknown> } | null> {
  const res = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_workspace_snapshots?org_id=eq.${encodeURIComponent(orgId)}&select=org_email,workspace_json&order=updated_at.desc&limit=1`,
    { headers: cfg.headers, cache: "no-store" }
  ).catch(() => null);
  if (!res || !res.ok) return null;
  const rows = (await res.json().catch(() => [])) as Array<{
    org_email?: string;
    workspace_json?: unknown;
  }>;
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const wsJson =
    rows[0]?.workspace_json && typeof rows[0].workspace_json === "object"
      ? { ...(rows[0].workspace_json as Record<string, unknown>) }
      : {};
  return {
    orgEmail: String(rows[0]?.org_email || `workspace:${orgId}`),
    workspaceJson: wsJson,
  };
}

async function saveWorkspaceSnapshot(
  cfg: SupabaseRestConfig,
  orgId: string,
  orgEmail: string,
  workspaceJson: Record<string, unknown>
): Promise<boolean> {
  const res = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_workspace_snapshots?on_conflict=org_email`,
    {
      method: "POST",
      headers: { ...cfg.headers, Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify({
        org_email: orgEmail || `workspace:${orgId}`,
        org_id: orgId,
        workspace_json: workspaceJson,
        updated_at: new Date().toISOString(),
      }),
    }
  ).catch(() => null);
  return Boolean(res?.ok);
}

async function updateCampaignsInSnapshot(
  cfg: SupabaseRestConfig,
  orgId: string,
  mutate: (campaigns: EcmCampaign[]) => { campaigns: EcmCampaign[]; changed: boolean }
): Promise<void> {
  const snap = await loadLatestWorkspaceSnapshot(cfg, orgId);
  if (!snap) return;
  const current = Array.isArray(snap.workspaceJson.campaigns)
    ? (snap.workspaceJson.campaigns as EcmCampaign[])
    : [];
  const { campaigns, changed } = mutate(current);
  if (!changed) return;
  snap.workspaceJson.campaigns = campaigns;
  await saveWorkspaceSnapshot(cfg, orgId, snap.orgEmail, snap.workspaceJson);
}

export async function cancelScheduledEmailLog(params: {
  cfg: SupabaseRestConfig;
  orgId: string;
  logId: string;
  actor: string;
}): Promise<{ ok: boolean; error?: string; canceledLogId?: string }> {
  const { cfg, orgId, logId, actor } = params;
  const lookupRes = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_email_logs?id=eq.${encodeURIComponent(logId)}&org_id=eq.${encodeURIComponent(orgId)}&select=id,org_id,customer_id,recipient_email,recipient_company,provider_message_id,delivery_status,sent_at&limit=1`,
    { headers: cfg.headers, cache: "no-store" }
  );
  if (!lookupRes.ok) {
    return { ok: false, error: "Could not load scheduled email record." };
  }
  const rows = (await lookupRes.json().catch(() => [])) as EmailLogDbRow[];
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, error: "Scheduled email not found." };
  }
  const row = rows[0];
  if (row.delivery_status !== "scheduled") {
    return {
      ok: false,
      error: `Only scheduled emails can be canceled (current status: ${row.delivery_status || "unknown"}).`,
    };
  }

  if (row.provider_message_id) {
    const cancelRes = await cancelResendScheduledEmail(String(row.provider_message_id));
    if (!cancelRes.ok) {
      return { ok: false, error: cancelRes.error || "Could not cancel email with delivery provider." };
    }
  }

  const patchRes = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_email_logs?id=eq.${encodeURIComponent(row.id)}&org_id=eq.${encodeURIComponent(orgId)}`,
    {
      method: "PATCH",
      headers: cfg.headers,
      body: JSON.stringify({ delivery_status: "canceled" }),
    }
  );
  if (!patchRes.ok) {
    return { ok: false, error: "Failed to update email log status." };
  }

  await updateCampaignsInSnapshot(cfg, orgId, (campaigns) => {
    let changed = false;
    const next = campaigns.map((camp) => {
      let campChanged = false;
      const nextRecipients = (camp.recipients || []).map((rec) => {
        if (rec.logId === row.id && rec.status === "scheduled") {
          campChanged = true;
          return { ...rec, status: "canceled" as const };
        }
        return rec;
      });
      if (!campChanged) return camp;
      changed = true;
      const allCanceled =
        nextRecipients.length > 0 && nextRecipients.every((r) => r.status === "canceled");
      return {
        ...camp,
        recipients: nextRecipients,
        ...(camp.status === "scheduled" && allCanceled ? { status: "canceled" as const } : {}),
      };
    });
    return { campaigns: next, changed };
  });

  await writeAuditEvent(cfg, {
    orgId,
    customerId: row.customer_id || null,
    actor,
    action: "REMINDER_CANCELED",
    details: `Canceled scheduled reminder to ${row.recipient_company || row.recipient_email || "customer"} (${row.recipient_email || ""}).`,
  });
  await invalidateWorkspaceLoadCacheNow(orgId).catch(() => {});

  return { ok: true, canceledLogId: row.id };
}

export async function rescheduleScheduledEmailLog(params: {
  cfg: SupabaseRestConfig;
  orgId: string;
  logId: string;
  scheduledAtIso: string;
  actor: string;
}): Promise<{ ok: boolean; error?: string; scheduledAt?: string }> {
  const { cfg, orgId, logId, scheduledAtIso, actor } = params;
  const check = validateScheduledAtIso(scheduledAtIso);
  if (!check.ok) return { ok: false, error: check.error };

  const lookupRes = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_email_logs?id=eq.${encodeURIComponent(logId)}&org_id=eq.${encodeURIComponent(orgId)}&select=id,org_id,customer_id,recipient_email,recipient_company,provider_message_id,delivery_status,sent_at&limit=1`,
    { headers: cfg.headers, cache: "no-store" }
  );
  if (!lookupRes.ok) {
    return { ok: false, error: "Could not load scheduled email record." };
  }
  const rows = (await lookupRes.json().catch(() => [])) as EmailLogDbRow[];
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, error: "Scheduled email not found." };
  }
  const row = rows[0];
  if (row.delivery_status !== "scheduled") {
    return {
      ok: false,
      error: `Only scheduled emails can be rescheduled (current status: ${row.delivery_status || "unknown"}).`,
    };
  }

  if (row.provider_message_id) {
    const reschedRes = await rescheduleResendScheduledEmail(
      String(row.provider_message_id),
      check.iso
    );
    if (!reschedRes.ok) {
      return { ok: false, error: reschedRes.error || "Could not reschedule email with delivery provider." };
    }
  }

  const patchRes = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_email_logs?id=eq.${encodeURIComponent(row.id)}&org_id=eq.${encodeURIComponent(orgId)}`,
    {
      method: "PATCH",
      headers: cfg.headers,
      body: JSON.stringify({ sent_at: check.iso }),
    }
  );
  if (!patchRes.ok) {
    return { ok: false, error: "Failed to save new schedule time." };
  }

  await updateCampaignsInSnapshot(cfg, orgId, (campaigns) => {
    let changed = false;
    const next = campaigns.map((camp) => {
      let campChanged = false;
      const nextRecipients = (camp.recipients || []).map((rec) => {
        if (rec.logId === row.id) {
          campChanged = true;
          return { ...rec, sentAt: check.iso };
        }
        return rec;
      });
      if (!campChanged) return camp;
      changed = true;
      return {
        ...camp,
        recipients: nextRecipients,
        ...(camp.status === "scheduled" && nextRecipients.length === 1
          ? { scheduledAt: check.iso }
          : {}),
      };
    });
    return { campaigns: next, changed };
  });

  await writeAuditEvent(cfg, {
    orgId,
    customerId: row.customer_id || null,
    actor,
    action: "REMINDER_RESCHEDULED",
    details: `Rescheduled reminder to ${row.recipient_company || row.recipient_email || "customer"} for ${check.iso}.`,
  });
  await invalidateWorkspaceLoadCacheNow(orgId).catch(() => {});

  return { ok: true, scheduledAt: check.iso };
}

export async function cancelScheduledCampaign(params: {
  cfg: SupabaseRestConfig;
  orgId: string;
  campaignId: string;
  actor: string;
}): Promise<{ ok: boolean; error?: string; canceledCount: number }> {
  const { cfg, orgId, campaignId, actor } = params;
  const snap = await loadLatestWorkspaceSnapshot(cfg, orgId);
  const campaigns = Array.isArray(snap?.workspaceJson?.campaigns)
    ? (snap!.workspaceJson.campaigns as EcmCampaign[])
    : [];
  const targetCamp = campaigns.find((c) => c.id === campaignId);
  if (!targetCamp) {
    return { ok: false, error: "Scheduled batch not found.", canceledCount: 0 };
  }
  if (targetCamp.status !== "scheduled") {
    return {
      ok: false,
      error: "Only scheduled batches can be canceled.",
      canceledCount: 0,
    };
  }

  const logIds = Array.from(
    new Set(
      (targetCamp.recipients || [])
        .map((r) => r.logId)
        .filter((id): id is string => Boolean(id))
    )
  );
  const custIds = Array.from(
    new Set(
      (targetCamp.recipients || [])
        .map((r) => r.customerId)
        .filter((id): id is string => Boolean(id))
    )
  );

  let matchedLogs: EmailLogDbRow[] = [];
  if (logIds.length > 0) {
    const res = await fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_email_logs?org_id=eq.${encodeURIComponent(orgId)}&id=in.(${logIds.map(encodeURIComponent).join(",")})&delivery_status=eq.scheduled&select=id,org_id,customer_id,recipient_email,recipient_company,provider_message_id,delivery_status,sent_at`,
      { headers: cfg.headers, cache: "no-store" }
    ).catch(() => null);
    if (res?.ok) {
      const rows = (await res.json().catch(() => [])) as EmailLogDbRow[];
      if (Array.isArray(rows)) matchedLogs = rows;
    }
  } else if (custIds.length > 0) {
    const res = await fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_email_logs?org_id=eq.${encodeURIComponent(orgId)}&customer_id=in.(${custIds.map(encodeURIComponent).join(",")})&delivery_status=eq.scheduled&select=id,org_id,customer_id,recipient_email,recipient_company,provider_message_id,delivery_status,sent_at`,
      { headers: cfg.headers, cache: "no-store" }
    ).catch(() => null);
    if (res?.ok) {
      const rows = (await res.json().catch(() => [])) as EmailLogDbRow[];
      if (Array.isArray(rows)) {
        const targetTime = targetCamp.scheduledAt ? Date.parse(targetCamp.scheduledAt) : NaN;
        matchedLogs = Number.isFinite(targetTime)
          ? rows.filter((r) => {
              const t = r.sent_at ? Date.parse(r.sent_at) : NaN;
              return Number.isFinite(t) && Math.abs(t - targetTime) <= 120_000;
            })
          : rows;
      }
    }
  }

  let canceledCount = 0;
  for (const log of matchedLogs) {
    if (log.provider_message_id) {
      const cRes = await cancelResendScheduledEmail(String(log.provider_message_id));
      if (!cRes.ok) {
        return {
          ok: false,
          error: cRes.error || "Could not cancel one or more scheduled emails.",
          canceledCount,
        };
      }
    }
    const patchRes = await fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_email_logs?id=eq.${encodeURIComponent(log.id)}&org_id=eq.${encodeURIComponent(orgId)}`,
      {
        method: "PATCH",
        headers: cfg.headers,
        body: JSON.stringify({ delivery_status: "canceled" }),
      }
    );
    if (patchRes.ok) canceledCount++;
  }

  if (snap) {
    snap.workspaceJson.campaigns = campaigns.map((c) => {
      if (c.id !== campaignId) return c;
      return {
        ...c,
        status: "canceled" as const,
        recipients: (c.recipients || []).map((r) =>
          r.status === "scheduled" ? { ...r, status: "canceled" as const } : r
        ),
      };
    });
    await saveWorkspaceSnapshot(cfg, orgId, snap.orgEmail, snap.workspaceJson);
  }

  // Remove any follow-up rule attached to this campaign
  await atomicPatchOrgBranding({
    supabaseUrl: cfg.supabaseUrl,
    serviceKey: cfg.headers.apikey,
    orgId,
    mutate: (cur) => {
      if (!Array.isArray(cur.followUpRules)) return null;
      const rules = cur.followUpRules as EcmFollowUpRule[];
      const next = rules.filter((r) => r.campaignId !== campaignId);
      if (next.length === rules.length) return null;
      return { ...cur, followUpRules: next };
    },
  }).catch(() => {});

  await writeAuditEvent(cfg, {
    orgId,
    actor,
    action: "CAMPAIGN_CANCELED",
    details: `Canceled scheduled batch "${targetCamp.name}" (${canceledCount || targetCamp.totalRecipients} recipient(s)).`,
  });
  await invalidateWorkspaceLoadCacheNow(orgId).catch(() => {});

  return { ok: true, canceledCount };
}

export async function rescheduleScheduledCampaign(params: {
  cfg: SupabaseRestConfig;
  orgId: string;
  campaignId: string;
  scheduledAtIso: string;
  actor: string;
}): Promise<{ ok: boolean; error?: string; scheduledAt?: string }> {
  const { cfg, orgId, campaignId, scheduledAtIso, actor } = params;
  const check = validateScheduledAtIso(scheduledAtIso);
  if (!check.ok) return { ok: false, error: check.error };

  const snap = await loadLatestWorkspaceSnapshot(cfg, orgId);
  const campaigns = Array.isArray(snap?.workspaceJson?.campaigns)
    ? (snap!.workspaceJson.campaigns as EcmCampaign[])
    : [];
  const targetCamp = campaigns.find((c) => c.id === campaignId);
  if (!targetCamp) {
    return { ok: false, error: "Scheduled batch not found." };
  }
  if (targetCamp.status !== "scheduled") {
    return { ok: false, error: "Only scheduled batches can be rescheduled." };
  }

  const logIds = Array.from(
    new Set(
      (targetCamp.recipients || [])
        .map((r) => r.logId)
        .filter((id): id is string => Boolean(id))
    )
  );

  let matchedLogs: EmailLogDbRow[] = [];
  if (logIds.length > 0) {
    const res = await fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_email_logs?org_id=eq.${encodeURIComponent(orgId)}&id=in.(${logIds.map(encodeURIComponent).join(",")})&delivery_status=eq.scheduled&select=id,org_id,customer_id,recipient_email,recipient_company,provider_message_id,delivery_status,sent_at`,
      { headers: cfg.headers, cache: "no-store" }
    ).catch(() => null);
    if (res?.ok) {
      const rows = (await res.json().catch(() => [])) as EmailLogDbRow[];
      if (Array.isArray(rows)) matchedLogs = rows;
    }
  }

  for (const log of matchedLogs) {
    if (log.provider_message_id) {
      const rRes = await rescheduleResendScheduledEmail(
        String(log.provider_message_id),
        check.iso
      );
      if (!rRes.ok) {
        return {
          ok: false,
          error: rRes.error || "Could not reschedule one or more emails in this batch.",
        };
      }
    }
    await fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_email_logs?id=eq.${encodeURIComponent(log.id)}&org_id=eq.${encodeURIComponent(orgId)}`,
      {
        method: "PATCH",
        headers: cfg.headers,
        body: JSON.stringify({ sent_at: check.iso }),
      }
    );
  }

  if (snap) {
    snap.workspaceJson.campaigns = campaigns.map((c) => {
      if (c.id !== campaignId) return c;
      return {
        ...c,
        scheduledAt: check.iso,
        recipients: (c.recipients || []).map((r) =>
          r.status === "scheduled" ? { ...r, sentAt: check.iso } : r
        ),
      };
    });
    await saveWorkspaceSnapshot(cfg, orgId, snap.orgEmail, snap.workspaceJson);
  }

  await writeAuditEvent(cfg, {
    orgId,
    actor,
    action: "CAMPAIGN_RESCHEDULED",
    details: `Rescheduled batch "${targetCamp.name}" for ${check.iso}.`,
  });
  await invalidateWorkspaceLoadCacheNow(orgId).catch(() => {});

  return { ok: true, scheduledAt: check.iso };
}

export async function cancelScheduledRemindersForCustomer(params: {
  cfg: SupabaseRestConfig;
  orgId: string;
  customerId: string;
  reason?: string;
  actor?: string;
}): Promise<{ canceledEmailCount: number; canceledRuleCount: number; canceledLogIds: string[] }> {
  const { cfg, orgId, customerId, reason = "certificate_uploaded", actor = "Auto-Reminder Engine" } =
    params;

  const lookupRes = await fetch(
    `${cfg.supabaseUrl}/rest/v1/ecm_email_logs?org_id=eq.${encodeURIComponent(orgId)}&customer_id=eq.${encodeURIComponent(customerId)}&delivery_status=eq.scheduled&select=id,org_id,customer_id,recipient_email,recipient_company,provider_message_id,delivery_status`,
    { headers: cfg.headers, cache: "no-store" }
  ).catch(() => null);

  const scheduledRows: EmailLogDbRow[] =
    lookupRes && lookupRes.ok ? ((await lookupRes.json().catch(() => [])) as EmailLogDbRow[]) : [];

  const canceledLogIds: string[] = [];
  for (const row of Array.isArray(scheduledRows) ? scheduledRows : []) {
    if (row.provider_message_id) {
      const cRes = await cancelResendScheduledEmail(String(row.provider_message_id));
      if (!cRes.ok) continue;
    }
    const patchRes = await fetch(
      `${cfg.supabaseUrl}/rest/v1/ecm_email_logs?id=eq.${encodeURIComponent(row.id)}&org_id=eq.${encodeURIComponent(orgId)}`,
      {
        method: "PATCH",
        headers: cfg.headers,
        body: JSON.stringify({ delivery_status: "canceled" }),
      }
    ).catch(() => null);
    if (patchRes?.ok) {
      canceledLogIds.push(row.id);
    }
  }

  if (canceledLogIds.length > 0) {
    const canceledSet = new Set(canceledLogIds);
    await updateCampaignsInSnapshot(cfg, orgId, (campaigns) => {
      let changed = false;
      const next = campaigns.map((camp) => {
        let campChanged = false;
        const nextRecipients = (camp.recipients || []).map((rec) => {
          if (
            rec.status === "scheduled" &&
            ((rec.logId && canceledSet.has(rec.logId)) || rec.customerId === customerId)
          ) {
            campChanged = true;
            return { ...rec, status: "canceled" as const };
          }
          return rec;
        });
        if (!campChanged) return camp;
        changed = true;
        const allCanceled =
          nextRecipients.length > 0 && nextRecipients.every((r) => r.status === "canceled");
        return {
          ...camp,
          recipients: nextRecipients,
          ...(camp.status === "scheduled" && allCanceled ? { status: "canceled" as const } : {}),
        };
      });
      return { campaigns: next, changed };
    });
  }

  let canceledRuleCount = 0;
  await atomicPatchOrgBranding({
    supabaseUrl: cfg.supabaseUrl,
    serviceKey: cfg.headers.apikey,
    orgId,
    mutate: (cur) => {
      if (!Array.isArray(cur.followUpRules) || cur.followUpRules.length === 0) return null;
      const rules = cur.followUpRules as EcmFollowUpRule[];
      let changed = false;
      const nextRules: EcmFollowUpRule[] = [];
      for (const rule of rules) {
        if (
          rule.autoStopOnUpload !== false &&
          Array.isArray(rule.customerIds) &&
          rule.customerIds.includes(customerId)
        ) {
          changed = true;
          canceledRuleCount++;
          const remainingCustomers = rule.customerIds.filter((id) => id !== customerId);
          if (remainingCustomers.length > 0) {
            nextRules.push({ ...rule, customerIds: remainingCustomers });
          }
        } else {
          nextRules.push(rule);
        }
      }
      if (!changed) return null;
      return { ...cur, followUpRules: nextRules };
    },
  }).catch(() => {});

  if (canceledLogIds.length > 0 || canceledRuleCount > 0) {
    await writeAuditEvent(cfg, {
      orgId,
      customerId,
      actor,
      action: "SCHEDULED_REMINDERS_AUTO_CANCELED",
      details: `Automatically stopped ${canceledLogIds.length} scheduled reminder(s) and ${canceledRuleCount} follow-up rule(s) after ${reason === "certificate_approved" ? "certificate approval" : "certificate upload"}.`,
    });
    await invalidateWorkspaceLoadCacheNow(orgId).catch(() => {});
  }

  return {
    canceledEmailCount: canceledLogIds.length,
    canceledRuleCount,
    canceledLogIds,
  };
}
