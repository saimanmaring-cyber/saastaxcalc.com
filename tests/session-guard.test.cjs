const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ts = require("typescript");

function loadSessionGuard(mockGlobals = {}) {
  const filePath = path.join(__dirname, "..", "lib", "ecm", "ecmSessionGuard.ts");
  const source = fs.readFileSync(filePath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  });

  const moduleObj = { exports: {} };
  const sandbox = {
    module: moduleObj,
    exports: moduleObj.exports,
    require: (id) => {
      if (id === "./ecmSession" || id === "@/lib/ecm/ecmSession") {
        return {
          clearWorkspaceCacheOnLogout: mockGlobals.clearWorkspaceCacheOnLogout || (() => {}),
          getActiveOrg: mockGlobals.getActiveOrg || (() => ({ id: "org_1", name: "Acme" })),
        };
      }
      return require(id);
    },
    console,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    AbortSignal,
    Date,
    ...mockGlobals,
  };

  vm.runInNewContext(outputText, sandbox, { filename: filePath });
  return moduleObj.exports;
}

async function runTests() {
  // 1. Cookie detection
  {
    const modWithCookie = loadSessionGuard({
      document: { cookie: "other=abc; ecm_auth_flag=1; theme=light" },
    });
    assert.equal(modWithCookie.hasClientAuthFlagCookie(), true, "Should detect ecm_auth_flag=1");

    const modCleared = loadSessionGuard({
      document: { cookie: "" },
    });
    assert.equal(modCleared.hasClientAuthFlagCookie(), false, "Should detect cleared cookies");

    const modWrongVal = loadSessionGuard({
      document: { cookie: "ecm_auth_flag=0" },
    });
    assert.equal(modWrongVal.hasClientAuthFlagCookie(), false, "Should reject non-1 flag value");
  }

  // 2. Redirect URL resolution
  {
    const appHostMod = loadSessionGuard({
      window: { location: { host: "app.saastaxcalc.com" } },
    });
    assert.equal(
      appHostMod.getLoginRedirectUrl("session_cleared"),
      "/login/?reason=session_cleared",
      "Should redirect to /login/ on app subdomain"
    );

    const mainHostMod = loadSessionGuard({
      window: { location: { host: "saastaxcalc.com" } },
    });
    assert.equal(
      mainHostMod.getLoginRedirectUrl("session_cleared"),
      "/exemptions/login/?reason=session_cleared",
      "Should redirect to /exemptions/login/ on main domain"
    );
  }

  // 3. Server session verification safety contract
  {
    const mod = loadSessionGuard({});

    const res401 = await mod.verifyServerSessionAlive(async () => ({
      status: 401,
      ok: false,
      json: async () => ({ ok: false, authenticated: false }),
    }));
    assert.equal(res401, "logged_out", "HTTP 401 must return logged_out");

    const resUnauth = await mod.verifyServerSessionAlive(async () => ({
      status: 200,
      ok: true,
      json: async () => ({ ok: true, authenticated: false, email: null }),
    }));
    assert.equal(resUnauth, "logged_out", "Explicit authenticated:false must return logged_out");

    const resAlive = await mod.verifyServerSessionAlive(async () => ({
      status: 200,
      ok: true,
      json: async () => ({ ok: true, authenticated: true, email: "user@example.com" }),
    }));
    assert.equal(resAlive, "alive", "Valid session must return alive");

    const res503 = await mod.verifyServerSessionAlive(async () => ({
      status: 503,
      ok: false,
      json: async () => ({ ok: false, authenticated: false, error: "Supabase unavailable" }),
    }));
    assert.equal(res503, "transient_error", "HTTP 503 must NEVER falsely log out users");

    const resOkFalse = await mod.verifyServerSessionAlive(async () => ({
      status: 200,
      ok: true,
      json: async () => ({ ok: false, authenticated: false }),
    }));
    assert.equal(resOkFalse, "transient_error", "ok:false response must NEVER falsely log out users");

    const resOffline = await mod.verifyServerSessionAlive(async () => {
      throw new Error("Network disconnected");
    });
    assert.equal(resOffline, "transient_error", "Network errors must NEVER falsely log out users");
  }

  console.log("PASS: All session guard tests passed (9 assertions).");
}

runTests().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
