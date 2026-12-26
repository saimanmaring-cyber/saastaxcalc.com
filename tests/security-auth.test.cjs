/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadTsModule(relPath, mocks = {}) {
  const absPath = path.resolve(process.cwd(), relPath);
  const source = fs.readFileSync(absPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;

  const mod = new Module(absPath, module);
  mod.filename = absPath;
  mod.paths = Module._nodeModulePaths(path.dirname(absPath));
  const origRequire = mod.require.bind(mod);
  mod.require = (id) => {
    if (Object.prototype.hasOwnProperty.call(mocks, id)) {
      return mocks[id];
    }
    if (id.startsWith('@/')) {
      const targetRel = id.slice(2) + (id.endsWith('.ts') ? '' : '.ts');
      const targetAbs = path.resolve(process.cwd(), targetRel);
      if (fs.existsSync(targetAbs)) {
        return loadTsModule(targetRel, mocks);
      }
    }
    if (id.startsWith('./') || id.startsWith('../')) {
      const targetAbs = path.resolve(path.dirname(absPath), id + (id.endsWith('.ts') ? '' : '.ts'));
      if (fs.existsSync(targetAbs)) {
        return loadTsModule(path.relative(process.cwd(), targetAbs), mocks);
      }
    }
    return origRequire(id);
  };
  mod._compile(compiled, absPath);
  return mod.exports;
}

const nextServerMock = {
  NextResponse: {
    json(body, init = {}) {
      return {
        status: init.status ?? 200,
        headers: init.headers ?? {},
        async json() {
          return body;
        },
      };
    },
  },
};

test('isPortalTokenExpired enforces 90-day expiry on open requests only', () => {
  const { isPortalTokenExpired, PORTAL_TOKEN_MAX_AGE_MS } = loadTsModule('lib/ecm/ecmUploadLimits.ts');
  const now = Date.now();
  const freshIso = new Date(now - 5 * 24 * 60 * 60 * 1000).toISOString();
  const staleIso = new Date(now - PORTAL_TOKEN_MAX_AGE_MS - 60_000).toISOString();

  assert.equal(isPortalTokenExpired({ status: 'missing', updated_at: freshIso }), false);
  assert.equal(isPortalTokenExpired({ status: 'missing', updated_at: staleIso }), true);
  assert.equal(isPortalTokenExpired({ status: 'needs_fix', created_at: staleIso }), true);
  assert.equal(isPortalTokenExpired({ status: 'pending_review', updated_at: staleIso }), false);
  assert.equal(isPortalTokenExpired({ status: 'valid', updated_at: staleIso }), false);
});

test('session tokens verify, reject tampering, honor password revocation, and enforce same-origin', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevSecret = process.env.ECM_SESSION_SECRET;
  process.env.NODE_ENV = 'production';
  process.env.ECM_SESSION_SECRET = 'test-signing-secret';
  try {
    const auth = loadTsModule('lib/ecm/ecmServerAuth.ts');
    const token = auth.createSessionToken('Alice@Example.com', false);
    const verified = auth.verifySessionToken(token);
    assert.equal(verified?.email, 'alice@example.com');
    assert.equal(verified?.rememberMe, false);

    const tampered = token.slice(0, -2) + (token.endsWith('aa') ? 'bb' : 'aa');
    assert.equal(auth.verifySessionToken(tampered), null);

    assert.equal(auth.isSessionRevokedByPasswordChange(verified.iat, verified.iat + 10), true);
    assert.equal(auth.isSessionRevokedByPasswordChange(verified.iat, verified.iat), false);

    const crossOriginReq = new Request('https://saastaxcalc.com/api/ecm/support/messages', {
      method: 'POST',
      headers: {
        host: 'saastaxcalc.com',
        origin: 'https://evil.example',
        cookie: `${auth.ECM_SESSION_COOKIE}=${encodeURIComponent(token)}`,
      },
    });
    assert.equal(auth.getSessionFromRequest(crossOriginReq), null);

    const sameOriginReq = new Request('https://saastaxcalc.com/api/ecm/support/messages', {
      method: 'POST',
      headers: {
        host: 'saastaxcalc.com',
        origin: 'https://saastaxcalc.com',
        cookie: `${auth.ECM_SESSION_COOKIE}=${encodeURIComponent(token)}`,
      },
    });
    assert.equal(auth.getSessionFromRequest(sameOriginReq)?.email, 'alice@example.com');
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevSecret === undefined) delete process.env.ECM_SESSION_SECRET;
    else process.env.ECM_SESSION_SECRET = prevSecret;
  }
});

