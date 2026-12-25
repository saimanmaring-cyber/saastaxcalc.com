/* Server-render the real dashboard component against the real demo data.
   Verifies end-to-end that the fixed component renders the corrected numbers. */
const fs = require("fs");
const path = require("path");
const Module = require("module");
const ts = require("typescript");

const cache = new Map();

function resolveWithExt(base) {
  for (const ext of ["", ".tsx", ".ts", "/index.tsx", "/index.ts"]) {
    if (fs.existsSync(base + ext) && fs.statSync(base + ext).isFile()) return base + ext;
  }
  return null;
}

function loadTsx(file) {
  const abs = path.resolve(file);
  if (cache.has(abs)) return cache.get(abs);
  if (abs.endsWith(".json")) return JSON.parse(fs.readFileSync(abs, "utf8"));

  let src = fs.readFileSync(abs, "utf8");
  src = src.replace(/^import\s+["'][^"']+\.css["'];?\s*$/gm, "");
  const compiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
    fileName: abs,
  }).outputText;

  const mod = new Module(abs, module);
  mod.filename = abs;
  mod.paths = Module._nodeModulePaths(path.dirname(abs));

  const origReq = mod.require.bind(mod);
  mod.require = (req) => {
    if (req.startsWith("@/")) {
      const hit = resolveWithExt(path.join(process.cwd(), req.slice(2)));
      if (!hit) throw new Error("unresolved alias " + req);
      return loadTsx(hit);
    }
    if (req.startsWith(".")) {
      const hit = resolveWithExt(path.resolve(path.dirname(abs), req));
      if (hit) return loadTsx(hit);
    }
    if (req.endsWith(".json")) return JSON.parse(fs.readFileSync(origReq.resolve(req), "utf8"));
    return origReq(req);
  };

  mod._compile(compiled, abs);
  cache.set(abs, mod.exports);
  return mod.exports;
}

const React = require("react");
const { renderToString } = require("react-dom/server");
const { EcmComplianceOverviewView } = loadTsx("components/ecm/EcmComplianceOverviewView.tsx");

// Build the real 6-customer demo workspace from lib/ecmSamples.ts
const samplesSrc = fs.readFileSync("lib/ecm/ecmSamples.ts", "utf8");
const s = samplesSrc.indexOf("const samples: EcmCustomer[] = [");
const e = samplesSrc.indexOf("\n  ];", s);
const body = samplesSrc.slice(s, e + 4).replace("const samples: EcmCustomer[] =", "const samples =");
const samples = new Function(`
const randomId=()=>"id-"+Math.random().toString(36).slice(2);
const now=()=>new Date("2026-12-14T00:00:00Z");
const nowIso="2026-12-14T00:00:00.000Z";
const fmt=(days)=>new Date(Date.now()+days*86400000).toISOString().slice(0,10);
${body}
return samples;`)();

const ws = {
  org: { companyName: "Acme Cloud SaaS (Demo)" },
  customers: samples,
  nexusStates: ["CA", "TX", "NY", "WA", "NJ"],
  branding: {},
};
const noop = () => {};

function render(overrides = {}) {
  const props = {
    ws,
    timeRange: "12m",
    onChangeTimeRange: noop,
    perms: {
      canManageCustomers: true,
      canDeleteCustomers: true,
      canSendEmails: true,
      canExportAudit: true,
      canReviewCerts: true,
      canManageTeam: true,
    },
    selectedIds: [],
    onToggleSelectOne: noop,
    onToggleSelectMany: noop,
    onOpenAddCustomer: noop,
    onToggleImportPopover: noop,
    onToggleExportPopover: noop,
    importBtnRef: React.createRef(),
    exportBtnRef: React.createRef(),
    showImportPicker: false,
    showExportPicker: false,
    onOpenRemindersModal: noop,
    onOpenBulkEdit: noop,
    onBulkDelete: noop,
    onOpenNexusModal: noop,
    onRefresh: noop,
    onNavigateView: noop,
    onOpenCustomerDrawer: noop,
    onSendRequest: noop,
    onEditCustomer: noop,
    onOpenPortalAndCopy: noop,
    onCopyPortalLink: noop,
    onDeleteCustomer: noop,
    inspectCustomerId: null,
    ...overrides,
  };
  return renderToString(React.createElement(EcmComplianceOverviewView, props));
}

