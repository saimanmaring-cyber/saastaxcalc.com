const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function loadTsModule(relativePath, mocks = {}, cache = {}) {
  const fullPath = path.join(process.cwd(), relativePath);
  if (cache[fullPath]) return cache[fullPath].exports;
  const source = fs.readFileSync(fullPath, "utf8");
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
    fileName: fullPath,
  }).outputText;

  const mod = { exports: {} };
  cache[fullPath] = mod;
  const fn = new Function("require", "module", "exports", "__filename", "__dirname", transpiled);
  const customRequire = (id) => {
    if (Object.prototype.hasOwnProperty.call(mocks, id)) {
      return mocks[id];
    }
    if (id.startsWith("./") || id.startsWith("../")) {
      const resolvedTs = path.resolve(path.dirname(fullPath), `${id}.ts`);
      if (fs.existsSync(resolvedTs)) {
        const rel = path.relative(process.cwd(), resolvedTs);
        return loadTsModule(rel, mocks, cache);
      }
    }
    if (id.startsWith("@/")) {
      const resolvedTs = path.join(process.cwd(), `${id.slice(2)}.ts`);
      if (fs.existsSync(resolvedTs)) {
        const rel = path.relative(process.cwd(), resolvedTs);
        return loadTsModule(rel, mocks, cache);
      }
    }
    return require(id);
  };
  fn(customRequire, mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

function testSendEmailRoutePersistsLogsAndUpdatesLastReminded() {
  const routeSrc = fs.readFileSync(
    path.join(process.cwd(), "app/api/ecm/send-email/route.ts"),
    "utf8"
  );
  assert.match(routeSrc, /persistComplianceLog/);
  assert.match(routeSrc, /ecm_email_logs/);
  assert.match(routeSrc, /last_reminded_at/);
  assert.match(routeSrc, /invalidateWorkspaceLoadCacheNow/);
  assert.match(routeSrc, /log_id:\s*logId/);
  assert.match(routeSrc, /delivery_status:\s*"failed"/);

  const serverOrgSrc = fs.readFileSync(
    path.join(process.cwd(), "lib/ecm/ecmServerOrg.ts"),
    "utf8"
  );
  assert.match(serverOrgSrc, /customerId:\s*saved\.id/);
}

function testWorkflowLogIdPropagationAndApplyResult() {
  const workflow = loadTsModule("lib/ecm/ecmWorkflow.ts", {
    "./ecmSession": {
      loadOrInitWorkspace: () => ({}),
      writeOrgWorkspace: () => {},
      saveOrgProfile: () => {},
      listEntitiesForUser: () => [],
      getActiveOrg: () => null,
      listStoredOrgs: () => [],
      randomId: (p) => `${p}_test`,
      readOrgWorkspace: () => null,
      setActiveOrg: () => {},
      deleteOrgProfile: () => {},
    },
  });

  const ws = {
    org: {
      id: "org_1",
      companyName: "Test Co",
      fullName: "Admin",
      email: "admin@test.com",
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    customers: [],
    emailLogs: [
      {
        id: "local_tmp_1",
        customerId: "cust_1",
        recipientEmail: "buyer@example.com",
        subject: "Test",
        bodyPreview: "Preview",
        emailType: "initial_request",
        deliveryStatus: "queued",
        sentAt: "2026-12-15T00:00:00.000Z",
      },
    ],
    auditEvents: [],
    reminderDays: [60, 30, 7],
    nexusStates: ["CA"],
  };

  const updated = workflow.applyEmailDeliveryResult(ws, "local_tmp_1", {
    status: "scheduled",
    messageId: "resend_msg_123",
    logId: "cloud_log_999",
  });

  assert.equal(updated.emailLogs[0].id, "cloud_log_999");
  assert.equal(updated.emailLogs[0].providerMessageId, "resend_msg_123");
  assert.equal(updated.emailLogs[0].deliveryStatus, "scheduled");

  const workflowSrc = fs.readFileSync(
    path.join(process.cwd(), "lib/ecm/ecmWorkflow.ts"),
    "utf8"
  );
  assert.match(workflowSrc, /logId:\s*typeof data\?\.log_id === "string" \? data\.log_id : undefined/);
}

function testDashboardHasNoFakeScheduledFlipAndDedupesByProviderId() {
  const dashboardSrc = fs.readFileSync(
    path.join(process.cwd(), "app/exemptions/dashboard/page.tsx"),
    "utf8"
  );

  // Must not contain the old fake client-side flip comment or forced status overwrite
  assert.doesNotMatch(dashboardSrc, /flip to "Sent" right on time/);
  assert.doesNotMatch(dashboardSrc, /Automatically reconcile any scheduled campaigns & email logs whose delivery time has passed/);

  // Must dedupe cloud logs by providerMessageId as well as id
  assert.match(dashboardSrc, /cloudProviderIds/);
  assert.match(dashboardSrc, /lastScheduledRefreshRef/);
  assert.match(dashboardSrc, /logId:\s*res\?\.logId \|\| r\.logId/);
}

async function testServerRemindersCancelAndReschedule() {
  const originalFetch = global.fetch;
  const originalResendKey = process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY = "re_test_key";

  let logRow = {
    id: "log_sched_1",
    org_id: "org_1",
    customer_id: "cust_1",
    recipient_email: "buyer@acme.com",
    recipient_company: "Acme Corp",
    delivery_status: "scheduled",
    provider_message_id: "resend_msg_1",
    sent_at: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
  };

  let snapshotState = {
    campaigns: [
      {
        id: "camp_1",
        orgId: "org_1",
        name: "Scheduled Batch",
        type: "scheduled_campaign",
        status: "scheduled",
        createdAt: new Date().toISOString(),
        scheduledAt: logRow.sent_at,
        totalRecipients: 1,
        sentCount: 0,
        failedCount: 0,
        recipients: [
          {
            customerId: "cust_1",
            companyName: "Acme Corp",
            email: "buyer@acme.com",
            stateCode: "CA",
            status: "scheduled",
            logId: "log_sched_1",
          },
        ],
      },
    ],
    branding: {
      followUpRules: [
        {
          id: "rule_auto_stop",
          customerIds: ["cust_1"],
          cooldownDays: 7,
          maxReminders: 3,
          remindersSent: 1,
          autoStopOnUpload: true,
        },
        {
          id: "rule_keep",
          customerIds: ["cust_1"],
          cooldownDays: 7,
          maxReminders: 3,
          remindersSent: 1,
          autoStopOnUpload: false,
        },
      ],
    },
  };

  const resendCalls = [];
  global.fetch = async (url, init) => {
    const urlStr = String(url);
    const method = (init?.method || "GET").toUpperCase();
    const body = init?.body ? JSON.parse(init.body) : null;

    if (urlStr.startsWith("https://api.resend.com/")) {
      resendCalls.push({ url: urlStr, method, body });
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: "resend_msg_1" }),
        text: async () => JSON.stringify({ id: "resend_msg_1" }),
      };
    }

    if (urlStr.includes("/rest/v1/ecm_email_logs")) {
      if (method === "GET") {
        const matchesScheduled = !urlStr.includes("delivery_status=eq.scheduled") || logRow.delivery_status === "scheduled";
        return {
          ok: true,
          status: 200,
          json: async () => (matchesScheduled ? [{ ...logRow }] : []),
        };
      }
      if (method === "PATCH") {
        logRow = { ...logRow, ...body };
        return { ok: true, status: 204, json: async () => ({}) };
      }
    }

    if (urlStr.includes("/rest/v1/ecm_workspace_snapshots")) {
      if (method === "GET") {
        return {
          ok: true,
          status: 200,
          json: async () => [{ org_email: "admin@test.com", workspace_json: snapshotState }],
        };
      }
      if (method === "PATCH" || method === "POST") {
        if (body?.workspace_json) snapshotState = body.workspace_json;
        return { ok: true, status: 204, json: async () => ({}) };
      }
    }

    if (urlStr.includes("/rest/v1/ecm_organizations")) {
      if (method === "GET") {
        return {
          ok: true,
          status: 200,
          json: async () => [{ branding: snapshotState.branding }],
        };
      }
      if (method === "PATCH") {
        if (body?.branding) snapshotState.branding = body.branding;
        return {
          ok: true,
          status: 200,
          json: async () => [{ branding: snapshotState.branding }],
        };
      }
    }

    if (urlStr.includes("/rest/v1/ecm_audit_events")) {
      return { ok: true, status: 201, json: async () => ({}) };
    }

    throw new Error(`Unexpected fetch ${method} ${urlStr}`);
  };

  const cfg = {
    supabaseUrl: "https://supabase.test",
    headers: {
      apikey: "test",
      Authorization: "Bearer test",
      "Content-Type": "application/json",
    },
  };

  let invalidatedOrg = null;
  try {
    const reminders = loadTsModule("lib/ecm/ecmServerReminders.ts", {
      "@/lib/ecm/ecmRedisCache": {
        invalidateWorkspaceLoadCacheNow: async (orgId) => {
          invalidatedOrg = orgId;
        },
      },
      "@/lib/ecm/ecmAuditLog": {
        writeAuditEvent: async () => {},
      },
    });

    // 1. validateScheduledAtIso checks
    assert.equal(reminders.validateScheduledAtIso("not-a-date").ok, false);
    assert.equal(reminders.validateScheduledAtIso(new Date(Date.now() + 30 * 1000).toISOString()).ok, false);
    assert.equal(reminders.validateScheduledAtIso(new Date(Date.now() + 45 * 24 * 60 * 60 * 1000).toISOString()).ok, false);
    const validIso = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
    assert.equal(reminders.validateScheduledAtIso(validIso).ok, true);

    // 2. Reschedule email log
    const resched = await reminders.rescheduleScheduledEmailLog({
      cfg,
      orgId: "org_1",
      logId: "log_sched_1",
      scheduledAtIso: validIso,
      actor: "admin@test.com",
    });
    assert.equal(resched.ok, true);
    assert.equal(logRow.sent_at, validIso);
    assert.equal(snapshotState.campaigns[0].scheduledAt, validIso);
    assert.equal(resendCalls[0].method, "PATCH");
    assert.match(resendCalls[0].url, /\/emails\/resend_msg_1$/);
    assert.equal(invalidatedOrg, "org_1");

    // 3. Auto-cancel scheduled reminders for customer on certificate upload
    const autoCancel = await reminders.cancelScheduledRemindersForCustomer({
      cfg,
      orgId: "org_1",
      customerId: "cust_1",
      reason: "Certificate uploaded",
    });
    assert.equal(autoCancel.canceledEmailCount, 1);
    assert.equal(autoCancel.canceledRuleCount, 1);
    assert.equal(logRow.delivery_status, "canceled");
    assert.equal(snapshotState.campaigns[0].status, "canceled");
    assert.equal(snapshotState.campaigns[0].recipients[0].status, "canceled");
    assert.equal(snapshotState.branding.followUpRules.length, 1);
    assert.equal(snapshotState.branding.followUpRules[0].id, "rule_keep");
    assert.equal(resendCalls[1].method, "POST");
    assert.match(resendCalls[1].url, /\/emails\/resend_msg_1\/cancel$/);
  } finally {
    global.fetch = originalFetch;
    if (originalResendKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = originalResendKey;
  }
}