test('validate-certificate blocks unauthenticated workspace access, rejects expired portal tokens, and fails closed on write errors', async () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';

  const auth = loadTsModule('lib/ecm/ecmServerAuth.ts');
  const uploadLimits = loadTsModule('lib/ecm/ecmUploadLimits.ts');
  const route = loadTsModule('app/api/ecm/validate-certificate/route.ts', {
    'next/server': nextServerMock,
    '@/lib/ecm/ecmServerAuth': auth,
    '@/lib/ecm/ecmUploadLimits': uploadLimits,
    '@/lib/ecm/ecmRedisCache': {
      invalidateWorkspaceLoadCacheNow: async () => {},
      redisGetJson: async () => null,
      scheduleRedisSetJson: () => {},
    },
    '@/lib/ecm/ecmServerOrg': {
      fetchOrgTeamMembers: async () => [],
      invalidateOrgContextCache: async () => {},
      invalidateOrgContextByOrgId: async () => {},
      listChildEntitiesForOwner: async () => [],
      requireUnlockedOrg: () => null,
      resolveRequestedOrgContext: async () => null,
    },
    '@/lib/ecm/ecmAiScanner': {
      checkAndConsumeMonthlyAiScan: async () => ({ allowed: true, used: 0, limit: 100 }),
      extractTextWithAzureDocumentIntelligence: async () => null,
      resolveAiVisionKeys: () => ({}),
      scanCertificateWithAi: async () => ({ ok: false, status: 500, error: 'unused' }),
    },
  });

  const origFetch = global.fetch;
  try {
    // 1. Unauthenticated sync_workspace_load / list_user_workspaces / sync_workspace_save -> 401
    for (const action of ['sync_workspace_load', 'list_user_workspaces', 'sync_workspace_save']) {
      const res = await route.POST(
        new Request('https://saastaxcalc.com/api/ecm/validate-certificate', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action, org_email: 'victim@example.com' }),
        })
      );
      assert.equal(res.status, 401, `${action} must reject unauthenticated callers`);
    }

    // 2. Expired portal token in submit_portal_certificate -> 410
    const expiredIso = new Date(Date.now() - uploadLimits.PORTAL_TOKEN_MAX_AGE_MS - 60_000).toISOString();
    global.fetch = async (url) => {
      if (String(url).includes('/ecm_customers?upload_token=')) {
        return new Response(
          JSON.stringify([{ id: 'cust-1', org_id: 'org-1', company_name: 'Acme', state_code: 'CA', status: 'missing', updated_at: expiredIso }]),
          { status: 200 }
        );
      }
      if (String(url).includes('/ecm_portal_submissions?upload_token=')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      throw new Error(`Unexpected fetch: ${url}`);
    };

    const expiredRes = await route.POST(
      new Request('https://saastaxcalc.com/api/ecm/validate-certificate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'submit_portal_certificate', upload_token: 'tok-expired' }),
      })
    );
    assert.equal(expiredRes.status, 410);

    // 3. Valid token: missing hasSignature defaults to false, and failed sub-write returns 500
    let insertedCertBody = null;
    global.fetch = async (url, init = {}) => {
      const u = String(url);
      if (u.includes('/ecm_customers?upload_token=')) {
        return new Response(
          JSON.stringify([{ id: 'cust-1', org_id: 'org-1', company_name: 'Acme', state_code: 'CA', status: 'missing', updated_at: new Date().toISOString() }]),
          { status: 200 }
        );
      }
      if (u.includes('/ecm_portal_submissions?upload_token=')) {
        return new Response(JSON.stringify([]), { status: 200 });
      }
      if (u.endsWith('/ecm_certificates') && init.method === 'POST') {
        insertedCertBody = JSON.parse(init.body);
        return new Response(JSON.stringify([{ id: 'cert-1' }]), { status: 201 });
      }
      if (u.endsWith('/ecm_portal_submissions') && init.method === 'POST') {
        return new Response(JSON.stringify({ message: 'db error' }), { status: 500 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    };

    const failWriteRes = await route.POST(
      new Request('https://saastaxcalc.com/api/ecm/validate-certificate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'submit_portal_certificate',
          upload_token: 'tok-valid',
          certificate_json: { formNumber: 'CDTFA-230' },
        }),
      })
    );
    assert.equal(failWriteRes.status, 500);
    assert.equal(insertedCertBody.has_signature, false);
  } finally {
    global.fetch = origFetch;
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test('sync_workspace_save prevents operators/reviewers from mutating org, branding, nexus, or reminder settings', async () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';

  const auth = loadTsModule('lib/ecm/ecmServerAuth.ts');
  const uploadLimits = loadTsModule('lib/ecm/ecmUploadLimits.ts');
  const token = auth.createSessionToken('operator@example.com', false);

  const route = loadTsModule('app/api/ecm/validate-certificate/route.ts', {
    'next/server': nextServerMock,
    '@/lib/ecm/ecmServerAuth': auth,
    '@/lib/ecm/ecmUploadLimits': uploadLimits,
    '@/lib/ecm/ecmRedisCache': {
      invalidateWorkspaceLoadCacheNow: async () => {},
      redisGetJson: async () => null,
      scheduleRedisSetJson: () => {},
    },
    '@/lib/ecm/ecmServerOrg': {
      fetchOrgTeamMembers: async () => [],
      getOrgComplianceReplyTo: (org) => org.reply_to_email,
      invalidateOrgContextCache: async () => {},
      invalidateOrgContextByOrgId: async () => {},
      listChildEntitiesForOwner: async () => [],
      requireUnlockedOrg: () => null,
      resolveRequestedOrgContext: async () => ({
        org: {
          id: '11111111-1111-1111-1111-111111111111',
          reply_to_email: 'owner@example.com',
          company_name: 'Real Co',
          plan_tier: 'firm',
          branding: { _nexusStates: ['CA'], portalHeadline: 'Original' },
          reminder_days: [60, 30, 7],
        },
        role: 'operator',
        isOrgOwner: false,
        perms: {
          canManageCustomers: true,
          canDeleteCustomers: false,
          canSendEmails: true,
          canReviewCerts: false,
          canExportAudit: true,
          canManageTeam: false,
        },
      }),
    },
    '@/lib/ecm/ecmAiScanner': {
      checkAndConsumeMonthlyAiScan: async () => ({ allowed: true, used: 0, limit: 100 }),
      extractTextWithAzureDocumentIntelligence: async () => null,
      resolveAiVisionKeys: () => ({}),
      scanCertificateWithAi: async () => ({ ok: false, status: 500, error: 'unused' }),
    },
  });

  const origFetch = global.fetch;
  let patchedOrg = false;
  let snapshotBody = null;
  try {
    global.fetch = async (url, init = {}) => {
      const u = String(url);
      if (u.includes('/ecm_organizations') && init.method === 'PATCH') {
        patchedOrg = true;
      }
      if (u.includes('/ecm_workspace_snapshots') && init.method === 'POST') {
        snapshotBody = JSON.parse(init.body);
      }
      return new Response(JSON.stringify([]), { status: 200 });
    };

    const res = await route.POST(
      new Request('https://saastaxcalc.com/api/ecm/validate-certificate', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          host: 'saastaxcalc.com',
          origin: 'https://saastaxcalc.com',
          cookie: `${auth.ECM_SESSION_COOKIE}=${encodeURIComponent(token)}`,
        },
        body: JSON.stringify({
          action: 'sync_workspace_save',
          org_email: 'victim@example.com',
          workspace_json: {
            org: { companyName: 'Hijacked Co', replyToEmail: 'evil@example.com' },
            branding: { portalHeadline: 'Hijacked Portal' },
            nexusStates: ['TX', 'FL'],
            reminderDays: [1],
            customers: [],
          },
        }),
      })
    );
    assert.equal(res.status, 200);
    assert.equal(patchedOrg, false);
    assert.equal(snapshotBody.org_email, 'workspace:11111111-1111-1111-1111-111111111111');
    assert.deepEqual(snapshotBody.workspace_json.nexusStates, ['CA']);
    assert.deepEqual(snapshotBody.workspace_json.reminderDays, [60, 30, 7]);

    const settingsAttempt = await route.POST(new Request('https://saastaxcalc.com/api/ecm/validate-certificate', {
      method: 'POST', headers: { 'content-type': 'application/json', host: 'saastaxcalc.com', origin: 'https://saastaxcalc.com', cookie: `${auth.ECM_SESSION_COOKIE}=${encodeURIComponent(token)}` },
      body: JSON.stringify({ action: 'save_settings', settings_section: 'profile', workspace_json: { org: { companyName: 'Bad', replyToEmail: 'x@example.com' } } }),
    }));
    assert.equal(settingsAttempt.status, 403);

    let submissionQuery = '';
    global.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/ecm_customers?')) return new Response(JSON.stringify([{ id: 'c1', org_id: '11111111-1111-1111-1111-111111111111', company_name: 'Own', contact_email: 'own@example.com', state_code: 'CA', upload_token: 'own-token', ecm_certificates: [] }]), { status: 200 });
      if (u.includes('/ecm_portal_submissions?')) submissionQuery = decodeURIComponent(u);
      return new Response('[]', { status: 200 });
    };
    const loaded = await route.POST(new Request('https://saastaxcalc.com/api/ecm/validate-certificate', {
      method: 'POST', headers: { 'content-type': 'application/json', host: 'saastaxcalc.com', origin: 'https://saastaxcalc.com', cookie: `${auth.ECM_SESSION_COOKIE}=${encodeURIComponent(token)}` },
      body: JSON.stringify({ action: 'sync_workspace_load', upload_tokens: ['other-workspace-token'] }),
    }));
    assert.equal(loaded.status, 200);
    assert.match(submissionQuery, /own-token/);
    assert.doesNotMatch(submissionQuery, /other-workspace-token/);

    global.fetch = async (url, init = {}) => {
      if (String(url).includes('/ecm_workspace_snapshots') && init.method === 'POST') {
        return new Response('', { status: 503 });
      }
      return new Response('[]', { status: 200 });
    };
    const failedSnapshot = await route.POST(new Request('https://saastaxcalc.com/api/ecm/validate-certificate', {
      method: 'POST', headers: { 'content-type': 'application/json', host: 'saastaxcalc.com', origin: 'https://saastaxcalc.com', cookie: `${auth.ECM_SESSION_COOKIE}=${encodeURIComponent(token)}` },
      body: JSON.stringify({ action: 'sync_workspace_save', workspace_json: { customers: [] } }),
    }));
    assert.equal(failedSnapshot.status, 500);
  } finally {
    global.fetch = origFetch;
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test('getOrgComplianceReplyTo uses branding._replyToEmail without mutating owner login email', () => {
  const { getOrgComplianceReplyTo } = loadTsModule('lib/ecm/ecmServerOrg.ts', {
    'next/server': nextServerMock,
    './ecmRedisCache': { redisDel: async () => {}, redisGetJson: async () => null, scheduleRedisSetJson: () => {} },
  });

  assert.equal(
    getOrgComplianceReplyTo({
      reply_to_email: 'owner@company.com',
      branding: { _replyToEmail: 'TaxTeam@Company.com' },
    }),
    'taxteam@company.com'
  );
  assert.equal(
    getOrgComplianceReplyTo({
      reply_to_email: 'Owner@Company.com',
      branding: { _replyToEmail: 'not-an-email' },
    }),
    'owner@company.com'
  );
  assert.equal(
    getOrgComplianceReplyTo({ reply_to_email: '', branding: null }, 'fallback@example.com'),
    'fallback@example.com'
  );
});

test('sync_workspace_save stores custom reply-to in branding._replyToEmail and preserves server metadata', async () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';

  const auth = loadTsModule('lib/ecm/ecmServerAuth.ts');
  const uploadLimits = loadTsModule('lib/ecm/ecmUploadLimits.ts');
  const token = auth.createSessionToken('owner@example.com', false);

  let patchBody = null;
  const route = loadTsModule('app/api/ecm/validate-certificate/route.ts', {
    'next/server': nextServerMock,
    '@/lib/ecm/ecmServerAuth': auth,
    '@/lib/ecm/ecmUploadLimits': uploadLimits,
    '@/lib/ecm/ecmBrandingPatch': {
      atomicPatchOrgBranding: async ({ mutate, extraColumns }) => {
        const currentBranding = {
          _authHash: 'secret-hash',
          _supportTickets: [{ id: 't1' }],
          _cancelAtPeriodEnd: true,
        };
        patchBody = {
          branding: mutate(currentBranding),
          extraColumns,
        };
        return { ok: true };
      },
    },
    '@/lib/ecm/ecmRedisCache': {
      invalidateWorkspaceLoadCacheNow: async () => {},
      redisGetJson: async () => null,
      scheduleRedisSetJson: () => {},
    },
    '@/lib/ecm/ecmServerOrg': {
      fetchOrgTeamMembers: async () => [],
      getOrgComplianceReplyTo: (o, fb = '') => o?.branding?._replyToEmail || o?.reply_to_email || fb,
      invalidateOrgContextCache: async () => {},
      invalidateOrgContextByOrgId: async () => {},
      listChildEntitiesForOwner: async () => [],
      requireUnlockedOrg: () => null,
      resolveRequestedOrgContext: async () => ({
        org: {
          id: '11111111-1111-1111-1111-111111111111',
          reply_to_email: 'owner@example.com',
          company_name: 'Real Co',
          plan_tier: 'growth',
          branding: { _supportTickets: [{ id: 't1' }] },
        },
        role: 'owner',
        isOrgOwner: true,
        perms: {
          canManageCustomers: true,
          canDeleteCustomers: true,
          canSendEmails: true,
          canReviewCerts: true,
          canExportAudit: true,
          canManageTeam: true,
        },
      }),
    },
    '@/lib/ecm/ecmAiScanner': {
      checkAndConsumeMonthlyAiScan: async () => ({ allowed: true, used: 0, limit: 100 }),
      extractTextWithAzureDocumentIntelligence: async () => null,
      resolveAiVisionKeys: () => ({}),
      scanCertificateWithAi: async () => ({ ok: false, status: 500, error: 'unused' }),
    },
  });

  const origFetch = global.fetch;
  try {
    global.fetch = async () => new Response(JSON.stringify([]), { status: 200 });

    const res = await route.POST(
      new Request('https://saastaxcalc.com/api/ecm/validate-certificate', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          host: 'saastaxcalc.com',
          origin: 'https://saastaxcalc.com',
          cookie: `${auth.ECM_SESSION_COOKIE}=${encodeURIComponent(token)}`,
        },
        body: JSON.stringify({
          action: 'sync_workspace_save',
          workspace_json: {
            org: { companyName: 'Real Co Updated', replyToEmail: 'compliance@example.com' },
            customers: [],
          },
        }),
      })
    );
    assert.equal(res.status, 200);
    assert.equal(Object.prototype.hasOwnProperty.call(patchBody.extraColumns, 'reply_to_email'), false);
    assert.equal(patchBody.branding._replyToEmail, 'compliance@example.com');
    assert.deepEqual(patchBody.branding._supportTickets, [{ id: 't1' }]);
    assert.equal(patchBody.branding._cancelAtPeriodEnd, true);
    assert.equal(patchBody.branding._authHash, 'secret-hash');

    let unexpectedWrite = false;
    global.fetch = async (_url, init = {}) => {
      const u = String(_url);
      if (!u.includes('/ecm_audit_events') && (init.method === 'POST' || init.method === 'PATCH' || init.method === 'DELETE')) unexpectedWrite = true;
      return new Response('[]', { status: 200 });
    };
    const saveProfile = await route.POST(new Request('https://saastaxcalc.com/api/ecm/validate-certificate', {
      method: 'POST', headers: { 'content-type': 'application/json', host: 'saastaxcalc.com', origin: 'https://saastaxcalc.com', cookie: `${auth.ECM_SESSION_COOKIE}=${encodeURIComponent(token)}` },
      body: JSON.stringify({ action: 'save_settings', settings_section: 'profile', workspace_json: { org: { companyName: 'New Name', replyToEmail: 'tax@example.com' }, customers: [{ uploadToken: 'must-not-be-written' }] } }),
    }));
    assert.equal(saveProfile.status, 200);
    assert.equal(patchBody.extraColumns.company_name, 'New Name');
    assert.equal(patchBody.branding._replyToEmail, 'tax@example.com');
    assert.equal(unexpectedWrite, false);

    const saveBranding = await route.POST(new Request('https://saastaxcalc.com/api/ecm/validate-certificate', {
      method: 'POST', headers: { 'content-type': 'application/json', host: 'saastaxcalc.com', origin: 'https://saastaxcalc.com', cookie: `${auth.ECM_SESSION_COOKIE}=${encodeURIComponent(token)}` },
      body: JSON.stringify({ action: 'save_settings', settings_section: 'branding', workspace_json: { branding: { portalHeadline: 'A new headline', _authHash: 'malicious' } } }),
    }));
    assert.equal(saveBranding.status, 200);
    assert.equal(patchBody.branding.portalHeadline, 'A new headline');
    assert.equal(patchBody.branding._authHash, 'secret-hash');
    assert.equal(unexpectedWrite, false);
  } finally {
    global.fetch = origFetch;
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test('sync_workspace_save blocks non-reviewers from forging customer valid status or certificate approval', async () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';

  const auth = loadTsModule('lib/ecm/ecmServerAuth.ts');
  const uploadLimits = loadTsModule('lib/ecm/ecmUploadLimits.ts');
  const token = auth.createSessionToken('operator@example.com', false);

  const route = loadTsModule('app/api/ecm/validate-certificate/route.ts', {
    'next/server': nextServerMock,
    '@/lib/ecm/ecmServerAuth': auth,
    '@/lib/ecm/ecmUploadLimits': uploadLimits,
    '@/lib/ecm/ecmRedisCache': {
      invalidateWorkspaceLoadCacheNow: async () => {},
      redisGetJson: async () => null,
      scheduleRedisSetJson: () => {},
    },
    '@/lib/ecm/ecmServerOrg': {
      fetchOrgTeamMembers: async () => [],
      getOrgComplianceReplyTo: (o, fb = '') => o?.branding?._replyToEmail || o?.reply_to_email || fb,
      invalidateOrgContextCache: async () => {},
      invalidateOrgContextByOrgId: async () => {},
      listChildEntitiesForOwner: async () => [],
      requireUnlockedOrg: () => null,
      resolveRequestedOrgContext: async () => ({
        org: {
          id: '11111111-1111-1111-1111-111111111111',
          reply_to_email: 'owner@example.com',
          company_name: 'Real Co',
          plan_tier: 'growth',
          branding: {},
        },
        role: 'operator',
        isOrgOwner: false,
        perms: {
          canManageCustomers: true,
          canDeleteCustomers: false,
          canSendEmails: true,
          canReviewCerts: false,
          canExportAudit: false,
          canManageTeam: false,
        },
      }),
    },
    '@/lib/ecm/ecmAiScanner': {
      checkAndConsumeMonthlyAiScan: async () => ({ allowed: true, used: 0, limit: 100 }),
      extractTextWithAzureDocumentIntelligence: async () => null,
      resolveAiVisionKeys: () => ({}),
      scanCertificateWithAi: async () => ({ ok: false, status: 500, error: 'unused' }),
    },
  });

  const origFetch = global.fetch;
  const savedCustomers = [];
  const savedCerts = [];
  try {
    global.fetch = async (url, init = {}) => {
      const u = String(url);
      if (u.includes('/ecm_customers?') && u.includes('select=upload_token,status')) {
        return new Response(
          JSON.stringify([
            { upload_token: 'tok-existing-pending', status: 'pending_review' },
            { upload_token: 'tok-existing-missing', status: 'missing' },
          ]),
          { status: 200 }
        );
      }
      if (u.includes('/ecm_customers?') && u.includes('status=in.(missing,needs_fix)') && init.method === 'PATCH') {
        assert.equal(JSON.parse(init.body).status, 'pending_review');
        return new Response('[]', { status: 200 });
      }
      if (u.includes('/ecm_customers?') && init.method === 'PATCH') {
        assert.match(u, /org_id=eq\.11111111-1111-1111-1111-111111111111/);
        const row = JSON.parse(init.body);
        savedCustomers.push(row);
        return new Response(JSON.stringify([{ id: `22222222-2222-2222-2222-22222222222${savedCustomers.length + 1}`, upload_token: row.upload_token }]), { status: 200 });
      }
      if (u.includes('/ecm_certificates') && (init.method === 'POST' || init.method === 'PATCH')) {
        const parsed = JSON.parse(init.body);
        const rows = Array.isArray(parsed) ? parsed : [parsed];
        savedCerts.push(...rows);
        return new Response(
          JSON.stringify(rows.map((_, idx) => ({ id: `33333333-3333-3333-3333-33333333333${idx + 3}` }))),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify([]), { status: 200 });
    };

    const res = await route.POST(
      new Request('https://saastaxcalc.com/api/ecm/validate-certificate', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          host: 'saastaxcalc.com',
          origin: 'https://saastaxcalc.com',
          cookie: `${auth.ECM_SESSION_COOKIE}=${encodeURIComponent(token)}`,
        },
        body: JSON.stringify({
          action: 'sync_workspace_save',
          workspace_json: {
            customers: [
              {
                companyName: 'Crafted Corp',
                contactEmail: 'ap@crafted.com',
                stateCode: 'CA',
                exemptionType: 'resale',
                expectedForm: 'CDTFA-230',
                uploadToken: 'tok-existing-pending',
                status: 'valid',
                certificate: {
                  fileName: 'cert.pdf',
                  reviewStatus: 'approved',
                  reviewerNotes: 'forged approval',
                },
              },
              {
                companyName: 'Upload Corp',
                contactEmail: 'ap@upload.com',
                stateCode: 'TX',
                exemptionType: 'resale',
                expectedForm: '01-339',
                uploadToken: 'tok-existing-missing',
                status: 'pending_review',
                certificate: {
                  fileName: 'tx.pdf',
                  reviewStatus: 'approved',
                },
              },
            ],
          },
        }),
      })
    );

    assert.equal(res.status, 200);
    assert.equal(savedCustomers[0].status, undefined);
    assert.equal(savedCustomers[1].status, undefined);
    assert.equal(savedCerts[0].review_status, 'pending_review');
    assert.equal(savedCerts[0].reviewer_notes, null);
    assert.equal(savedCerts[1].review_status, 'pending_review');

    let certificatePatched = false;
    global.fetch = async (url, init = {}) => {
      const u = String(url);
      if (u.includes('/ecm_customers?') && u.includes('select=upload_token,status')) {
        return new Response(JSON.stringify([{ upload_token: 'approved-token', status: 'valid' }]), { status: 200 });
      }
      if (u.includes('/ecm_customers?') && init.method === 'PATCH') {
        return new Response(JSON.stringify([{ id: '22222222-2222-2222-2222-222222222222', upload_token: 'approved-token' }]), { status: 200 });
      }
      if (u.includes('/ecm_certificates') && init.method === 'PATCH') certificatePatched = true;
      return new Response('[]', { status: 200 });
    };
    const existingCertificate = await route.POST(new Request('https://saastaxcalc.com/api/ecm/validate-certificate', {
      method: 'POST', headers: { 'content-type': 'application/json', host: 'saastaxcalc.com', origin: 'https://saastaxcalc.com', cookie: `${auth.ECM_SESSION_COOKIE}=${encodeURIComponent(token)}` },
      body: JSON.stringify({ action: 'sync_workspace_save', workspace_json: { customers: [{ companyName: 'Existing', contactEmail: 'a@example.com', uploadToken: 'approved-token', status: 'valid', certificate: { id: '33333333-3333-3333-3333-333333333333', fileName: 'changed.pdf', reviewStatus: 'approved' } }] } }),
    }));
    assert.equal(existingCertificate.status, 200);
    assert.equal(certificatePatched, false);

    let insertAttempted = false;
    global.fetch = async (url, init = {}) => {
      const u = String(url);
      if (u.includes('/ecm_customers?') && init.method === 'PATCH') {
        assert.match(u, /org_id=eq\.11111111-1111-1111-1111-111111111111/);
        return new Response('[]', { status: 200 });
      }
      if (u.includes('/ecm_customers?') && init.method === 'POST') {
        assert.doesNotMatch(u, /on_conflict/);
        insertAttempted = true;
        return new Response('{}', { status: 409 });
      }
      return new Response('[]', { status: 200 });
    };
    const collision = await route.POST(new Request('https://saastaxcalc.com/api/ecm/validate-certificate', {
      method: 'POST', headers: { 'content-type': 'application/json', host: 'saastaxcalc.com', origin: 'https://saastaxcalc.com', cookie: `${auth.ECM_SESSION_COOKIE}=${encodeURIComponent(token)}` },
      body: JSON.stringify({ action: 'sync_workspace_save', workspace_json: { customers: [{ companyName: 'Other', contactEmail: 'a@example.com', uploadToken: 'other-workspace-token' }] } }),
    }));
    assert.equal(insertAttempted, true);
    assert.equal(collision.status, 409);
  } finally {
    global.fetch = origFetch;
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});


test('branding compare-and-swap fails closed when the database rejects its guard', async () => {
  const { atomicPatchOrgBranding } = loadTsModule('lib/ecm/ecmBrandingPatch.ts');
  const origFetch = global.fetch;
  let patches = 0;
  try {
    global.fetch = async (url, init = {}) => {
      if (init.method === 'PATCH') {
        patches++;
        assert.match(String(url), /branding->>_rev=/);
        return new Response('{}', { status: 400 });
      }
      return new Response(JSON.stringify([{ branding: { _rev: 1 } }]), { status: 200 });
    };
    const result = await atomicPatchOrgBranding({ supabaseUrl: 'https://example.test', serviceKey: 'key', orgId: 'org', maxRetries: 1, mutate: (cur) => ({ ...cur, color: 'blue' }) });
    assert.equal(result.ok, false);
    assert.equal(patches, 1);
  } finally { global.fetch = origFetch; }
});

test('billing webhooks retry when their workspace cannot be looked up or matched', async () => {
  const crypto = require('node:crypto');
  const previousSecret = process.env.DODO_WEBHOOK_SECRET;
  const previousKey = process.env.DODO_PAYMENTS_WEBHOOK_KEY;
  const secret = Buffer.from('test webhook key');
  process.env.DODO_WEBHOOK_SECRET = `whsec_${secret.toString('base64')}`;
  delete process.env.DODO_PAYMENTS_WEBHOOK_KEY;
  const originalFetch = global.fetch;
  const route = loadTsModule('app/api/ecm/dodo-webhook/route.ts', {
    'next/server': nextServerMock,
    '@/lib/ecm/ecmServerOrg': { getSupabaseServiceConfig: () => ({ supabaseUrl: 'https://example.supabase.co', headers: {}, serviceKey: 'test' }) },
    '@/lib/ecm/ecmRedisCache': { invalidateWorkspaceLoadCacheNow: async () => {} },
  });
  const makeRequest = () => {
    const body = JSON.stringify({ type: 'subscription.active', data: { subscription_id: 'sub_test' } });
    const id = 'event_test';
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = crypto.createHmac('sha256', secret).update(`${id}.${timestamp}.${body}`).digest('base64');
    return new Request('https://saastaxcalc.com/api/ecm/dodo-webhook', { method: 'POST', headers: { 'webhook-id': id, 'webhook-timestamp': timestamp, 'webhook-signature': `v1,${signature}` }, body });
  };
  try {
    global.fetch = async (url) => String(url).includes('ecm_webhook_events')
      ? new Response('[]', { status: 200 })
      : new Response('{}', { status: 503 });
    const unavailable = await route.POST(makeRequest());
    assert.equal(unavailable.status, 500);

    global.fetch = async () => new Response('[]', { status: 200 });
    const unmatched = await route.POST(makeRequest());
    assert.equal(unmatched.status, 503);
  } finally {
    global.fetch = originalFetch;
    if (previousSecret === undefined) delete process.env.DODO_WEBHOOK_SECRET; else process.env.DODO_WEBHOOK_SECRET = previousSecret;
    if (previousKey === undefined) delete process.env.DODO_PAYMENTS_WEBHOOK_KEY; else process.env.DODO_PAYMENTS_WEBHOOK_KEY = previousKey;
  }
});