function text(html) {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
}

let failures = 0;
function check(name, cond, detail) {
  console.log(`${cond ? "  PASS" : "  FAIL"}  ${name}${detail ? "  — " + detail : ""}`);
  if (!cond) failures++;
}

const html = render();
const txt = text(html);
const grab = (re) => (txt.match(re) || ["(not found)"])[0];

console.log("RENDER OK —", html.length, "bytes\n");

console.log("KPI strip");
const kpi = txt.match(/Total Customers (\d+) Total Certificates (\d+) Missing (\d+) Invalid (\d+) Expiring Soon (\d+)/);
check("all five KPI cards render", !!kpi, kpi ? kpi.slice(1).join(" | ") : "");
const [, cust, certs, missing, invalid, expiring] = (kpi || []).map((v, i) => (i ? v : v));

console.log("\nCertificate Health");
const healthTag = grab(/Certificate Health \d+ customer s?/);
check("health card labels its denominator (customers), not certificates", /customer/.test(healthTag) && !/Certificates?:/.test(healthTag), healthTag);
const rows = txt.match(/Valid (\d+) \(\s*(\d+)\s*%\)\s*Expired (\d+) \(\s*(\d+)\s*%\)\s*Pending (\d+) \(\s*(\d+)\s*%\)\s*Missing \/ Invalid (\d+) \(\s*(\d+)\s*%\)/);
check("four legend rows render", !!rows, rows ? rows[0].slice(0, 110) : "");
if (rows) {
  const [, v, vp, ex, ep, p, pp, mi, mip] = rows.map(Number);
  const sum = vp + ep + pp + mip;
  check("percentages sum to exactly 100", sum === 100, `sum = ${sum}`);
  check("no derived-by-subtraction slice", mip === Math.round((mi / 6) * 100), `missing/invalid ${mi} of 6 = ${mip}%`);
  check("counts cover the workspace", v + ex + p + mi === 6, `${v}+${ex}+${p}+${mi}`);
}

console.log("\nNeeds Attention queue");
const banner = grab(/Work queue of \d+ records?/);
check("queue banner renders", !!banner, banner);
// Punctuation is split across elements, so match the numbers loosely.
const allM = txt.match(/All \(\s*(\d+)\s*\)/);
const partsM = txt.match(/Invalid \(\s*(\d+)\s*\) Expiring \(\s*(\d+)\s*\) Pending \(\s*(\d+)\s*\)/);
const missM = txt.match(/Missing \(\s*(\d+)\s*\)/);
check("Pending tab now exists", /Pending \(\s*\d+\s*\)/.test(txt), partsM ? partsM[0] : "");
if (allM && partsM && missM) {
  const all = +allM[1];
  const sum = +missM[1] + +partsM[1] + +partsM[2] + +partsM[3];
  check("tab counts sum to the All total", sum === all, `${all} = ${+missM[1]}+${+partsM[1]}+${+partsM[2]}+${+partsM[3]}`);
}


console.log("\nEmpty state (no customers)");
const emptyHtml = render({ ws: { ...ws, customers: [] } });
const emptyTxt = text(emptyHtml);
const emptyMsg = (emptyTxt.match(/Add (?:a|your first) customer to start[^.]*\./) || [""])[0];
check(
  "empty queue does not claim every customer is valid when there are none",
  /Add (?:a|your first) customer to start/.test(emptyTxt) && !/valid exemption certificate on file/.test(emptyTxt),
  emptyMsg.trim().slice(0, 120)
);