function testTask2GuardsAndUiContracts() {
  const webhookSrc = fs.readFileSync(
    path.join(process.cwd(), "app/api/ecm/resend-webhook/route.ts"),
    "utf8"
  );
  assert.match(webhookSrc, /currentStatus === "canceled"/);

  const portalSrc = fs.readFileSync(
    path.join(process.cwd(), "app/api/ecm/validate-certificate/route.ts"),
    "utf8"
  );
  assert.match(portalSrc, /cancelScheduledRemindersForCustomer/);

  const modalsSrc = fs.readFileSync(
    path.join(process.cwd(), "components/ecm/EcmModals.tsx"),
    "utf8"
  );
  assert.match(modalsSrc, /Cancel Scheduled Email/);
  assert.match(modalsSrc, /Cancel Batch/);
  assert.match(modalsSrc, /Reschedule Batch/);

  const viewSrc = fs.readFileSync(
    path.join(process.cwd(), "components/ecm/EcmAlertsRemindersView.tsx"),
    "utf8"
  );
  assert.match(viewSrc, /log\.deliveryStatus === "failed" \|\| log\.deliveryStatus === "canceled"/);
  assert.match(viewSrc, /camp\.status === "failed" \|\| camp\.status === "canceled"/);
}

async function testTask3CronRenewalsAndFollowUpRules() {
  const originalFetch = global.fetch;
  const originalCronSecret = process.env.CRON_SECRET;
  const originalSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const originalServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const originalResendKey = process.env.RESEND_API_KEY;

  process.env.CRON_SECRET = "cron_secret_test";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://supabase.test";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service_role_test";
  process.env.RESEND_API_KEY = "re_test_key";

  const nowMs = Date.now();
  const sixDays23hAgo = new Date(nowMs - (7 * 24 - 1) * 60 * 60 * 1000).toISOString();
  const fourDaysAgo = new Date(nowMs - 4 * 24 * 60 * 60 * 1000).toISOString();
  const oneDayAgo = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();

  const resendPayloads = [];
  const emailLogInserts = [];
  let savedFollowUpRules = null;

  const orgRow = {
    id: "org_cron_1",
    company_name: "Cron Test Co",
    reply_to_email: "tax@crontest.com",
    plan_tier: "growth",
    subscription_status: "active",
    reminder_days: [60, 30, 7],
    branding: {
      autoRemindersEnabled: true,
      autoReminderHour: "9",
      autoReminderMinute: "30",
      autoReminderMeridiem: "AM",
      autoReminderTimeZone: "Invalid/Zone_Fallback",
      _nexusStates: ["CA"],
      followUpRules: [
        {
          id: "fup_3d",
          campaignId: "camp_3d",
          customerIds: ["cust_3d"],
          mode: "follow_up",
          delayDays: 3,
          nextRunAt: new Date(nowMs - 60_000).toISOString(),
          remainingRuns: 1,
          autoStopOnUpload: true,
          skipRecentlyEmailed: true,
          timeZone: "America/Chicago",
          createdAt: fourDaysAgo,
        },
        {
          id: "fup_cooldown_hold",
          campaignId: "camp_hold",
          customerIds: ["cust_hold"],
          mode: "weekly",
          delayDays: 7,
          nextRunAt: new Date(nowMs - 60_000).toISOString(),
          remainingRuns: 2,
          autoStopOnUpload: true,
          skipRecentlyEmailed: true,
          createdAt: oneDayAgo,
        },
      ],
    },
  };

  const customerRows = [
    {
      id: "cust_jitter",
      org_id: "org_cron_1",
      company_name: "Jitter Corp",
      contact_name: "Jane",
      contact_email: "jane@jitter.com",
      state_code: "CA",
      exemption_type: "resale",
      expected_form: "CDTFA-230",
      upload_token: "tok_jitter",
      status: "missing",
      last_reminded_at: sixDays23hAgo,
      created_at: fourDaysAgo,
      updated_at: fourDaysAgo,
      ecm_certificates: [],
    },
    {
      id: "cust_3d",
      org_id: "org_cron_1",
      company_name: "ThreeDay Corp",
      contact_name: "Bob",
      contact_email: "bob@threeday.com",
      state_code: "CA",
      exemption_type: "resale",
      expected_form: "CDTFA-230",
      upload_token: "tok_3d",
      status: "missing",
      last_reminded_at: fourDaysAgo,
      created_at: fourDaysAgo,
      updated_at: fourDaysAgo,
      ecm_certificates: [],
    },
    {
      id: "cust_hold",
      org_id: "org_cron_1",
      company_name: "Cooldown Hold Corp",
      contact_name: "Sam",
      contact_email: "sam@hold.com",
      state_code: "CA",
      exemption_type: "resale",
      expected_form: "CDTFA-230",
      upload_token: "tok_hold",
      status: "missing",
      last_reminded_at: oneDayAgo,
      created_at: fourDaysAgo,
      updated_at: fourDaysAgo,
      ecm_certificates: [],
    },
  ];

  global.fetch = async (url, init) => {
    const urlStr = String(url);
    const method = (init?.method || "GET").toUpperCase();
    const body = init?.body ? JSON.parse(init.body) : null;

    if (urlStr.includes("api.resend.com/emails")) {
      resendPayloads.push(body);
      return {
        ok: true,
        status: 200,
        json: async () => ({ id: `re_msg_${resendPayloads.length}` }),
      };
    }
    if (urlStr.includes("/rest/v1/ecm_organizations")) {
      return { ok: true, status: 200, json: async () => [orgRow] };
    }
    if (urlStr.includes("/rest/v1/ecm_customers") && method === "GET") {
      return { ok: true, status: 200, json: async () => customerRows };
    }
    if (urlStr.includes("/rest/v1/ecm_customers") && method === "PATCH") {
      return { ok: true, status: 204, json: async () => ({}) };
    }
    if (urlStr.includes("/rest/v1/ecm_workspace_snapshots")) {
      return { ok: true, status: 200, json: async () => [] };
    }
    if (urlStr.includes("/rest/v1/ecm_email_logs") && method === "POST") {
      emailLogInserts.push(body);
      return { ok: true, status: 201, json: async () => ({}) };
    }
    throw new Error(`Unexpected fetch ${method} ${urlStr}`);
  };

  try {
    const cronRoute = loadTsModule("app/api/ecm/cron-renewals/route.ts", {
      "next/server": {
        NextResponse: {
          json: (payload, init) => ({ status: init?.status || 200, body: payload }),
        },
      },
      "@/lib/ecm/ecmBrandingPatch": {
        atomicPatchOrgBranding: async ({ mutate }) => {
          const next = mutate(orgRow.branding);
          savedFollowUpRules = next?.followUpRules || [];
          return { ok: true, branding: next };
        },
        cloneBrandingMap: (cur, key) => {
          const raw = cur && typeof cur[key] === "object" && cur[key] !== null ? cur[key] : {};
          return { ...raw };
        },
      },
      "@/lib/ecm/ecmAuditLog": { writeAuditEvent: async () => {} },
      "@/lib/ecm/ecmRedisCache": { invalidateWorkspaceLoadCacheNow: async () => {} },
      "@/lib/ecm/ecmServerAuth": {
        getSessionFromRequest: () => null,
        isValidCronRequest: () => true,
      },
      "@/lib/ecm/ecmServerOrg": {
        getOrgComplianceReplyTo: () => "tax@crontest.com",
        getOrgOwnerEmail: (org) => org?.reply_to_email || "tax@crontest.com",
        getServerOrgTrialSummary: () => ({ isLocked: false }),
        resolveMemberOrgContext: async () => null,
        resolveRequestedOrgContext: async () => null,
      },
    });

    const res = await cronRoute.GET(new Request("https://example.test/api/ecm/cron-renewals/"));
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    // Jitter Corp (auto-renewal) + ThreeDay Corp (3-day follow-up); Cooldown Hold Corp skipped
    assert.equal(res.body.sent, 2);
    assert.equal(res.body.skippedCooldown, 3);

    // Both Resend calls should have scheduled_at populated (preferred local send time!)
    assert.equal(resendPayloads.length, 2);
    assert.ok(resendPayloads[0].scheduled_at, "Auto-renewal must pass scheduled_at even with fallback timezone");
    assert.ok(resendPayloads[1].scheduled_at, "Follow-up rule must pass scheduled_at in rule/org timezone");

    // Both email logs should be persisted as delivery_status: "scheduled"
    assert.equal(emailLogInserts.length, 2);
    assert.equal(emailLogInserts[0].delivery_status, "scheduled");
    assert.equal(emailLogInserts[1].delivery_status, "scheduled");

    // Follow-up rule fup_3d completed (remainingRuns 1 -> 0); fup_cooldown_hold preserved remainingRuns = 2!
    assert.ok(Array.isArray(savedFollowUpRules));
    assert.equal(savedFollowUpRules.length, 1);
    assert.equal(savedFollowUpRules[0].id, "fup_cooldown_hold");
    assert.equal(savedFollowUpRules[0].remainingRuns, 2);
  } finally {
    global.fetch = originalFetch;
    if (originalCronSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalCronSecret;
    if (originalSupabaseUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = originalSupabaseUrl;
    if (originalServiceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = originalServiceKey;
    if (originalResendKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = originalResendKey;
  }
}

function testTask4ModalFallbackAndUserSyncRace() {
  const scheduleModalSrc = fs.readFileSync(
    path.join(process.cwd(), "components/ecm/EcmRemindersScheduleModal.tsx"),
    "utf8"
  );
  assert.match(scheduleModalSrc, /All customers are up to date/);
  assert.match(scheduleModalSrc, /Configure Auto-Reminders/);
  assert.match(scheduleModalSrc, /isAutoRulesOnly/);
  assert.match(scheduleModalSrc, /Save Auto-Reminder Rules/);

  const dashboardSrc = fs.readFileSync(
    path.join(process.cwd(), "app/exemptions/dashboard/page.tsx"),
    "utf8"
  );
  assert.match(dashboardSrc, /pendingAssociatedUserSyncRef/);
  assert.match(dashboardSrc, /handleUpdateAssociatedUsers/);

  const viewSrc = fs.readFileSync(
    path.join(process.cwd(), "components/ecm/EcmAlertsRemindersView.tsx"),
    "utf8"
  );
  assert.match(viewSrc, /syncingUserCustomerId/);
}

function testTask5PaginationAndUsersSorting() {
  const viewSrc = fs.readFileSync(
    path.join(process.cwd(), "components/ecm/EcmAlertsRemindersView.tsx"),
    "utf8"
  );
  assert.match(viewSrc, /showAllCampaigns/);
  assert.match(viewSrc, /showAllEmailLogs/);
  assert.match(viewSrc, /Show recent 12/);
  assert.match(viewSrc, /Show recent 15/);
  assert.match(viewSrc, /toggleUserSort/);
  assert.match(viewSrc, /userSortKey/);

  const routeSrc = fs.readFileSync(
    path.join(process.cwd(), "app/api/ecm/validate-certificate/route.ts"),
    "utf8"
  );
  assert.match(routeSrc, /fetchAllRestRows/);
  assert.match(routeSrc, /ecm_email_logs\?org_id=eq\.\$\{encodeURIComponent\(orgId\)\}&select=\*&order=sent_at\.desc,id\.desc/);

  const dashboardSrc = fs.readFileSync(
    path.join(process.cwd(), "app/exemptions/dashboard/page.tsx"),
    "utf8"
  );
  assert.doesNotMatch(dashboardSrc, /fetch\("\/api\/ecm\/reminders"/);
  assert.match(dashboardSrc, /fetch\("\/api\/ecm\/reminders\/"/);
}

async function runTests() {
  testSendEmailRoutePersistsLogsAndUpdatesLastReminded();
  testWorkflowLogIdPropagationAndApplyResult();
  testDashboardHasNoFakeScheduledFlipAndDedupesByProviderId();
  await testServerRemindersCancelAndReschedule();
  testTask2GuardsAndUiContracts();
  await testTask3CronRenewalsAndFollowUpRules();
  testTask4ModalFallbackAndUserSyncRace();
  testTask5PaginationAndUsersSorting();
  console.log("alerts-reminders.test.cjs: all Task 1, Task 2, Task 3, Task 4 & Task 5 checks passed.");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