test('billing force sync verifies the linked subscription before reconciling a plan', async () => {
  const previousKey = process.env.DODO_PAYMENTS_API_KEY;
  const previousMode = process.env.DODO_PAYMENTS_ENVIRONMENT;
  const previousProduct = process.env.DODO_PRODUCT_GROWTH_MONTHLY;
  process.env.DODO_PAYMENTS_API_KEY = 'dodo_test_example';
  process.env.DODO_PAYMENTS_ENVIRONMENT = 'test_mode';
  process.env.DODO_PRODUCT_GROWTH_MONTHLY = 'pdt_test_growth';
  const originalFetch = global.fetch;
  let saved = null;
  const route = loadTsModule('app/api/ecm/dodo-checkout/route.ts', {
    'next/server': nextServerMock,
    '@/lib/ecm/ecmServerAuth': { getClientIp: () => 'test', checkRateLimitDistributed: async () => ({ allowed: true }), getSessionFromRequest: () => ({ email: 'owner@example.com', iat: 1 }) },
    '@/lib/ecm/ecmServerOrg': { getSupabaseServiceConfig: () => ({ supabaseUrl: 'https://example.supabase.co', headers: {}, serviceKey: 'test' }), resolveMemberOrgContext: async () => ({ org: { id: 'org-1', reply_to_email: 'owner@example.com' }, isOrgOwner: true }), invalidateOrgContextByOrgId: async () => {} },
    '@/lib/ecm/ecmRedisCache': { invalidateWorkspaceLoadCacheNow: async () => {} },
    '@/lib/ecm/ecmBrandingPatch': { atomicPatchOrgBranding: async (args) => { saved = args.extraColumns; return { ok: true }; } },
  });
  const request = () => new Request('https://saastaxcalc.com/api/ecm/dodo-checkout/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'sync', force_refresh: true }) });
  let mode = 'active';
  try {
    global.fetch = async (url, init = {}) => {
      const u = String(url);
      if (u.includes('/ecm_organizations?')) return new Response(JSON.stringify([{ dodo_subscription_id: 'sub-linked', subscription_status: 'active', plan_tier: 'starter', billing_interval: 'monthly', branding: {} }]), { status: 200 });
      if (u.includes('/subscriptions/sub-linked')) {
        if (mode === 'unavailable') return new Response('', { status: 503 });
        return new Response(JSON.stringify({ subscription_id: 'sub-linked', metadata: { org_id: mode === 'wrongorg' ? 'another-org' : 'org-1' }, product_id: mode === 'unknown' ? 'pdt_unknown' : 'pdt_test_growth', status: mode === 'held' ? 'on_hold' : 'active' }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (u.includes('/ecm_audit_events') && init.method === 'POST') return new Response('{}', { status: 201 });
      throw new Error(`Unexpected provider request: ${u}`);
    };
    const success = await route.POST(request());
    assert.equal(success.status, 200);
    assert.equal((await success.json()).synced, true);
    assert.equal(saved.plan_tier, 'growth');
    assert.equal(saved.billing_interval, 'monthly');
    for (const [nextMode, expected] of [['held', 200], ['unknown', 503], ['unavailable', 503], ['wrongorg', 502]]) {
      mode = nextMode;
      saved = null;
      const result = await route.POST(request());
      assert.equal(result.status, expected, nextMode);
      assert.equal(saved, null, `${nextMode} must not update the organization`);
      if (nextMode === 'held') assert.equal((await result.json()).synced, false);
    }
  } finally {
    global.fetch = originalFetch;
    if (previousKey === undefined) delete process.env.DODO_PAYMENTS_API_KEY; else process.env.DODO_PAYMENTS_API_KEY = previousKey;
    if (previousMode === undefined) delete process.env.DODO_PAYMENTS_ENVIRONMENT; else process.env.DODO_PAYMENTS_ENVIRONMENT = previousMode;
    if (previousProduct === undefined) delete process.env.DODO_PRODUCT_GROWTH_MONTHLY; else process.env.DODO_PRODUCT_GROWTH_MONTHLY = previousProduct;
  }
});

test('Task 1: legacy Dodo Edge Functions fail closed, webhook hides internal errors, and admin override clears stale flags with drift warning', async () => {
  const crypto = require('node:crypto');

  // 1. Both legacy Supabase Edge Functions must fail closed with HTTP 410 and hold zero secret/DB logic
  for (const rel of ['supabase/functions/dodo-webhook/index.ts', 'supabase/functions/dodo-checkout/index.ts']) {
    const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.match(src, /status:\s*410/);
    assert.doesNotMatch(src, /SUPABASE_SERVICE_ROLE_KEY|DODO_PAYMENTS_API_KEY|Access-Control-Allow-Origin:\s*"\*"/);
  }

  // 2. Webhook 500 response must never leak raw internal Error.message
  const previousSecret = process.env.DODO_WEBHOOK_SECRET;
  const previousKey = process.env.DODO_PAYMENTS_WEBHOOK_KEY;
  const secret = Buffer.from('task1 webhook key');
  process.env.DODO_WEBHOOK_SECRET = `whsec_${secret.toString('base64')}`;
  delete process.env.DODO_PAYMENTS_WEBHOOK_KEY;
  const origFetch = global.fetch;
  try {
    const webhookRoute = loadTsModule('app/api/ecm/dodo-webhook/route.ts', {
      'next/server': nextServerMock,
      '@/lib/ecm/ecmServerOrg': { getSupabaseServiceConfig: () => ({ supabaseUrl: 'https://example.supabase.co', headers: {}, serviceKey: 'test' }) },
      '@/lib/ecm/ecmRedisCache': { invalidateWorkspaceLoadCacheNow: async () => {}, redisRateLimit: async () => null },
    });
    const body = JSON.stringify({ type: 'subscription.active', data: { subscription_id: 'sub_leak_check' } });
    const id = 'evt_task1_leak';
    const tsNow = String(Math.floor(Date.now() / 1000));
    const sig = crypto.createHmac('sha256', secret).update(`${id}.${tsNow}.${body}`).digest('base64');
    global.fetch = async (url) => String(url).includes('ecm_webhook_events')
      ? new Response('[]', { status: 200 })
      : new Response('{}', { status: 503 });
    const res = await webhookRoute.POST(
      new Request('https://saastaxcalc.com/api/ecm/dodo-webhook', {
        method: 'POST',
        headers: { 'webhook-id': id, 'webhook-timestamp': tsNow, 'webhook-signature': `v1,${sig}` },
        body,
      })
    );
    assert.equal(res.status, 500);
    const json = await res.json();
    assert.equal(json.error, 'Webhook processing failed.');
    assert.doesNotMatch(String(json.error), /lookup failed|supabase|sql/i);

    // 3. Admin update_subscription clears stale billing flags, syncs _trialEndsAt, and warns on linked Dodo sub
    let mutatedBranding = null;
    let auditLogged = null;
    const adminRoute = loadTsModule('app/api/admin/route.ts', {
      'next/server': nextServerMock,
      '@/lib/admin/founderLocalGuard': { FOUNDER_ADMIN_EMAIL: 'founder@saastaxcalc.com', isLocalAdminRequest: () => true, getAdminSessionFromRequest: async () => ({ email: 'founder@saastaxcalc.com' }), requireLocalFounder: () => ({ ok: true, email: 'founder@saastaxcalc.com' }) },
      '@/lib/ecm/ecmServerOrg': {
        getSupabaseServiceConfig: () => ({ supabaseUrl: 'https://example.supabase.co', headers: {}, serviceKey: 'test' }),
        invalidateOrgContextByOrgId: async () => {},
        normalizeRole: (r) => r,
      },
      '@/lib/ecm/ecmRedisCache': { invalidateWorkspaceLoadCacheNow: async () => {}, redisRateLimit: async () => null },
      '@/lib/ecm/ecmBrandingPatch': {
        atomicPatchOrgBranding: async ({ mutate }) => {
          mutatedBranding = mutate({
            _onHoldSince: '2026-01-01T00:00:00.000Z',
            _requiresCardSetup: true,
            _cancelAtPeriodEnd: true,
            _cancelledAt: '2026-01-02T00:00:00.000Z',
            _cancelReason: 'too_expensive',
            _trialEndsAt: '2026-01-05T00:00:00.000Z',
          });
          return { ok: true, branding: mutatedBranding };
        },
      },
      '@/lib/ecm/ecmAuditLog': {
        writeAuditEvent: async (_cfg, ev) => { auditLogged = ev; },
      },
      '@/lib/tax/readinessHelper': { listResendLeads: async () => [] },
      '@/lib/ecm/ecmSupportStorage': { hydrateSupportThreadsAttachments: async (t) => t, uploadSupportAttachmentToStorage: async () => null },
      '@/lib/ecm/ecmSupportEmail': { sendSupportCustomerReplyEmail: async () => ({ ok: true }) },
      '@/lib/ecm/ecmSupportStore': {
        findSupportThreadByTicketId: async () => ({ ok: false }),
        listAllAdminSupportThreadsFromTable: async () => ({ ok: false, threads: [] }),
        PUBLIC_CONTACT_ORG_ID: 'public',
        upsertSupportThreadToTable: async () => ({ ok: true }),
      },
    });
    global.fetch = async (url) => {
      if (String(url).includes('/ecm_organizations?id=eq.org-linked')) {
        return new Response(JSON.stringify([{
          id: 'org-linked',
          company_name: 'Linked Co',
          reply_to_email: 'owner@linked.co',
          plan_tier: 'starter',
          subscription_status: 'on_hold',
          billing_interval: 'monthly',
          dodo_subscription_id: 'sub_live_123',
        }]), { status: 200 });
      }
      return new Response('{}', { status: 200 });
    };
    const nextTrialEnd = '2026-12-31T23:59:59.000Z';
    const adminRes = await adminRoute.POST(
      new Request('http://localhost:3000/api/admin/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'update_subscription',
          orgId: 'org-linked',
          planTier: 'growth',
          subscriptionStatus: 'trialing',
          currentPeriodEnd: nextTrialEnd,
        }),
      })
    );
    assert.equal(adminRes.status, 200);
    const adminJson = await adminRes.json();
    assert.equal(adminJson.ok, true);
    assert.match(String(adminJson.warning || ''), /sub_live_123/);
    assert.equal(mutatedBranding._onHoldSince, undefined);
    assert.equal(mutatedBranding._requiresCardSetup, undefined);
    assert.equal(mutatedBranding._cancelAtPeriodEnd, undefined);
    assert.equal(mutatedBranding._cancelledAt, undefined);
    assert.equal(mutatedBranding._cancelReason, undefined);
    assert.equal(mutatedBranding._trialEndsAt, nextTrialEnd);
    assert.equal(auditLogged.action, 'FOUNDER_PLAN_UPDATED');
    assert.match(auditLogged.details, /sub_live_123/);
  } finally {
    global.fetch = origFetch;
    if (previousSecret === undefined) delete process.env.DODO_WEBHOOK_SECRET; else process.env.DODO_WEBHOOK_SECRET = previousSecret;
    if (previousKey === undefined) delete process.env.DODO_PAYMENTS_WEBHOOK_KEY; else process.env.DODO_PAYMENTS_WEBHOOK_KEY = previousKey;
  }
});

test('Task 2: single-source-of-truth billing state normalizes status fail-closed, prefers typed SQL columns, and migration defines constraints + payment ledger', () => {
  const {
    readOrgBillingState,
    normalizeSubscriptionStatus,
    normalizePlanTier,
    normalizeBillingInterval,
    stripTypedBillingColumns,
  } = loadTsModule('lib/ecm/ecmBillingState.ts');

  // 1. Fail-closed status normalization (case-insensitive, US spelling, unknown -> pending_payment)
  assert.equal(normalizeSubscriptionStatus('ACTIVE'), 'active');
  assert.equal(normalizeSubscriptionStatus('canceled'), 'cancelled');
  assert.equal(normalizeSubscriptionStatus('  Trialing  '), 'trialing');
  assert.equal(normalizeSubscriptionStatus('unknown_status'), 'pending_payment');
  assert.equal(normalizeSubscriptionStatus(null), 'pending_payment');
  assert.equal(normalizePlanTier('FIRM'), 'firm');
  assert.equal(normalizePlanTier('bogus'), 'starter');
  assert.equal(normalizeBillingInterval('yearly'), 'annual');

  // 2. Typed SQL columns take precedence over legacy branding._* JSONB keys
  const stateFromColumns = readOrgBillingState({
    plan_tier: 'growth',
    subscription_status: 'ACTIVE',
    billing_interval: 'annual',
    trial_started_at: '2026-02-01T00:00:00.000Z',
    trial_ends_at: '2026-02-15T00:00:00.000Z',
    trial_used: true,
    cancel_at_period_end: true,
    cancelled_at: '2026-02-10T00:00:00.000Z',
    cancel_reason: 'switching',
    requires_card_setup: false,
    payment_method_summary: { brand: 'visa', last4: '4242', exp_month: 12, exp_year: 2028 },
    branding: {
      _trialEndsAt: '2025-01-01T00:00:00.000Z',
      _cancelAtPeriodEnd: false,
      _cancelReason: 'stale_reason',
      _requiresCardSetup: true,
    },
  });
  assert.equal(stateFromColumns.planTier, 'growth');
  assert.equal(stateFromColumns.subscriptionStatus, 'active');
  assert.equal(stateFromColumns.billingInterval, 'annual');
  assert.equal(stateFromColumns.trialEndsAt, '2026-02-15T00:00:00.000Z');
  assert.equal(stateFromColumns.trialUsed, true);
  assert.equal(stateFromColumns.cancelAtPeriodEnd, true);
  assert.equal(stateFromColumns.cancelReason, 'switching');
  assert.equal(stateFromColumns.requiresCardSetup, false);
  assert.deepEqual(stateFromColumns.paymentMethodSummary, {
    brand: 'visa',
    last4: '4242',
    expMonth: 12,
    expYear: 2028,
  });

  // 3. Fallback to legacy branding._* works cleanly when typed columns are absent (pre-migration rollout)
  const stateFromLegacy = readOrgBillingState({
    plan_tier: 'starter',
    subscription_status: 'trialing',
    branding: {
      _trialStartedAt: '2026-03-01T00:00:00.000Z',
      _trialEndsAt: '2026-03-15T00:00:00.000Z',
      _onHoldSince: '2026-03-16T00:00:00.000Z',
      _cancelAtPeriodEnd: true,
      _cancelledAt: '2026-03-10T00:00:00.000Z',
      _cancelReason: 'too_expensive',
      _requiresCardSetup: true,
      _trialUsed: true,
    },
  });
  assert.equal(stateFromLegacy.trialStartedAt, '2026-03-01T00:00:00.000Z');
  assert.equal(stateFromLegacy.trialEndsAt, '2026-03-15T00:00:00.000Z');
  assert.equal(stateFromLegacy.onHoldSince, '2026-03-16T00:00:00.000Z');
  assert.equal(stateFromLegacy.cancelAtPeriodEnd, true);
  assert.equal(stateFromLegacy.cancelledAt, '2026-03-10T00:00:00.000Z');
  assert.equal(stateFromLegacy.cancelReason, 'too_expensive');
  assert.equal(stateFromLegacy.requiresCardSetup, true);
  assert.equal(stateFromLegacy.trialUsed, true);

  // 4. stripTypedBillingColumns preserves core columns and removes only Task 2 migration columns
  const stripped = stripTypedBillingColumns({
    plan_tier: 'firm',
    subscription_status: 'active',
    cancel_at_period_end: true,
    last_billing_event_at: '2026-03-01T00:00:00.000Z',
  });
  assert.deepEqual(stripped, { plan_tier: 'firm', subscription_status: 'active' });

  // 5. SQL migration contains typed columns, safe backfill, unique indexes, webhook ledger extensions, and RLS-locked payment ledger
  const sql = fs.readFileSync(
    path.resolve(process.cwd(), 'supabase/migrations/20261215120000_billing_schema_single_source_of_truth.sql'),
    'utf8'
  );
  for (const needle of [
    'trial_started_at',
    'trial_ends_at',
    'trial_used',
    'on_hold_since',
    'cancel_at_period_end',
    'cancelled_at',
    'cancel_reason',
    'requires_card_setup',
    'last_billing_event_at',
    'payment_method_summary',
    'idx_ecm_orgs_dodo_customer_id_unique',
    'idx_ecm_orgs_dodo_subscription_id_unique',
    'ecm_webhook_events',
    'ecm_billing_payments',
    'enable row level security',
    'revoke all on public.ecm_billing_payments from anon, authenticated',
    'grant select, insert, update, delete on public.ecm_billing_payments, public.ecm_webhook_events to service_role',
    "notify pgrst, 'reload schema'",
  ]) {
    assert.ok(sql.includes(needle), `Migration SQL must include: ${needle}`);
  }

  // 6. Frontend Settings UI reads canonical ws.org.cancelAtPeriodEnd (survives reload)
  const settingsSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'components/ecm/EcmUnifiedSettings.tsx'),
    'utf8'
  );
  assert.match(settingsSrc, /ws\.org\.cancelAtPeriodEnd/);
});