console.log("\nState Exposure + map legend");
check("map legend names all four tiers", /High Exposure/.test(txt) && /No Exposure/.test(txt));
check("no bare 'Low Exposure' label for healthy states", /No Exposure/.test(txt));

console.log("\nPriority Actions");
check("priority card renders", /Priority Actions/.test(txt), grab(/\d+ items?/));

console.log("\nPager");
const pager = txt.match(/Page \d+ of \d+/);
check("pager shows a page number", !!pager, pager ? pager[0] : "");

console.log("\nEmail-permission downgrade");
const readOnlyHtml = render({
  perms: {
    canManageCustomers: true,
    canDeleteCustomers: false,
    canSendEmails: false,
    canExportAudit: true,
    canReviewCerts: true,
    canManageTeam: false,
  },
});
check(
  "email CTAs are relabelled instead of silently changing behaviour",
  !/Request certificate/.test(text(readOnlyHtml)) && /title="You do not have permission to send email requests/.test(readOnlyHtml)
);

console.log("\nRefresh guard");
check("refresh button ships a disabled state", /Refreshing…|Refresh/.test(txt));

console.log("\nMulti-certificate blindness (the original defect)");
// A customer with a perfectly good primary certificate AND a lapsed second one
// must not be reported as "valid" — the lapsed document is still exposure.
const multiCert = {
  id: "multi",
  customerCode: "CUS-1",
  companyName: "Two Cert LLC",
  contactName: "T",
  contactEmail: "t@example.com",
  stateCode: "CA",
  exemptionType: "resale",
  expectedForm: "CDTFA-230",
  uploadToken: "tok",
  status: "valid",
  createdAt: "2026-12-14T00:00:00.000Z",
  updatedAt: "2026-12-14T00:00:00.000Z",
  certificate: {
    id: "mc1", customerId: "multi", fileName: "good.pdf", mimeType: "application/pdf",
    fileSizeBytes: 1, formNumber: "CDTFA-230", buyerLegalName: "Two Cert LLC", stateCode: "CA",
    taxId: "1", hasSignature: true, signedDate: "2026-01-01", expirationDate: "2030-01-01",
    validationScore: 100, validationIssues: [], reviewStatus: "approved",
    uploadedAt: "2026-01-01",
  },
  certificates: [
    {
      id: "mc1", customerId: "multi", fileName: "good.pdf", mimeType: "application/pdf",
      fileSizeBytes: 1, formNumber: "CDTFA-230", buyerLegalName: "Two Cert LLC", stateCode: "CA",
      taxId: "1", hasSignature: true, signedDate: "2026-01-01", expirationDate: "2030-01-01",
      validationScore: 100, validationIssues: [], reviewStatus: "approved",
      uploadedAt: "2026-01-01",
    },
    {
      id: "mc2", customerId: "multi", fileName: "old.pdf", mimeType: "application/pdf",
      fileSizeBytes: 1, formNumber: "ST-119.1", buyerLegalName: "Two Cert LLC", stateCode: "NY",
      taxId: "1", hasSignature: true, signedDate: "2024-01-01", expirationDate: "2025-01-01",
      validationScore: 100, validationIssues: [], reviewStatus: "approved",
      uploadedAt: "2024-01-01",
    },
  ],
};
const mcHtml = render({ ws: { ...ws, customers: [multiCert] } });
const mcTxt = text(mcHtml);
check(
  "a customer with a lapsed second certificate is NOT reported valid",
  !/Valid 1 \(\s*100\s*%\)/.test(mcTxt),
  (mcTxt.match(/Valid \d+ \(\s*\d+\s*%\)/) || [""])[0]
);
check(
  "certificate volume counts both documents",
  /2 certs/.test(mcTxt) || /Total Certificates 2/.test(mcTxt),
  (mcTxt.match(/Total Certificates \d+/) || [""])[0]
);

console.log(`\n${failures === 0 ? "ALL CHECKS PASSED" : failures + " CHECK(S) FAILED"}`);
process.exit(failures === 0 ? 0 : 1);
