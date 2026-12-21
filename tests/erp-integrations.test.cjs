const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function loadTsModule(relPath) {
  const fullPath = path.join(__dirname, "..", relPath);
  const src = fs.readFileSync(fullPath, "utf8");
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  const customRequire = (id) => {
    if (id.startsWith("./") || id.startsWith("../")) {
      const base = path.dirname(relPath);
      const targetRel = path.join(base, id).replace(/\.ts$/, "") + ".ts";
      if (fs.existsSync(path.join(__dirname, "..", targetRel))) {
        return loadTsModule(targetRel);
      }
    }
    if (id.startsWith("@/")) {
      const targetRel = id.slice(2).replace(/\.ts$/, "") + ".ts";
      if (fs.existsSync(path.join(__dirname, "..", targetRel))) {
        return loadTsModule(targetRel);
      }
    }
    return require(id);
  };
  const fn = new Function("require", "module", "exports", "__filename", "__dirname", outputText);
  fn(customRequire, mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

function run() {
  const ruleset = loadTsModule("lib/tax/taxRuleset.ts");
  assert.equal(ruleset.TAX_RULESET_VERSION, "2027.1");
  const ca = ruleset.getStateTaxCitation("CA");
  assert.match(ca.statute, /SB 122/);
  const co = ruleset.getStateTaxCitation("CO");
  assert.match(co.statute, /HB 26-1223/);
  const fallback = ruleset.getStateTaxCitation("ZZ");
  assert.equal(fallback.stateCode, "ZZ");

  const qbo = loadTsModule("lib/ecm/ecmQbo.ts");
  const key = qbo.generateOrgApiKey();
  assert.ok(key.rawKey.startsWith("stc_live_"));
  assert.equal(qbo.hashApiKey(key.rawKey), key.keyHash);

  const erpStore = loadTsModule("lib/ecm/ecmErpStore.ts");
  const mapped = erpStore.mapDbRowToEcmCustomer({
    id: "11111111-1111-1111-1111-111111111111",
    company_name: "Acme SaaS LLC",
    contact_name: "Jane Doe",
    contact_email: "billing@acme.com",
    state_code: "CA",
    exemption_type: "resale",
    expected_form: "CDTFA-230",
    upload_token: "pt_test",
    status: "valid",
    ecm_certificates: [
      {
        id: "cert-1",
        file_name: "cert.pdf",
        mime_type: "application/pdf",
        file_size_bytes: 1024,
        form_number: "CDTFA-230",
        state_code: "CA",
        tax_id: "SR-123456",
        has_signature: true,
        signed_date: "2026-01-01",
        expiration_date: "",
        validation_score: 100,
        validation_issues: [],
        review_status: "approved",
        uploaded_at: "2026-12-16T00:00:00Z",
      },
    ],
  });
  assert.equal(mapped.certificates.length, 1);
  assert.equal(mapped.certificates[0].taxId, "SR-123456");
  assert.equal(mapped.certificates[0].reviewStatus, "approved");

  console.log("PASS: erp-integrations.test.cjs");
}

run();