test('Task 3: Dodo client fails closed on invalid/mismatched env, product mapping rejects placeholders & duplicates, and 503 hides env var names', async () => {
  const { getDodoClient, validateDodoEnvironmentConfig } = loadTsModule('lib/billing/dodoClient.ts');
  const {
    resolveDodoProductId,
    resolvePlanFromDodoProductId,
    validateDodoBillingConfig,
  } = loadTsModule('lib/ecm/ecmDodoPlans.ts');
  const { ECM_PLAN_LIMITS, getPlanPriceUsd } = loadTsModule('lib/ecm/ecmTypes.ts');

  const envKeys = [
    'DODO_PAYMENTS_API_KEY',
    'DODO_API_KEY',
    'DODO_PAYMENTS_WEBHOOK_KEY',
    'DODO_WEBHOOK_SECRET',
    'DODO_PAYMENTS_ENVIRONMENT',
    'DODO_PRODUCT_STARTER_MONTHLY',
    'DODO_PRODUCT_STARTER_ANNUAL',
    'DODO_PRODUCT_GROWTH_MONTHLY',
    'DODO_PRODUCT_GROWTH_ANNUAL',
    'DODO_PRODUCT_FIRM_MONTHLY',
    'DODO_PRODUCT_FIRM_ANNUAL',
  ];
  const savedEnv = Object.fromEntries(envKeys.map((k) => [k, process.env[k]]));

  try {
    for (const k of envKeys) delete process.env[k];

    // 1. Missing API key fails closed
    const missingKey = getDodoClient();
    assert.equal(missingKey.ok, false);

    // 2. Invalid DODO_PAYMENTS_ENVIRONMENT fails closed
    process.env.DODO_PAYMENTS_API_KEY = 'dodo_test_secret_12345';
    process.env.DODO_PAYMENTS_ENVIRONMENT = 'sandbox';
    const invalidEnv = getDodoClient();
    assert.equal(invalidEnv.ok, false);
    assert.match(invalidEnv.error, /Invalid Dodo Payments environment/i);

    // 3. Key / environment mismatch fails closed
    process.env.DODO_PAYMENTS_API_KEY = 'dodo_live_secret_12345';
    process.env.DODO_PAYMENTS_ENVIRONMENT = 'test_mode';
    const liveInTest = getDodoClient();
    assert.equal(liveInTest.ok, false);
    assert.match(liveInTest.error, /mismatch/i);

    process.env.DODO_PAYMENTS_API_KEY = 'dodo_test_secret_12345';
    process.env.DODO_PAYMENTS_ENVIRONMENT = 'live_mode';
    const testInLive = getDodoClient();
    assert.equal(testInLive.ok, false);
    assert.match(testInLive.error, /mismatch/i);

    // 4. validateDodoEnvironmentConfig never leaks raw secret values
    process.env.DODO_PAYMENTS_WEBHOOK_KEY = 'whsec_super_secret_do_not_leak';
    const envCheck = validateDodoEnvironmentConfig();
    assert.equal(envCheck.ok, false);
    assert.equal(envCheck.hasApiKey, true);
    assert.equal(envCheck.hasWebhookKey, true);
    assert.doesNotMatch(JSON.stringify(envCheck), /super_secret_do_not_leak|dodo_test_secret_12345/);

    // 5. Placeholders, non-pdt_ values, and duplicate product IDs are rejected
    process.env.DODO_PAYMENTS_ENVIRONMENT = 'test_mode';
    process.env.DODO_PRODUCT_STARTER_MONTHLY = 'pdt_starter_monthly';
    process.env.DODO_PRODUCT_STARTER_ANNUAL = 'changeme';
    process.env.DODO_PRODUCT_GROWTH_MONTHLY = 'your_product_id';
    process.env.DODO_PRODUCT_GROWTH_ANNUAL = 'price_12345';
    process.env.DODO_PRODUCT_FIRM_MONTHLY = 'pdt_dup_1234';
    process.env.DODO_PRODUCT_FIRM_ANNUAL = 'pdt_dup_1234';

    assert.equal(resolveDodoProductId('starter', 'monthly'), null);
    assert.equal(resolveDodoProductId('starter', 'annual'), null);
    assert.equal(resolveDodoProductId('growth', 'monthly'), null);
    assert.equal(resolveDodoProductId('growth', 'annual'), null);
    assert.equal(resolvePlanFromDodoProductId('pdt_dup_1234'), null);

    const billingCfg = validateDodoBillingConfig();
    assert.equal(billingCfg.ok, false);
    assert.equal(billingCfg.duplicateProductIds.length, 1);
    assert.doesNotMatch(JSON.stringify(billingCfg), /super_secret_do_not_leak|dodo_test_secret_12345/);

    // 6. Valid configuration resolves cleanly
    process.env.DODO_PRODUCT_STARTER_MONTHLY = 'pdt_0starterM1';
    process.env.DODO_PRODUCT_STARTER_ANNUAL = 'pdt_0starterA1';
    process.env.DODO_PRODUCT_GROWTH_MONTHLY = 'pdt_0growthM1';
    process.env.DODO_PRODUCT_GROWTH_ANNUAL = 'pdt_0growthA1';
    process.env.DODO_PRODUCT_FIRM_MONTHLY = 'pdt_0firmM1';
    process.env.DODO_PRODUCT_FIRM_ANNUAL = 'pdt_0firmA1';
    assert.equal(validateDodoBillingConfig().ok, true);
    assert.equal(resolveDodoProductId('growth', 'annual'), 'pdt_0growthA1');
    assert.deepEqual(resolvePlanFromDodoProductId('pdt_0firmM1'), {
      planTier: 'firm',
      billingInterval: 'monthly',
    });

    // 7. dodo-checkout 503 for missing product ID must not leak DODO_PRODUCT_* env var names
    delete process.env.DODO_PRODUCT_GROWTH_MONTHLY;
    const origFetch = global.fetch;
    try {
      const checkoutRoute = loadTsModule('app/api/ecm/dodo-checkout/route.ts', {
        'next/server': nextServerMock,
        '@/lib/ecm/ecmServerAuth': {
          getClientIp: () => 'test',
          checkRateLimitDistributed: async () => ({ allowed: true }),
          getSessionFromRequest: () => ({ email: 'owner@example.com', iat: 1 }),
        },
        '@/lib/ecm/ecmServerOrg': {
          getSupabaseServiceConfig: () => ({ supabaseUrl: 'https://example.supabase.co', headers: {}, serviceKey: 'test' }),
          resolveMemberOrgContext: async () => ({
            org: { id: 'org-1', reply_to_email: 'owner@example.com', plan_tier: 'starter' },
            isOrgOwner: true,
          }),
          invalidateOrgContextByOrgId: async () => {},
        },
        '@/lib/ecm/ecmRedisCache': { invalidateWorkspaceLoadCacheNow: async () => {}, redisRateLimit: async () => null },
        '@/lib/ecm/ecmBrandingPatch': { atomicPatchOrgBranding: async () => ({ ok: true }) },
      });

      global.fetch = async (url) => {
        if (String(url).includes('/ecm_organizations?')) {
          return new Response(
            JSON.stringify([{
              dodo_subscription_id: 'sub_active_123',
              subscription_status: 'active',
              plan_tier: 'starter',
              billing_interval: 'monthly',
            }]),
            { status: 200 }
          );
        }
        return new Response('[]', { status: 200 });
      };

      const checkoutRes = await checkoutRoute.POST(
        new Request('https://saastaxcalc.com/api/ecm/dodo-checkout/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'checkout', plan_tier: 'growth', billing_interval: 'monthly' }),
        })
      );
      assert.equal(checkoutRes.status, 503);
      const checkoutBody = await checkoutRes.json();
      assert.doesNotMatch(JSON.stringify(checkoutBody), /DODO_PRODUCT_/);

      const changePlanRes = await checkoutRoute.POST(
        new Request('https://saastaxcalc.com/api/ecm/dodo-checkout/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'change_plan', plan_tier: 'growth', billing_interval: 'monthly' }),
        })
      );
      assert.equal(changePlanRes.status, 503);
      const changePlanBody = await changePlanRes.json();
      assert.doesNotMatch(JSON.stringify(changePlanBody), /DODO_PRODUCT_/);
    } finally {
      global.fetch = origFetch;
    }

    // 8. Canonical pricing helper matches ECM_PLAN_LIMITS across all tiers & intervals
    assert.equal(getPlanPriceUsd('starter', 'monthly'), 29);
    assert.equal(getPlanPriceUsd('starter', 'annual'), 279);
    assert.equal(getPlanPriceUsd('growth', 'monthly'), 79);
    assert.equal(getPlanPriceUsd('growth', 'annual'), 749);
    assert.equal(getPlanPriceUsd('firm', 'monthly'), 149);
    assert.equal(getPlanPriceUsd('firm', 'annual'), 1429);
    for (const tier of ['starter', 'growth', 'firm']) {
      assert.equal(getPlanPriceUsd(tier, 'monthly'), ECM_PLAN_LIMITS[tier].monthlyPriceUsd);
      assert.equal(getPlanPriceUsd(tier, 'annual'), ECM_PLAN_LIMITS[tier].annualPriceUsd);
    }
  } finally {
    for (const k of envKeys) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
  }
});

test('Task 4: webhook enforces signature/timestamp/size, atomic idempotency claim & retry, out-of-order guard, and payment ledger sync', async () => {
  const crypto = require('node:crypto');
  const prevSecret = process.env.DODO_WEBHOOK_SECRET;
  const prevKey = process.env.DODO_PAYMENTS_WEBHOOK_KEY;
  const secret = Buffer.from('task4 webhook signing secret');
  process.env.DODO_WEBHOOK_SECRET = `whsec_${secret.toString('base64')}`;
  delete process.env.DODO_PAYMENTS_WEBHOOK_KEY;

  const origFetch = global.fetch;
  let patchedExtra = null;
  const ledgerRows = [];
  const auditEvents = [];

  const route = loadTsModule('app/api/ecm/dodo-webhook/route.ts', {
    'next/server': nextServerMock,
    '@/lib/ecm/ecmServerOrg': {
      getSupabaseServiceConfig: () => ({ supabaseUrl: 'https://example.supabase.co', headers: {}, serviceKey: 'test' }),
      invalidateOrgContextByOrgId: async () => {},
    },
    '@/lib/ecm/ecmRedisCache': { invalidateWorkspaceLoadCacheNow: async () => {} },
    '@/lib/ecm/ecmBrandingPatch': {
      atomicPatchOrgBranding: async ({ mutate, extraColumns }) => {
        patchedExtra = extraColumns;
        mutate({});
        return { ok: true };
      },
    },
    '@/lib/ecm/ecmAuditLog': {
      writeAuditEvent: async (_db, ev) => {
        auditEvents.push(ev);
      },
    },
  });

  const signReq = (bodyObj, id, tsSec = Math.floor(Date.now() / 1000)) => {
    const body = typeof bodyObj === 'string' ? bodyObj : JSON.stringify(bodyObj);
    const ts = String(tsSec);
    const sig = crypto.createHmac('sha256', secret).update(`${id}.${ts}.${body}`).digest('base64');
    return new Request('https://saastaxcalc.com/api/ecm/dodo-webhook', {
      method: 'POST',
      headers: {
        'webhook-id': id,
        'webhook-timestamp': ts,
        'webhook-signature': `v1,${sig}`,
      },
      body,
    });
  };

  try {
    // 1. Oversized payload (> 1 MiB) rejected with 413
    const hugeBody = 'a'.repeat(1_048_577);
    const hugeRes = await route.POST(signReq(hugeBody, 'evt_huge'));
    assert.equal(hugeRes.status, 413);

    // 2. Malformed timestamp rejected with 401
    const badTsReq = new Request('https://saastaxcalc.com/api/ecm/dodo-webhook', {
      method: 'POST',
      headers: {
        'webhook-id': 'evt_bad_ts',
        'webhook-timestamp': 'not-a-timestamp',
        'webhook-signature': 'v1,invalid',
      },
      body: '{}',
    });
    const badTsRes = await route.POST(badTsReq);
    assert.equal(badTsRes.status, 401);

    // 3. Atomic idempotency: duplicate processed returns 200 deduplicated; in-flight returns 503
    global.fetch = async (url, init = {}) => {
      const u = String(url);
      if (u.includes('/ecm_webhook_events') && init.method === 'POST') {
        return new Response('{}', { status: 409 });
      }
      if (u.includes('/ecm_webhook_events?webhook_id=eq.evt_dup_done')) {
        return new Response(JSON.stringify([{ webhook_id: 'evt_dup_done', status: 'processed', processed_at: new Date().toISOString() }]), { status: 200 });
      }
      if (u.includes('/ecm_webhook_events?webhook_id=eq.evt_in_flight')) {
        return new Response(JSON.stringify([{ webhook_id: 'evt_in_flight', status: 'processing', processed_at: new Date().toISOString() }]), { status: 200 });
      }
      return new Response('[]', { status: 200 });
    };

    const dupRes = await route.POST(signReq({ type: 'subscription.active', data: { subscription_id: 'sub_1' } }, 'evt_dup_done'));
    assert.equal(dupRes.status, 200);
    assert.equal((await dupRes.json()).deduplicated, true);

    const inflightRes = await route.POST(signReq({ type: 'subscription.active', data: { subscription_id: 'sub_1' } }, 'evt_in_flight'));
    assert.equal(inflightRes.status, 503);

    // 4. Out-of-order event (older than org.last_billing_event_at) must NOT overwrite newer org state, but still writes payment ledger
    patchedExtra = null;
    ledgerRows.length = 0;
    const newerIso = '2026-12-15T12:00:00.000Z';
    const olderIso = '2026-12-15T11:55:00.000Z';
    global.fetch = async (url, init = {}) => {
      const u = String(url);
      if (u.includes('/ecm_webhook_events') && init.method === 'POST') {
        return new Response('', { status: 201 });
      }
      if (u.includes('/ecm_webhook_events') && init.method === 'PATCH') {
        return new Response(null, { status: 204 });
      }
      if (u.includes('/ecm_organizations?id=eq.11111111-1111-1111-1111-111111111111')) {
        return new Response(JSON.stringify([{
          id: '11111111-1111-1111-1111-111111111111',
          company_name: 'Acme',
          reply_to_email: 'owner@acme.com',
          plan_tier: 'growth',
          subscription_status: 'active',
          dodo_subscription_id: 'sub_same_1',
          last_billing_event_at: newerIso,
          branding: {},
        }]), { status: 200 });
      }
      if (u.includes('/ecm_billing_payments') && init.method === 'POST') {
        ledgerRows.push(JSON.parse(init.body));
        return new Response('', { status: 201 });
      }
      return new Response('[]', { status: 200 });
    };

    const staleOrderRes = await route.POST(
      signReq(
        {
          type: 'payment.failed',
          timestamp: olderIso,
          data: {
            payment_id: 'pay_old_fail_1',
            subscription_id: 'sub_same_1',
            total_amount: 7900,
            currency: 'USD',
            metadata: { org_id: '11111111-1111-1111-1111-111111111111' },
          },
        },
        'evt_stale_order'
      )
    );
    assert.equal(staleOrderRes.status, 200);
    const staleJson = await staleOrderRes.json();
    assert.equal(staleJson.ignored_stale_order, true);
    assert.equal(patchedExtra, null, 'Older event must not overwrite newer active subscription');
    assert.equal(ledgerRows.length, 1);
    assert.equal(ledgerRows[0].dodo_payment_id, 'pay_old_fail_1');
    assert.equal(ledgerRows[0].status, 'failed');

    // 5. Newer payment.succeeded updates typed columns + payment_method_summary + ledger
    patchedExtra = null;
    ledgerRows.length = 0;
    const newestIso = '2026-12-15T12:05:00.000Z';
    const freshPayRes = await route.POST(
      signReq(
        {
          type: 'payment.succeeded',
          timestamp: newestIso,
          data: {
            payment_id: 'pay_new_ok_1',
            subscription_id: 'sub_same_1',
            total_amount: 7900,
            tax: 600,
            currency: 'USD',
            card_network: 'visa',
            card_last_four: '4242',
            payment_method: 'card',
            metadata: { org_id: '11111111-1111-1111-1111-111111111111', plan_tier: 'growth', billing_interval: 'monthly' },
          },
        },
        'evt_fresh_pay'
      )
    );
    assert.equal(freshPayRes.status, 200);
    assert.equal(patchedExtra.subscription_status, 'active');
    assert.equal(patchedExtra.last_billing_event_at, newestIso);
    assert.deepEqual(patchedExtra.payment_method_summary, { brand: 'visa', last4: '4242', type: 'card' });
    assert.equal(ledgerRows.length, 1);
    assert.equal(ledgerRows[0].status, 'succeeded');
    assert.equal(ledgerRows[0].subtotal_cents, 7300);
    assert.equal(ledgerRows[0].tax_cents, 600);

    // 6. Dispute event records ledger row and audit trail
    auditEvents.length = 0;
    ledgerRows.length = 0;
    const disputeRes = await route.POST(
      signReq(
        {
          type: 'dispute.opened',
          timestamp: '2026-12-15T12:10:00.000Z',
          data: {
            payment_id: 'pay_disputed_1',
            subscription_id: 'sub_same_1',
            amount: 7900,
            currency: 'USD',
            metadata: { org_id: '11111111-1111-1111-1111-111111111111' },
          },
        },
        'evt_dispute_1'
      )
    );
    assert.equal(disputeRes.status, 200);
    assert.equal(ledgerRows.length, 1);
    assert.equal(ledgerRows[0].status, 'disputed');
    assert.equal(ledgerRows[0].dispute_status, 'opened');
    assert.ok(auditEvents.some((e) => e.action === 'BILLING_DISPUTE_OPENED'));
  } finally {
    global.fetch = origFetch;
    if (prevSecret === undefined) delete process.env.DODO_WEBHOOK_SECRET; else process.env.DODO_WEBHOOK_SECRET = prevSecret;
    if (prevKey === undefined) delete process.env.DODO_PAYMENTS_WEBHOOK_KEY; else process.env.DODO_PAYMENTS_WEBHOOK_KEY = prevKey;
  }
});

test('Task 5: computeTrialStatus enforces exact expiry boundaries and 5-day on_hold grace period', () => {
  const { computeTrialStatus, TRIAL_DURATION_DAYS, ON_HOLD_GRACE_DAYS } = loadTsModule('lib/ecm/ecmTrial.ts');
  const DAY = 24 * 60 * 60 * 1000;
  const startMs = Date.parse('2026-01-01T00:00:00.000Z');
  const endMs = startMs + TRIAL_DURATION_DAYS * DAY;
  const endIso = new Date(endMs).toISOString();

  // 1. Cardless 14-day trial: day 1 (not urgent), day 12 (3 days left, urgent), <24h, exact expiry (locked)
  const full = computeTrialStatus({ subscriptionStatus: 'trialing', trialEndsAt: endIso }, startMs);
  assert.equal(full.state, 'trialing');
  assert.equal(full.daysRemaining, 14);
  assert.equal(full.isUrgent, false);
  assert.equal(full.isLocked, false);

  const urgent = computeTrialStatus({ subscriptionStatus: 'trialing', trialEndsAt: endIso }, endMs - 3 * DAY);
  assert.equal(urgent.state, 'trialing');
  assert.equal(urgent.daysRemaining, 3);
  assert.equal(urgent.isUrgent, true);
  assert.equal(urgent.isLocked, false);

  const under24h = computeTrialStatus({ subscriptionStatus: 'trialing', trialEndsAt: endIso }, endMs - 5 * 3600 * 1000);
  assert.equal(under24h.state, 'trialing');
  assert.equal(under24h.hoursRemaining, 5);
  assert.equal(under24h.isLocked, false);

  const exactExpiry = computeTrialStatus({ subscriptionStatus: 'trialing', trialEndsAt: endIso }, endMs);
  assert.equal(exactExpiry.state, 'expired');
  assert.equal(exactExpiry.isLocked, true);

  // 2. Card-on-file trial also expires at exact boundary nowMs === endMs
  const cardTrialExact = computeTrialStatus(
    { subscriptionStatus: 'trialing', dodoSubscriptionId: 'sub_trial_1', currentPeriodEnd: endIso },
    endMs
  );
  assert.equal(cardTrialExact.state, 'expired');
  assert.equal(cardTrialExact.isLocked, true);

  // 3. on_hold grace period: day 1 -> unlocked, day 5 -> 1d left unlocked, day 6 -> locked, missing onHoldSince -> fail-closed
  const holdStartIso = new Date(startMs).toISOString();
  const graceDay1 = computeTrialStatus({ subscriptionStatus: 'on_hold', onHoldSince: holdStartIso }, startMs + 1000);
  assert.equal(graceDay1.state, 'on_hold_grace');
  assert.equal(graceDay1.graceDaysRemaining, ON_HOLD_GRACE_DAYS);
  assert.equal(graceDay1.isLocked, false);

  const graceDay5 = computeTrialStatus({ subscriptionStatus: 'on_hold', onHoldSince: holdStartIso }, startMs + 4 * DAY + 3600 * 1000);
  assert.equal(graceDay5.state, 'on_hold_grace');
  assert.equal(graceDay5.graceDaysRemaining, 1);
  assert.equal(graceDay5.isLocked, false);

  const graceExpired = computeTrialStatus({ subscriptionStatus: 'on_hold', onHoldSince: holdStartIso }, startMs + ON_HOLD_GRACE_DAYS * DAY);
  assert.equal(graceExpired.state, 'on_hold');
  assert.equal(graceExpired.isLocked, true);

  const holdMissingDate = computeTrialStatus({ subscriptionStatus: 'on_hold' }, startMs);
  assert.equal(holdMissingDate.state, 'on_hold');
  assert.equal(holdMissingDate.isLocked, true);
});

test('Task 5: dodo-checkout allows reactivating trialing cancel_at_period_end and blocks cancelled reactivation', async () => {
  const origFetch = global.fetch;
  const prevApiKey = process.env.DODO_PAYMENTS_API_KEY;
  const prevEnv = process.env.DODO_PAYMENTS_ENVIRONMENT;
  process.env.DODO_PAYMENTS_API_KEY = 'test_dodo_key';
  process.env.DODO_PAYMENTS_ENVIRONMENT = 'test_mode';

  let mockSubStatus = 'trialing';
  let mockCancelAtPeriodEnd = true;
  let dodoUpdateCalled = false;

  const route = loadTsModule('app/api/ecm/dodo-checkout/route.ts', {
    'next/server': nextServerMock,
    '@/lib/ecm/ecmOrigin': { isTrustedRequestOrigin: () => true },
    '@/lib/ecm/ecmServerAuth': {
      getClientIp: () => '127.0.0.1',
      checkRateLimitDistributed: async () => ({ allowed: true }),
      getSessionFromRequest: () => ({ email: 'owner@example.com', iat: 1 }),
    },
    '@/lib/ecm/ecmServerOrg': {
      getSupabaseServiceConfig: () => ({
        supabaseUrl: 'http://localhost:54321',
        headers: {},
        serviceKey: 'test',
      }),
      resolveMemberOrgContext: async () => ({
        org: { id: 'org-react-1', reply_to_email: 'owner@example.com' },
        isOrgOwner: true,
        memberName: 'Owner',
      }),
      invalidateOrgContextByOrgId: async () => {},
    },
    '@/lib/ecm/ecmRedisCache': { invalidateWorkspaceLoadCacheNow: async () => {} },
    '@/lib/ecm/ecmBrandingPatch': { atomicPatchOrgBranding: async () => ({ ok: true }) },
  });

  try {
    global.fetch = async (url, init) => {
      const u = String(url);
      if (u.includes('/subscriptions/sub_trial_react_1')) {
        dodoUpdateCalled = true;
        return new Response(
          JSON.stringify({ subscription_id: 'sub_trial_react_1', status: 'trialing', cancel_at_next_billing_date: false }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (u.includes('/rest/v1/ecm_organizations') && (!init || init.method === 'GET' || !init.method)) {
        return new Response(
          JSON.stringify([
            {
              id: 'org-react-1',
              company_name: 'React Co',
              reply_to_email: 'owner@example.com',
              plan_tier: 'starter',
              subscription_status: mockSubStatus,
              billing_interval: 'monthly',
              dodo_subscription_id: 'sub_trial_react_1',
              cancel_at_period_end: mockCancelAtPeriodEnd,
              branding: { _ownerEmail: 'owner@example.com', _cancelAtPeriodEnd: mockCancelAtPeriodEnd },
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (u.includes('/rest/v1/ecm_audit_events')) {
        return new Response(null, { status: 204 });
      }
      return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
    };

    // 1. Trialing + cancel_at_period_end=true -> reactivate succeeds
    const okRes = await route.POST(
      new Request('http://localhost:3000/api/ecm/dodo-checkout/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'reactivate' }),
      })
    );
    const okBody = await okRes.json();
    assert.equal(okRes.status, 200);
    assert.equal(okBody.ok, true);
    assert.equal(okBody.subscriptionStatus, 'trialing');
    assert.equal(dodoUpdateCalled, true);

    // 2. Cancelled workspace -> reactivate rejected (must start new subscription)
    mockSubStatus = 'cancelled';
    mockCancelAtPeriodEnd = false;
    const badRes = await route.POST(
      new Request('http://localhost:3000/api/ecm/dodo-checkout/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'reactivate' }),
      })
    );
    assert.equal(badRes.status, 400);
  } finally {
    global.fetch = origFetch;
    if (prevApiKey === undefined) delete process.env.DODO_PAYMENTS_API_KEY; else process.env.DODO_PAYMENTS_API_KEY = prevApiKey;
    if (prevEnv === undefined) delete process.env.DODO_PAYMENTS_ENVIRONMENT; else process.env.DODO_PAYMENTS_ENVIRONMENT = prevEnv;
  }
});

test('Task 5: cron-renewals expires overdue cardless trials and deduplicates billing lifecycle emails', async () => {
  const origFetch = global.fetch;
  const prevCron = process.env.CRON_SECRET;
  const prevResend = process.env.RESEND_API_KEY;
  const prevSupaUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevSupaKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.CRON_SECRET = 'cron_secret_task5_test';
  process.env.RESEND_API_KEY = 're_test_key_task5';
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test_service_key';

  const expiredPatches = [];
  const auditActions = [];
  const emailsSent = [];
  const pastIso = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
  const graceHoldIso = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString();

  const mockOrgs = [
    {
      id: 'org-overdue-trial',
      company_name: 'Overdue Trial LLC',
      reply_to_email: 'trial@example.com',
      plan_tier: 'starter',
      subscription_status: 'trialing',
      trial_ends_at: pastIso,
      current_period_end: pastIso,
      dodo_subscription_id: null,
      branding: { _ownerEmail: 'trial@example.com' },
    },
    {
      id: 'org-dunning-final',
      company_name: 'Dunning Grace Co',
      reply_to_email: 'billing@example.com',
      plan_tier: 'growth',
      subscription_status: 'on_hold',
      on_hold_since: graceHoldIso,
      dodo_subscription_id: 'sub_hold_1',
      branding: { _ownerEmail: 'billing@example.com' },
    },
    {
      id: 'org-dunning-dedup',
      company_name: 'Already Notified Co',
      reply_to_email: 'already@example.com',
      plan_tier: 'growth',
      subscription_status: 'on_hold',
      on_hold_since: graceHoldIso,
      dodo_subscription_id: 'sub_hold_2',
      branding: {
        _ownerEmail: 'already@example.com',
        _billingRemindersSent: { dunning_grace_final: pastIso },
      },
    },
  ];

  const route = loadTsModule('app/api/ecm/cron-renewals/route.ts', {
    'next/server': nextServerMock,
    '@/lib/ecm/ecmRedisCache': { invalidateWorkspaceLoadCacheNow: async () => {} },
    '@/lib/ecm/ecmBrandingPatch': {
      atomicPatchOrgBranding: async () => ({ ok: true }),
      cloneBrandingMap: (cur, key) => {
        const raw = cur && typeof cur[key] === 'object' && cur[key] !== null ? cur[key] : {};
        return { ...raw };
      },
    },
  });

  try {
    global.fetch = async (url, init) => {
      const u = String(url);
      if (u.endsWith('/emails')) {
        const body = JSON.parse(String(init?.body || '{}'));
        emailsSent.push({ to: body.to?.[0], subject: body.subject });
        return new Response(JSON.stringify({ id: 'msg_task5_1' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (u.includes('/rest/v1/ecm_organizations?select=*')) {
        return new Response(JSON.stringify(mockOrgs), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (u.includes('/rest/v1/ecm_organizations') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body || '{}'));
        if (body.subscription_status === 'expired') {
          expiredPatches.push(u);
        }
        return new Response(JSON.stringify([{ id: 'ok' }]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (u.includes('/rest/v1/ecm_audit_events') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body || '{}'));
        auditActions.push(body.action);
        return new Response(null, { status: 204 });
      }
      return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
    };

    const res = await route.GET(
      new Request('http://localhost:3000/api/ecm/cron-renewals/', {
        method: 'GET',
        headers: { authorization: 'Bearer cron_secret_task5_test' },
      })
    );
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.billingLifecycle.trialsExpired, 1);
    assert.equal(body.billingLifecycle.billingEmailsSent, 2);
    assert.equal(expiredPatches.length, 1);
    assert.ok(expiredPatches[0].includes('org-overdue-trial'));
    assert.ok(auditActions.includes('BILLING_TRIAL_EXPIRED'));
    assert.ok(emailsSent.some((e) => e.to === 'trial@example.com' && /free trial has ended/i.test(e.subject)));
    assert.ok(emailsSent.some((e) => e.to === 'billing@example.com' && /Final reminder/i.test(e.subject)));
    assert.ok(!emailsSent.some((e) => e.to === 'already@example.com'));
  } finally {
    global.fetch = origFetch;
    if (prevCron === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = prevCron;
    if (prevResend === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = prevResend;
    if (prevSupaUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = prevSupaUrl;
    if (prevSupaKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = prevSupaKey;
  }
});

test('Task 6: validate-certificate enforces upload tier gates, multi-entity lock, and fail-closed certificate quota', async () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';

  const origFetch = global.fetch;
  let mockPlanTier = 'starter';
  let mockSubStatus = 'active';
  let mockOrgLocked = false;
  let countMode = 'unavailable';

  const makeRoute = () =>
    loadTsModule('app/api/ecm/validate-certificate/route.ts', {
      'next/server': nextServerMock,
      '@/lib/ecm/ecmOrigin': { isTrustedRequestOrigin: () => true },
      '@/lib/ecm/ecmServerAuth': {
        getClientIp: () => '127.0.0.1',
        checkRateLimitDistributed: async () => ({ allowed: true }),
        getSessionFromRequest: () => ({ email: 'owner@example.com', iat: 1 }),
      },
      '@/lib/ecm/ecmRedisCache': {
        invalidateWorkspaceLoadCacheNow: async () => {},
        redisGetJson: async () => null,
        scheduleRedisSetJson: () => {},
      },
      '@/lib/ecm/ecmBrandingPatch': {
        atomicPatchOrgBranding: async () => ({ ok: true }),
      },
      '@/lib/ecm/ecmAuditLog': {
        writeAuditEvent: async () => true,
        writeAuditEvents: async () => true,
      },
      '@/lib/ecm/ecmServerOrg': {
        fetchOrgTeamMembers: async () => [],
        getOrgComplianceReplyTo: (o) => o?.reply_to_email || 'owner@example.com',
        getOrgOwnerEmail: (o) => o?.reply_to_email || 'owner@example.com',
        invalidateOrgContextCache: async () => {},
        invalidateOrgContextByOrgId: async () => {},
        listChildEntitiesForOwner: async () => [],
        requireUnlockedOrg: () =>
          mockOrgLocked
            ? nextServerMock.NextResponse.json(
                { ok: false, code: 'subscription_required', error: 'Workspace locked.' },
                { status: 402 }
              )
            : null,
        resolveRequestedOrgContext: async () => ({
          org: {
            id: '11111111-1111-1111-1111-111111111111',
            owner_user_id: 'owner-uid-1',
            reply_to_email: 'owner@example.com',
            company_name: 'Quota Co',
            plan_tier: mockPlanTier,
            subscription_status: mockSubStatus,
            branding: {},
          },
          role: 'owner',
          isOrgOwner: true,
          memberEmail: 'owner@example.com',
          memberName: 'Owner',
          perms: {
            canManageCustomers: true,
            canDeleteCustomers: true,
            canSendEmails: true,
            canReviewCerts: true,
            canExportAudit: true,
            canManageTeam: true,
          },
        }),
      },
      '@/lib/ecm/ecmAiScanner': {
        checkAndConsumeMonthlyAiScan: async () => ({ allowed: true, used: 0, limit: 100 }),
        extractTextWithAzureDocumentIntelligence: async () => null,
        getMonthlyAiScanLimit: () => 100,
        resolveAiVisionKeys: () => ({}),
        scanCertificateWithAi: async () => ({ ok: false, status: 500, error: 'unused' }),
      },
    });

  const post = (route, payload) =>
    route.POST(
      new Request('http://localhost:3000/api/ecm/validate-certificate/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
    );

  try {
    const route = makeRoute();
    global.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/storage/v1/object/upload/sign/')) {
        return new Response(JSON.stringify({ signedURL: '/object/upload/sign/ok' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (u.includes('/rest/v1/ecm_customers?') && u.includes('select=id') && !u.includes('upload_token')) {
        if (countMode === 'unavailable') {
          return new Response('{}', { status: 503 });
        }
        if (countMode === 'at_cap') {
          return new Response(JSON.stringify([{ id: 'c1' }]), {
            status: 206,
            headers: { 'content-type': 'application/json', 'content-range': '0-0/100' },
          });
        }
      }
      return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
    };

    // 1. Starter plan blocks pdf_import (402) and org_logo (403)
    mockPlanTier = 'starter';
    mockOrgLocked = false;
    const starterPdfRes = await post(route, {
      action: 'create_storage_upload_url',
      upload_purpose: 'pdf_import',
      file_name: 'bulk.pdf',
      mime_type: 'application/pdf',
      file_size_bytes: 1024,
    });
    assert.equal(starterPdfRes.status, 402);
    assert.equal((await starterPdfRes.json()).code, 'bulk_import_requires_growth');

    const starterLogoRes = await post(route, {
      action: 'create_storage_upload_url',
      upload_purpose: 'org_logo',
      file_name: 'logo.png',
      mime_type: 'image/png',
      file_size_bytes: 1024,
    });
    assert.equal(starterLogoRes.status, 403);

    // 2. Growth plan unlocks both pdf_import and org_logo
    mockPlanTier = 'growth';
    const growthPdfRes = await post(route, {
      action: 'create_storage_upload_url',
      upload_purpose: 'pdf_import',
      file_name: 'bulk.pdf',
      mime_type: 'application/pdf',
      file_size_bytes: 1024,
    });
    assert.equal(growthPdfRes.status, 200);
    assert.equal((await growthPdfRes.json()).ok, true);

    const growthLogoRes = await post(route, {
      action: 'create_storage_upload_url',
      upload_purpose: 'org_logo',
      file_name: 'logo.png',
      mime_type: 'image/png',
      file_size_bytes: 1024,
    });
    assert.equal(growthLogoRes.status, 200);
    assert.equal((await growthLogoRes.json()).ok, true);

    // 3. Locked Firm workspace cannot create or delete child entities (402)
    mockPlanTier = 'firm';
    mockSubStatus = 'expired';
    mockOrgLocked = true;
    const createEntityRes = await post(route, {
      action: 'create_child_entity',
      company_name: 'Client Sub LLC',
    });
    assert.equal(createEntityRes.status, 402);
    assert.equal((await createEntityRes.json()).code, 'subscription_required');

    const deleteEntityRes = await post(route, {
      action: 'delete_child_entity',
      target_org_id: '22222222-2222-2222-2222-222222222222',
    });
    assert.equal(deleteEntityRes.status, 402);
    assert.equal((await deleteEntityRes.json()).code, 'subscription_required');

    // 4. sync_workspace_save fails closed (503) when quota count fails, and blocks at cap (403) via Content-Range
    mockPlanTier = 'starter';
    mockSubStatus = 'active';
    mockOrgLocked = false;
    const newCustomerPayload = {
      action: 'sync_workspace_save',
      workspace_json: {
        customers: [
          {
            companyName: 'New Buyer LLC',
            contactEmail: 'ap@newbuyer.com',
            stateCode: 'CA',
            exemptionType: 'resale',
            expectedForm: 'CDTFA-230',
            uploadToken: 'tok-brand-new-101',
            status: 'missing',
          },
        ],
      },
    };

    countMode = 'unavailable';
    const failClosedRes = await post(route, newCustomerPayload);
    assert.equal(failClosedRes.status, 503);
    assert.equal((await failClosedRes.json()).code, 'quota_check_unavailable');

    countMode = 'at_cap';
    const atCapRes = await post(route, newCustomerPayload);
    assert.equal(atCapRes.status, 403);
    assert.equal((await atCapRes.json()).code, 'plan_limit_reached');
  } finally {
    global.fetch = origFetch;
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test('Task 6: accept_invite blocks locked workspaces (402) and post-downgrade seat cap overflow (403)', async () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';

  const origFetch = global.fetch;
  let mockLocked = true;
  let mockTeamMembers = [];

  const authRoute = loadTsModule('app/api/ecm/auth/route.ts', {
    'next/server': nextServerMock,
    '@/lib/ecm/ecmOrigin': { isTrustedRequestOrigin: () => true },
    '@/lib/ecm/ecmServerAuth': {
      applyClearSessionCookies: () => {},
      applySessionCookies: () => {},
      checkRateLimitDistributed: async () => ({ allowed: true, retryAfterSec: 0 }),
      escapeLikePattern: (s) => s,
      getClientIp: () => '127.0.0.1',
      getSessionFromRequest: () => null,
      hashPassword: () => 'hash',
      hashResetCode: () => 'rhash',
      verifyPassword: () => false,
      verifyResetCode: () => false,
    },
    '@/lib/ecm/ecmServerOrg': {
      fetchOrgTeamMembers: async () => mockTeamMembers,
      getOrgOwnerEmail: (o) => o?.reply_to_email || 'owner@example.com',
      hashInviteToken: () => 'ihash',
      invalidateOrgContextByOrgId: async () => {},
      invalidateOrgContextCache: async () => {},
      normalizeRole: (r) => r || 'operator',
      requireUnlockedOrg: () =>
        mockLocked
          ? nextServerMock.NextResponse.json(
              { ok: false, code: 'subscription_required', error: 'Workspace locked.' },
              { status: 402 }
            )
          : null,
      resolveMemberOrgContext: async () => null,
      resolveRequestedOrgContext: async () => null,
      verifyInviteToken: (_email, token, hash) => token === 'valid-token' && hash === 'valid-hash',
    },
    '@/lib/ecm/ecmBrandingPatch': {
      atomicPatchOrgBranding: async () => ({ ok: true }),
      cloneBrandingMap: () => ({}),
    },
    '@/lib/ecm/ecmAuditLog': {
      writeAuditEvent: async () => true,
    },
    '@/lib/ecm/ecmRedisCache': {
      invalidateWorkspaceLoadCacheNow: async () => {},
    },
  });

  const futureIso = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
  const makeInviteReq = () =>
    authRoute.POST(
      new Request('http://localhost:3000/api/ecm/auth/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'accept_invite',
          email: 'invitee@example.com',
          invite_token: 'valid-token',
          password: 'ValidPassword123!',
        }),
      })
    );

  try {
    global.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/rest/v1/ecm_team_members?')) {
        return new Response(
          JSON.stringify([
            {
              id: 'mem-inv-1',
              org_id: 'org-seat-1',
              name: 'Invitee',
              email: 'invitee@example.com',
              role: 'operator',
              status: 'invited',
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (u.includes('/rest/v1/ecm_organizations?id=eq.org-seat-1')) {
        return new Response(
          JSON.stringify([
            {
              id: 'org-seat-1',
              company_name: 'Starter Seat Co',
              reply_to_email: 'owner@example.com',
              plan_tier: 'starter',
              subscription_status: mockLocked ? 'expired' : 'active',
              branding: {
                _teamInvites: {
                  'invitee@example.com': { hash: 'valid-hash', expiresAt: futureIso },
                },
              },
            },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
    };

    // 1. Locked workspace blocks invite acceptance with 402
    mockLocked = true;
    const lockedRes = await makeInviteReq();
    assert.equal(lockedRes.status, 402);
    assert.equal((await lockedRes.json()).code, 'subscription_required');

    // 2. Unlocked Starter workspace with 2 active seats already used blocks 3rd invite with 403 seat_limit_reached
    mockLocked = false;
    mockTeamMembers = [
      { id: 'm1', email: 'owner@example.com', name: 'Owner', role: 'owner', status: 'active' },
      { id: 'm2', email: 'member2@example.com', name: 'Member 2', role: 'operator', status: 'active' },
      { id: 'mem-inv-1', email: 'invitee@example.com', name: 'Invitee', role: 'operator', status: 'invited' },
    ];
    const capRes = await makeInviteReq();
    assert.equal(capRes.status, 403);
    assert.equal((await capRes.json()).code, 'seat_limit_reached');
  } finally {
    global.fetch = origFetch;
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test('Task 7: billing-history enforces owner RBAC, merges local ledger statuses, bypasses cache on refresh=1, prevents invoice IDOR, and degrades gracefully on provider 500', async () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

  let mockRole = 'operator';
  let dodoShouldFail = false;
  let redisCachedValue = {
    ok: true,
    transactions: [{ paymentId: 'pay_stale_cache', status: 'succeeded', totalAmountCents: 100 }],
  };
  let redisGetCalls = 0;

  const billingHistoryRoute = loadTsModule(
    path.join(__dirname, '..', 'app/api/ecm/billing-history/route.ts'),
    {
      'next/server': {
        NextResponse: {
          json(body, init) {
            return new Response(JSON.stringify(body), {
              status: init?.status ?? 200,
              headers: {
                'content-type': 'application/json',
                ...(init?.headers || {}),
              },
            });
          },
        },
      },
      '@/lib/ecm/ecmServerAuth': {
        getSessionFromRequest: () => ({ userId: 'u-t7', email: 'owner@example.com', iat: Math.floor(Date.now() / 1000) }),
        getClientIp: () => '127.0.0.1',
        checkRateLimitDistributed: async () => ({ allowed: true, retryAfterSec: 0 }),
      },
      '@/lib/ecm/ecmServerOrg': {
        getSupabaseServiceConfig: () => ({
          supabaseUrl: 'http://localhost:54321',
          headers: { apikey: 'test-key', Authorization: 'Bearer test-key' },
        }),
        getOrgOwnerEmail: () => 'owner@example.com',
        resolveMemberOrgContext: async () => ({
          role: mockRole,
          isOrgOwner: mockRole === 'owner',
          org: {
            id: 'org-t7',
            company_name: 'Ledger Test LLC',
            reply_to_email: 'owner@example.com',
            plan_tier: 'growth',
            subscription_status: 'active',
          },
        }),
      },
      '@/lib/ecm/ecmRedisCache': {
        redisGetJson: async () => {
          redisGetCalls += 1;
          return redisCachedValue;
        },
        scheduleRedisSetJson: () => {},
      },
      '@/lib/billing/dodoClient': {
        extractDodoError: (err) => ({ message: String(err?.message || err || 'Dodo error'), status: 503 }),
        getDodoClient: () => ({
          ok: true,
          client: {
            payments: {
              list: async () => {
                if (dodoShouldFail) throw new Error('Dodo upstream 503');
                return {
                  items: [
                    {
                      payment_id: 'pay_live_1',
                      subscription_id: 'sub_t7',
                      customer: { customer_id: 'cus_t7', email: 'owner@example.com' },
                      status: 'succeeded',
                      total_amount: 7900,
                      tax: 700,
                      currency: 'USD',
                      created_at: '2026-04-01T12:00:00.000Z',
                      payment_method: 'card',
                      card_network: 'visa',
                      card_last_four: '4242',
                      invoice_id: 'INV-1001',
                    },
                  ],
                };
              },
              retrieve: async (paymentId) => {
                if (paymentId === 'pay_other_org') {
                  return {
                    payment_id: 'pay_other_org',
                    subscription_id: 'sub_other',
                    customer: { customer_id: 'cus_other' },
                    status: 'succeeded',
                  };
                }
                return {
                  payment_id: paymentId,
                  subscription_id: 'sub_t7',
                  customer: { customer_id: 'cus_t7' },
                  status: 'succeeded',
                };
              },
            },
            subscriptions: {
              retrieve: async () => {
                if (dodoShouldFail) throw new Error('Dodo upstream 503');
                return {
                  subscription_id: 'sub_t7',
                  status: 'active',
                  next_billing_date: '2026-05-01T12:00:00.000Z',
                  recurring_pre_tax_amount: 7900,
                  currency: 'USD',
                };
              },
            },
          },
        }),
      },
    }
  );

  const origFetch = global.fetch;
  global.fetch = async (url) => {
    const u = String(url);
    if (u.includes('/rest/v1/ecm_organizations?id=eq.org-t7')) {
      return new Response(
        JSON.stringify([
          {
            dodo_customer_id: 'cus_t7',
            dodo_subscription_id: 'sub_t7',
            subscription_status: 'active',
            plan_tier: 'growth',
            billing_interval: 'monthly',
            current_period_end: '2026-05-01T12:00:00.000Z',
          },
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (u.includes('/rest/v1/ecm_billing_payments?') && u.includes('dodo_payment_id=eq.pay_other_org')) {
      return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (u.includes('/rest/v1/ecm_billing_payments?org_id=eq.org-t7')) {
      return new Response(
        JSON.stringify([
          {
            dodo_payment_id: 'pay_live_1',
            dodo_subscription_id: 'sub_t7',
            status: 'partially_refunded',
            subtotal_cents: 7200,
            tax_cents: 700,
            total_cents: 7900,
            currency: 'USD',
            refunded_cents: 1500,
            dispute_status: null,
            hosted_invoice_url: 'http://localhost:3000/inv/1001',
            invoice_pdf_url: null,
            raw_event_type: 'refund.succeeded',
            paid_at: '2026-04-01T12:00:00.000Z',
            created_at: '2026-04-01T12:00:00.000Z',
          },
          {
            dodo_payment_id: 'pay_disputed_2',
            dodo_subscription_id: 'sub_t7',
            status: 'disputed',
            subtotal_cents: 7900,
            tax_cents: 0,
            total_cents: 7900,
            currency: 'USD',
            refunded_cents: 0,
            dispute_status: 'open',
            hosted_invoice_url: null,
            invoice_pdf_url: null,
            raw_event_type: 'dispute.opened',
            paid_at: '2026-03-01T12:00:00.000Z',
            created_at: '2026-03-01T12:00:00.000Z',
          },
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
  };

  try {
    // 1. Non-owner is blocked with 403 + Cache-Control: private, no-store
    mockRole = 'operator';
    const nonOwnerRes = await billingHistoryRoute.GET(
      new Request('http://localhost:3000/api/ecm/billing-history/?org_id=org-t7')
    );
    assert.equal(nonOwnerRes.status, 403);
    assert.equal(nonOwnerRes.headers.get('cache-control'), 'private, no-store');

    // 2. Owner cross-org invoice download IDOR is blocked with 403
    mockRole = 'owner';
    const idorRes = await billingHistoryRoute.GET(
      new Request('http://localhost:3000/api/ecm/billing-history/?org_id=org-t7&download_invoice=pay_other_org')
    );
    assert.equal(idorRes.status, 403);

    // 3. ?refresh=1 bypasses Redis cache and merges live Dodo + local ledger statuses
    redisGetCalls = 0;
    dodoShouldFail = false;
    const mergedRes = await billingHistoryRoute.GET(
      new Request('http://localhost:3000/api/ecm/billing-history/?org_id=org-t7&refresh=1')
    );
    assert.equal(mergedRes.status, 200);
    assert.equal(mergedRes.headers.get('cache-control'), 'private, no-store');
    assert.equal(redisGetCalls, 0);
    const mergedBody = await mergedRes.json();
    assert.equal(mergedBody.ok, true);
    assert.equal(Boolean(mergedBody.degraded), false);
    assert.equal(mergedBody.transactions.length, 2);
    const partialTx = mergedBody.transactions.find((t) => t.paymentId === 'pay_live_1');
    const disputedTx = mergedBody.transactions.find((t) => t.paymentId === 'pay_disputed_2');
    assert.equal(partialTx.status, 'partially_refunded');
    assert.equal(partialTx.subtotalCents, 7200);
    assert.equal(partialTx.taxCents, 700);
    assert.equal(partialTx.refundedCents, 1500);
    assert.equal(disputedTx.status, 'disputed');
    assert.equal(disputedTx.disputeStatus, 'open');
    assert.equal(mergedBody.summary.partiallyRefundedCount, 1);
    assert.equal(mergedBody.summary.disputedCount, 1);

    // 4. Provider 503 degrades gracefully (200, degraded: true) serving local ledger rows
    redisCachedValue = null;
    dodoShouldFail = true;
    const degradedRes = await billingHistoryRoute.GET(
      new Request('http://localhost:3000/api/ecm/billing-history/?org_id=org-t7&refresh=1')
    );
    assert.equal(degradedRes.status, 200);
    const degradedBody = await degradedRes.json();
    assert.equal(degradedBody.ok, true);
    assert.equal(degradedBody.degraded, true);
    assert.equal(degradedBody.transactions.length, 2);
  } finally {
    global.fetch = origFetch;
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test('Task 8: safeLog redacts secrets and email PII while stripping SDK headers', () => {
  const safeLog = loadTsModule(path.join(__dirname, '..', 'lib/shared/safeLog.ts'));

  const redacted = safeLog.sanitizeLogString(
    'Auth failed for owner@example.com with Bearer secret_abc123 dodo_live_99887766 whsec_mysecret123 re_resendkey99'
  );
  assert.equal(redacted.includes('owner@example.com'), false);
  assert.equal(redacted.includes('secret_abc123'), false);
  assert.equal(redacted.includes('dodo_live_99887766'), false);
  assert.equal(redacted.includes('whsec_mysecret123'), false);
  assert.equal(redacted.includes('re_resendkey99'), false);
  assert.equal(redacted.includes('o***@example.com'), true);
  assert.equal(redacted.includes('Bearer [REDACTED]'), true);

  const safeErr = safeLog.sanitizeErrorForLog({
    name: 'APIError',
    status: 502,
    code: 'upstream_error',
    message: 'Upstream failed for billing@acme.com with dodo_test_12345678',
    config: { headers: { Authorization: 'Bearer super-secret-token' } },
  });
  assert.equal(safeErr.status, 502);
  assert.equal(safeErr.code, 'upstream_error');
  assert.equal(JSON.stringify(safeErr).includes('super-secret-token'), false);
  assert.equal(JSON.stringify(safeErr).includes('dodo_test_12345678'), false);
  assert.equal(safeErr.message.includes('b***@acme.com'), true);
});

test('Task 8: reconcileDodoSubscriptions fixes drifted billing state, skips recent webhooks, releases stale locks, and runs via cron ?reconcileOnly=1', async () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevCron = process.env.CRON_SECRET;
  const prevResend = process.env.RESEND_API_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
  process.env.CRON_SECRET = 'test-cron-secret';
  delete process.env.RESEND_API_KEY;

  const patchedOrgs = [];
  const releasedLocks = [];
  const auditWrites = [];
  const invalidatedIds = [];

  const dodoReconcile = loadTsModule(
    path.join(__dirname, '..', 'lib/billing/dodoReconcile.ts'),
    {
      '@/lib/billing/dodoClient': {
        getDodoClient: () => ({
          ok: true,
          environment: 'test_mode',
          client: {
            subscriptions: {
              retrieve: async (subId) => {
                if (subId === 'sub_drifted') {
                  return {
                    subscription_id: 'sub_drifted',
                    status: 'active',
                    product_id: 'pdt_growth_live_m',
                    next_billing_date: '2026-06-01T00:00:00.000Z',
                    cancel_at_next_billing_date: false,
                  };
                }
                return {
                  subscription_id: subId,
                  status: 'active',
                  product_id: 'pdt_starter_live_m',
                  next_billing_date: '2026-06-01T00:00:00.000Z',
                  cancel_at_next_billing_date: false,
                };
              },
            },
          },
        }),
      },
      '@/lib/ecm/ecmDodoPlans': {
        resolvePlanFromDodoProductId: (pid) => {
          if (pid === 'pdt_growth_live_m') return { planTier: 'growth', billingInterval: 'monthly' };
          if (pid === 'pdt_starter_live_m') return { planTier: 'starter', billingInterval: 'monthly' };
          return null;
        },
      },
      '@/lib/ecm/ecmAuditLog': {
        writeAuditEvent: async (_cfg, ev) => {
          auditWrites.push(ev);
        },
      },
      '@/lib/ecm/ecmBrandingPatch': {
        atomicPatchOrgBranding: async ({ mutate }) => {
          mutate({});
          return { ok: true };
        },
      },
      '@/lib/ecm/ecmRedisCache': {
        invalidateWorkspaceLoadCacheNow: async (id) => {
          invalidatedIds.push(`ws:${id}`);
        },
      },
      '@/lib/ecm/ecmServerOrg': {
        invalidateOrgContextByOrgId: async (id) => {
          invalidatedIds.push(`org:${id}`);
        },
      },
    }
  );

  const nowMs = Date.parse('2026-05-01T12:00:00.000Z');
  const origFetch = global.fetch;
  global.fetch = async (url, init) => {
    const u = String(url);
    const method = (init?.method || 'GET').toUpperCase();
    if (u.includes('/rest/v1/ecm_webhook_events?status=eq.processing')) {
      return new Response(
        JSON.stringify([{ webhook_id: 'evt_stuck_1', event_type: 'subscription.active' }]),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (u.includes('/rest/v1/ecm_webhook_events?webhook_id=eq.evt_stuck_1') && method === 'PATCH') {
      releasedLocks.push(JSON.parse(String(init?.body || '{}')));
      return new Response(null, { status: 204 });
    }
    if (u.includes('/rest/v1/ecm_organizations?id=eq.org-drifted') && method === 'PATCH') {
      patchedOrgs.push({ url: u, body: JSON.parse(String(init?.body || '{}')) });
      return new Response(null, { status: 204 });
    }
    return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
  };

  try {
    const summary = await dodoReconcile.reconcileDodoSubscriptions({
      supabaseUrl: 'http://localhost:54321',
      serviceKey: 'test-service-role-key',
      nowMs,
      orgs: [
        {
          id: 'org-drifted',
          company_name: 'Drifted Co',
          plan_tier: 'starter',
          billing_interval: 'monthly',
          subscription_status: 'on_hold',
          on_hold_since: '2026-04-20T00:00:00.000Z',
          dodo_subscription_id: 'sub_drifted',
          current_period_end: '2026-05-01T00:00:00.000Z',
          last_billing_event_at: '2026-04-20T00:00:00.000Z',
        },
        {
          id: 'org-recent-webhook',
          company_name: 'Recent Webhook Co',
          plan_tier: 'starter',
          billing_interval: 'monthly',
          subscription_status: 'on_hold',
          dodo_subscription_id: 'sub_drifted',
          last_billing_event_at: new Date(nowMs - 60_000).toISOString(),
        },
        {
          id: 'org-in-sync',
          company_name: 'In Sync Co',
          plan_tier: 'starter',
          billing_interval: 'monthly',
          subscription_status: 'active',
          dodo_subscription_id: 'sub_synced',
          current_period_end: '2026-06-01T00:00:00.000Z',
          cancel_at_period_end: false,
          last_billing_event_at: '2026-04-01T00:00:00.000Z',
        },
      ],
    });

    assert.equal(summary.ok, true);
    assert.equal(summary.staleWebhooksReleased, 1);
    assert.equal(releasedLocks[0].status, 'failed');
    assert.equal(summary.skippedRecentWebhook, 1);
    assert.equal(summary.checked, 2);
    assert.equal(summary.drifted, 1);
    assert.equal(summary.updated, 1);
    assert.equal(patchedOrgs.length, 1);
    assert.equal(patchedOrgs[0].body.subscription_status, 'active');
    assert.equal(patchedOrgs[0].body.plan_tier, 'growth');
    assert.equal(patchedOrgs[0].body.on_hold_since, null);
    assert.equal(auditWrites.length, 1);
    assert.equal(auditWrites[0].action, 'BILLING_RECONCILED');
    assert.equal(invalidatedIds.includes('org:org-drifted'), true);
    assert.equal(invalidatedIds.includes('ws:org-drifted'), true);

    // Also verify cron-renewals GET ?reconcileOnly=1 works without RESEND_API_KEY
    const cronRoute = loadTsModule(
      path.join(__dirname, '..', 'app/api/ecm/cron-renewals/route.ts'),
      {
        'next/server': {
          NextResponse: {
            json(body, init) {
              return new Response(JSON.stringify(body), {
                status: init?.status ?? 200,
                headers: { 'content-type': 'application/json' },
              });
            },
          },
        },
        '@/lib/billing/dodoReconcile': {
          reconcileDodoSubscriptions: async () => ({
            ok: true,
            checked: 3,
            skippedRecentWebhook: 0,
            drifted: 0,
            updated: 0,
            errors: 0,
            staleWebhooksReleased: 0,
            driftItems: [],
          }),
        },
      }
    );
    const cronRes = await cronRoute.GET(
      new Request('http://localhost:3000/api/ecm/cron-renewals/?reconcileOnly=1', {
        headers: { authorization: 'Bearer test-cron-secret' },
      })
    );
    assert.equal(cronRes.status, 200);
    const cronBody = await cronRes.json();
    assert.equal(cronBody.ok, true);
    assert.equal(cronBody.reconcileOnly, true);
    assert.equal(cronBody.billingReconciliation.checked, 3);
  } finally {
    global.fetch = origFetch;
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
    if (prevCron === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = prevCron;
    if (prevResend === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = prevResend;
  }
});

test('Self-serve delete-workspace enforces origin, owner role, company-name confirmation, active subscription block, and full cleanup + non-PII log', async () => {
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://localhost:54321';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

  let mockTrusted = true;
  let mockSession = { email: 'owner@acme.com', iat: Math.floor(Date.now() / 1000) };
  let mockIsOwner = true;
  let mockRole = 'owner';
  let mockSubId = null;
  let mockSubStatus = 'cancelled';
  let mockCancelAtPeriodEnd = false;
  let clearedCookies = false;
  let deletedStoragePrefixes = null;
  let deletedOrg = false;
  let deletedAuthUser = false;
  let deletionLogBody = null;
  const invalidatedEmails = [];

  const route = loadTsModule('app/api/ecm/delete-workspace/route.ts', {
    'next/server': {
      NextResponse: {
        json(body, init) {
          const headers = new Headers(init?.headers || {});
          headers.set('content-type', 'application/json');
          return new Response(JSON.stringify(body), {
            status: init?.status ?? 200,
            headers,
          });
        },
      },
    },
    '@/lib/ecm/ecmOrigin': { isTrustedRequestOrigin: () => mockTrusted },
    '@/lib/ecm/ecmServerAuth': {
      applyClearSessionCookies: () => {
        clearedCookies = true;
      },
      checkRateLimitDistributed: async () => ({ allowed: true, retryAfterSec: 0 }),
      getClientIp: () => '127.0.0.1',
      getSessionFromRequest: () => mockSession,
    },
    '@/lib/ecm/ecmServerOrg': {
      getOrgOwnerEmail: (o) => o?.reply_to_email || 'owner@acme.com',
      getSupabaseServiceConfig: () => ({
        supabaseUrl: 'http://localhost:54321',
        headers: { apikey: 'test-key', Authorization: 'Bearer test-key' },
        serviceKey: 'test-key',
      }),
      invalidateOrgContextCache: async (email) => {
        invalidatedEmails.push(email);
      },
      listChildEntitiesForOwner: async () => [],
      resolveMemberOrgContext: async () => ({
        org: { id: 'org-del-1', company_name: 'Acme Cloud LLC', reply_to_email: 'owner@acme.com' },
        role: mockRole,
        isOrgOwner: mockIsOwner,
      }),
    },
    '@/lib/ecm/ecmRedisCache': { invalidateWorkspaceLoadCacheNow: async () => {} },
    '@/lib/admin/founderUserGuards': {
      isFounderProtectedEmail: () => false,
      checkUserOrphanedForDeletion: async () => ({ ok: true, orphaned: true }),
    },
  });

  const post = (payload) =>
    route.POST(
      new Request('http://localhost:3000/api/ecm/delete-workspace/', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
    );

  const origFetch = global.fetch;
  global.fetch = async (url, init = {}) => {
    const u = String(url);
    const method = (init.method || 'GET').toUpperCase();
    if (u.includes('/rest/v1/ecm_organizations?id=eq.org-del-1') && method === 'GET') {
      return new Response(
        JSON.stringify([
          {
            id: 'org-del-1',
            owner_user_id: 'uid-owner-1',
            company_name: 'Acme Cloud LLC',
            reply_to_email: 'owner@acme.com',
            plan_tier: 'starter',
            subscription_status: mockSubStatus,
            dodo_subscription_id: mockSubId,
            cancel_at_period_end: mockCancelAtPeriodEnd,
            branding: { logoStoragePath: 'org-del-1/logo.png' },
          },
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (u.includes('/rest/v1/ecm_customers?org_id=eq.org-del-1')) {
      return new Response(
        JSON.stringify([{ id: 'cust-1', upload_token: 'tok-del-1' }]),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (u.includes('/rest/v1/ecm_certificates?org_id=eq.org-del-1')) {
      return new Response(
        JSON.stringify([{ id: 'cert-1', file_path: 'org-del-1/cert-1.pdf' }]),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (u.includes('/rest/v1/ecm_team_members?org_id=eq.org-del-1')) {
      return new Response(
        JSON.stringify([{ email: 'teammate@acme.com' }]),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }
    if (u.includes('/storage/v1/object/ecm-certificates') && method === 'DELETE') {
      deletedStoragePrefixes = JSON.parse(String(init.body || '{}')).prefixes;
      return new Response('{}', { status: 200 });
    }
    if (u.includes('/rest/v1/ecm_organizations?id=eq.org-del-1') && method === 'DELETE') {
      deletedOrg = true;
      return new Response(null, { status: 204 });
    }
    if (u.includes('/auth/v1/admin/users/uid-owner-1') && method === 'DELETE') {
      deletedAuthUser = true;
      return new Response(null, { status: 204 });
    }
    if (u.includes('/rest/v1/ecm_workspace_deletion_logs') && method === 'POST') {
      deletionLogBody = JSON.parse(String(init.body || '{}'));
      return new Response(null, { status: 201 });
    }
    return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
  };

  try {
    // 1. Cross-origin blocked (403)
    mockTrusted = false;
    assert.equal((await post({ confirmText: 'Acme Cloud LLC' })).status, 403);
    mockTrusted = true;

    // 2. Non-owner blocked (403)
    mockIsOwner = false;
    mockRole = 'operator';
    assert.equal((await post({ confirmText: 'Acme Cloud LLC' })).status, 403);
    mockIsOwner = true;
    mockRole = 'owner';

    // 3. Wrong confirmation text blocked (400)
    const badConfirm = await post({ confirmText: 'Wrong Name' });
    assert.equal(badConfirm.status, 400);
    assert.equal((await badConfirm.json()).code, 'confirm_mismatch');

    // 4. Active auto-renewing subscription blocked (409)
    mockSubId = 'sub_live_active';
    mockSubStatus = 'active';
    mockCancelAtPeriodEnd = false;
    const activeSubRes = await post({ confirmText: 'Acme Cloud LLC' });
    assert.equal(activeSubRes.status, 409);
    assert.equal((await activeSubRes.json()).code, 'active_subscription');

    // 5. Cancelled subscription + exact name succeeds, purges storage, deletes org + auth user, logs non-PII record, clears cookies
    mockSubStatus = 'cancelled';
    const okRes = await post({ confirmText: 'acme cloud llc', deleteAuthUser: true });
    assert.equal(okRes.status, 200);
    const okBody = await okRes.json();
    assert.equal(okBody.ok, true);
    assert.equal(okBody.customersRemoved, 1);
    assert.equal(okBody.certificatesRemoved, 1);
    assert.equal(okBody.authUserDeleted, true);
    assert.deepEqual(deletedStoragePrefixes.sort(), ['org-del-1/cert-1.pdf', 'org-del-1/logo.png']);
    assert.equal(deletedOrg, true);
    assert.equal(deletedAuthUser, true);
    assert.equal(clearedCookies, true);
    assert.ok(invalidatedEmails.includes('teammate@acme.com'));
    assert.equal(deletionLogBody.deleted_org_id, 'org-del-1');
    assert.equal(deletionLogBody.deletion_source, 'self_serve');
    assert.equal(deletionLogBody.customers_removed, 1);
    assert.equal(deletionLogBody.certificates_removed, 1);
    assert.equal(deletionLogBody.auth_user_deleted, true);

    // 6. Verify SQL migration contains RLS and revokes
    const migrationSql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/20261226000200_ecm_workspace_deletion_log.sql'),
      'utf8'
    );
    assert.match(migrationSql, /ecm_workspace_deletion_logs/);
    assert.match(migrationSql, /enable row level security/);
    assert.match(migrationSql, /revoke all on public\.ecm_workspace_deletion_logs from anon, authenticated/);
  } finally {
    global.fetch = origFetch;
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL; else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY; else process.env.SUPABASE_SERVICE_ROLE_KEY = prevKey;
  }
});

test('managed intake fixes: ticket email ownership, entropy, test_mode product isolation, product-first routing, dedupe, and DB retry', async () => {
  const crypto = require('node:crypto');
  const savedKeys = [
    'DODO_PAYMENTS_API_KEY',
    'DODO_API_KEY',
    'DODO_PAYMENTS_ENVIRONMENT',
    'DODO_PAYMENTS_WEBHOOK_KEY',
    'DODO_WEBHOOK_SECRET',
    'DODO_PRODUCT_MANAGED_SCAN',
    'DODO_PRODUCT_MANAGED_MONTHLY',
    'DODO_PRODUCT_STARTER_MONTHLY',
  ];
  const savedEnv = Object.fromEntries(savedKeys.map((k) => [k, process.env[k]]));
  const origFetch = global.fetch;

  try {
    for (const k of savedKeys) delete process.env[k];

    // 1. ecmDodoPlans never falls back to live IDs in test_mode
    process.env.DODO_PAYMENTS_ENVIRONMENT = 'test_mode';
    process.env.DODO_PAYMENTS_API_KEY = 'dodo_test_example';
    const plans = loadTsModule('lib/ecm/ecmDodoPlans.ts');
    assert.equal(plans.resolveManagedDodoProductId('scan'), null);
    assert.equal(plans.resolveManagedDodoProductId('managed'), null);
    assert.equal(plans.resolveManagedServiceFromDodoProductId('pdt_0NuqNcFnxb7lyyVYsZZqv'), null);

    // Explicit test product IDs work in test_mode
    process.env.DODO_PRODUCT_MANAGED_SCAN = 'pdt_test_scan_001';
    process.env.DODO_PRODUCT_MANAGED_MONTHLY = 'pdt_test_managed_001';
    process.env.DODO_PRODUCT_STARTER_MONTHLY = 'pdt_test_starter_001';
    assert.equal(plans.resolveManagedDodoProductId('scan'), 'pdt_test_scan_001');
    assert.equal(plans.resolveManagedServiceFromDodoProductId('pdt_test_scan_001').key, 'scan');

    // 2. Checkout rejects mismatched ticket email with 403 before calling Dodo and returns 503 when test_mode IDs unset
    let sessionCreated = 0;
    const savedThreads = [];
    const checkoutRoute = loadTsModule('app/api/managed-intake/checkout/route.ts', {
      'next/server': nextServerMock,
      '@/lib/ecm/ecmOrigin': { isTrustedRequestOrigin: () => true },
      '@/lib/ecm/ecmServerAuth': {
        checkRateLimitDistributed: async () => ({ allowed: true }),
        getClientIp: () => '127.0.0.1',
      },
      '@/lib/billing/dodoClient': {
        extractDodoError: (_e, fallback) => ({ message: fallback }),
        getDodoClient: () => ({
          ok: true,
          environment: 'test_mode',
          apiKey: 'dodo_test_example',
          client: {
            checkoutSessions: {
              create: async () => {
                sessionCreated++;
                return { checkout_url: 'https://checkout.dodopayments.com/s/test', session_id: 'sess_1' };
              },
            },
          },
        }),
      },
      '@/lib/ecm/ecmSupportStore': {
        findSupportThreadByTicketId: async (tid) =>
          tid === 'MGD-VICTIM12'
            ? {
                ok: true,
                thread: {
                  ticketId: 'MGD-VICTIM12',
                  userEmail: 'victim@example.com',
                  userName: 'Victim',
                  companyName: 'Victim Co',
                  subject: 'Managed Service: Audit-Risk Scan',
                  messages: [],
                  unreadByAdmin: 1,
                },
              }
            : { ok: false },
        upsertSupportThreadToTable: async (arg) => {
          savedThreads.push(arg);
          return { ok: true };
        },
      },
    });

    // Unset test product ID -> 503 (never uses live fallback)
    delete process.env.DODO_PRODUCT_MANAGED_SCAN;
    const unconfiguredRes = await checkoutRoute.POST(
      new Request('https://saastaxcalc.com/api/managed-intake/checkout/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service: 'scan',
          name: 'Alice',
          email: 'alice@example.com',
          company: 'Acme',
        }),
      })
    );
    assert.equal(unconfiguredRes.status, 503);
    assert.equal(sessionCreated, 0);

    // Restore test product ID -> mismatched ticket email returns 403 before session creation
    process.env.DODO_PRODUCT_MANAGED_SCAN = 'pdt_test_scan_001';
    const mismatchRes = await checkoutRoute.POST(
      new Request('https://saastaxcalc.com/api/managed-intake/checkout/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service: 'scan',
          name: 'Mallory',
          email: 'mallory@example.com',
          company: 'Evil Inc',
          ticketId: 'MGD-VICTIM12',
        }),
      })
    );
    assert.equal(mismatchRes.status, 403);
    assert.equal(sessionCreated, 0);
    assert.equal(savedThreads.length, 0);

    // Missing ticketId mints 8-hex MGD-XXXXXXXX ID
    const freshRes = await checkoutRoute.POST(
      new Request('https://saastaxcalc.com/api/managed-intake/checkout/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service: 'scan',
          name: 'Alice',
          email: 'alice@example.com',
          company: 'Acme',
        }),
      })
    );
    assert.equal(freshRes.status, 200);
    const freshJson = await freshRes.json();
    assert.match(freshJson.ticketId, /^MGD-[0-9A-F]{8}$/);
    assert.equal(sessionCreated, 1);

    // 3. Webhook tests: mismatch isolation, upgrade/renewal alerts, product-first routing, DB failure returns 500
    const secret = Buffer.from('managed intake webhook secret');
    process.env.DODO_WEBHOOK_SECRET = `whsec_${secret.toString('base64')}`;

    const signReq = (id, payload) => {
      const body = JSON.stringify(payload);
      const ts = String(Math.floor(Date.now() / 1000));
      const sig = crypto.createHmac('sha256', secret).update(`${id}.${ts}.${body}`).digest('base64');
      return new Request('https://saastaxcalc.com/api/ecm/dodo-webhook', {
        method: 'POST',
        headers: {
          'webhook-id': id,
          'webhook-timestamp': ts,
          'webhook-signature': `v1,${sig}`,
        },
        body,
      });
    };

    let currentThread = null;
    let upsertResult = { ok: true };
    const upserted = [];
    const founderEmails = [];
    const customerEmails = [];
    const finalizedStatuses = [];

    const webhookRoute = loadTsModule('app/api/ecm/dodo-webhook/route.ts', {
      'next/server': nextServerMock,
      '@/lib/ecm/ecmServerOrg': {
        getSupabaseServiceConfig: () => ({
          supabaseUrl: 'https://example.supabase.co',
          headers: {},
          serviceKey: 'test',
        }),
      },
      '@/lib/ecm/ecmRedisCache': { invalidateWorkspaceLoadCacheNow: async () => {} },
      '@/lib/ecm/ecmSupportStore': {
        PUBLIC_CONTACT_ORG_ID: '__public__',
        findSupportThreadByTicketId: async (tid) =>
          currentThread && currentThread.ticketId === tid
            ? { ok: true, thread: currentThread }
            : { ok: false },
        upsertSupportThreadToTable: async (arg) => {
          upserted.push(arg);
          return upsertResult;
        },
      },
      '@/lib/ecm/ecmSupportEmail': {
        notifyManagedPaymentFounderEmail: async (arg) => {
          founderEmails.push(arg);
          return true;
        },
        sendManagedPaymentConfirmedCustomerEmail: async (arg) => {
          customerEmails.push(arg);
          return true;
        },
      },
    });

    global.fetch = async (url, init = {}) => {
      const u = String(url);
      if (u.includes('ecm_webhook_events')) {
        if (init.method === 'PATCH' && init.body) {
          finalizedStatuses.push(JSON.parse(init.body).status);
        }
        return new Response('[]', { status: 200 });
      }
      if (u.includes('ecm_organizations')) {
        return new Response('[]', { status: 200 });
      }
      return new Response('{}', { status: 200 });
    };

    // 3a. Mismatched metadata.ticket_id email must NOT overwrite victim ticket
    currentThread = {
      ticketId: 'MGD-VICTIM12',
      kind: 'ticket',
      topic: 'Managed Service: Audit-Risk Scan',
      subject: 'Managed Service: Audit-Risk Scan',
      priority: 'high',
      orgId: '__public__',
      companyName: 'Victim Co',
      userEmail: 'victim@example.com',
      userName: 'Victim',
      mode: 'built_in',
      status: 'open',
      supportAgentName: 'SaaSTaxCalc Support',
      unreadByUser: 0,
      unreadByAdmin: 1,
      createdAt: '2026-12-01T00:00:00.000Z',
      updatedAt: '2026-12-01T00:00:00.000Z',
      messages: [],
    };
    const spoofRes = await webhookRoute.POST(
      signReq('evt_spoof_1', {
        type: 'payment.succeeded',
        data: {
          payment_id: 'pay_spoof_1',
          product_id: 'pdt_test_scan_001',
          total_amount: 29900,
          customer: { email: 'buyer@example.com', name: 'Buyer' },
          metadata: { ticket_id: 'MGD-VICTIM12', managed_service: 'scan' },
        },
      })
    );
    assert.equal(spoofRes.status, 200);
    const spoofJson = await spoofRes.json();
    assert.notEqual(spoofJson.ticket_id, 'MGD-VICTIM12');
    assert.match(spoofJson.ticket_id, /^MGD-[0-9A-F]{8}$/);
    assert.equal(upserted[0].thread.userEmail, 'buyer@example.com');
    assert.equal(customerEmails[0].toEmail, 'buyer@example.com');

    // 3b. Upgrade ($299 Scan already paid -> $399/mo subscription.active) MUST alert
    founderEmails.length = 0;
    customerEmails.length = 0;
    currentThread = {
      ...currentThread,
      ticketId: 'MGD-UPGRADE1',
      userEmail: 'buyer@example.com',
      messages: [
        {
          id: 'm1',
          sender: 'system',
          senderName: 'Billing System',
          text: 'Payment confirmed ($299) for Audit-Risk Scan (payment.succeeded). Payment ID: pay_scan_1. Webhook ID: evt_scan_1.',
          createdAt: '2026-12-01T00:00:00.000Z',
        },
      ],
    };
    const upgradeRes = await webhookRoute.POST(
      signReq('evt_upgrade_1', {
        type: 'subscription.active',
        data: {
          subscription_id: 'sub_mgd_1',
          product_id: 'pdt_test_managed_001',
          total_amount: 39900,
          customer: { email: 'buyer@example.com', name: 'Buyer' },
          metadata: { ticket_id: 'MGD-UPGRADE1', managed_service: 'managed' },
        },
      })
    );
    assert.equal(upgradeRes.status, 200);
    assert.equal(founderEmails.length, 1);
    assert.equal(customerEmails.length, 1);

    // 3c. Month 2 subscription.renewed with same subscription_id and new payment_id MUST alert
    founderEmails.length = 0;
    customerEmails.length = 0;
    currentThread = {
      ...currentThread,
      messages: [
        ...currentThread.messages,
        {
          id: 'm2',
          sender: 'system',
          senderName: 'Billing System',
          text: 'Payment confirmed ($399) for Managed Certificate Service (subscription.active). Subscription ID: sub_mgd_1. Webhook ID: evt_upgrade_1.',
          createdAt: '2026-12-02T00:00:00.000Z',
        },
      ],
    };
    const renewRes = await webhookRoute.POST(
      signReq('evt_renew_m2', {
        type: 'subscription.renewed',
        data: {
          payment_id: 'pay_renew_m2',
          subscription_id: 'sub_mgd_1',
          product_id: 'pdt_test_managed_001',
          total_amount: 39900,
          customer: { email: 'buyer@example.com', name: 'Buyer' },
          metadata: { ticket_id: 'MGD-UPGRADE1', managed_service: 'managed' },
        },
      })
    );
    assert.equal(renewRes.status, 200);
    assert.equal(founderEmails.length, 1);
    assert.equal(customerEmails.length, 1);

    // 3d. SaaS plan product cannot be hijacked into managed branch via metadata.managed_service
    upserted.length = 0;
    const hijackRes = await webhookRoute.POST(
      signReq('evt_hijack_1', {
        type: 'subscription.active',
        data: {
          subscription_id: 'sub_saas_1',
          product_id: 'pdt_test_starter_001',
          customer: { email: 'saas@example.com', name: 'SaaS User' },
          metadata: { managed_service: 'scan' },
        },
      })
    );
    assert.equal(hijackRes.status, 503); // Organization not found in SaaS branch
    assert.equal(upserted.length, 0);

    // 3e. Support thread persistence failure returns 500 and marks webhook failed (no emails sent)
    upsertResult = { ok: false };
    founderEmails.length = 0;
    customerEmails.length = 0;
    finalizedStatuses.length = 0;
    const failDbRes = await webhookRoute.POST(
      signReq('evt_dbfail_1', {
        type: 'payment.succeeded',
        data: {
          payment_id: 'pay_dbfail_1',
          product_id: 'pdt_test_scan_001',
          total_amount: 29900,
          customer: { email: 'buyer@example.com', name: 'Buyer' },
        },
      })
    );
    assert.equal(failDbRes.status, 500);
    assert.equal(finalizedStatuses[0], 'failed');
    assert.equal(founderEmails.length, 0);
    assert.equal(customerEmails.length, 0);
  } finally {
    global.fetch = origFetch;
    for (const [k, v] of Object.entries(savedEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});
