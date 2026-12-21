/* eslint-disable @typescript-eslint/no-require-imports */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

/** Transpile a TypeScript module and return its exports. */
function loadTs(file) {
  const compiled = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = new Module(`${process.cwd()}/${file.replace(/\.ts$/, "")}.test.cjs`, module);
  mod.filename = `${process.cwd()}/${file.replace(/\.ts$/, "")}.test.cjs`;
  mod.paths = module.paths;
  mod._compile(compiled, mod.filename);
  return mod.exports;
}

// `@/` path aliases are not resolvable outside Next, so map them onto the real project
// files, and teach Node to require plain `.ts` modules (transpiled on the fly) so the
// tested module's own imports — e.g. `@/lib/ecm/ecmValidator` — load the real code.
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith("@/")) {
    return originalResolve.call(this, path.join(process.cwd(), request.slice(2)), ...rest);
  }
  return originalResolve.call(this, request, ...rest);
};
require.extensions[".ts"] = function (mod, filename) {
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  }).outputText;
  mod._compile(compiled, filename);
};

const insights = loadTs("lib/ecm/ecmDashboardInsights.ts");

function cert(over = {}) {
  return {
    id: over.id || "c1",
    customerId: "cust1",
    fileName: "f.pdf",
    mimeType: "application/pdf",
    fileSizeBytes: 10,
    formNumber: over.formNumber || "CDTFA-230",
    buyerLegalName: "Acme",
    stateCode: over.stateCode || "CA",
    taxId: "123",
    hasSignature: true,
    signedDate: "2025-01-01",
    expirationDate: over.expirationDate ?? "2027-01-01",
    validationScore: 100,
    validationIssues: over.validationIssues || [],
    reviewStatus: over.reviewStatus || "approved",
    uploadedAt: over.uploadedAt || "2025-01-01",
    ...over,
  };
}

function customer(over = {}) {
  return {
    id: over.id || "cust1",
    companyName: over.companyName || "Acme LLC",
    contactName: "A",
    contactEmail: "a@example.com",
    stateCode: over.stateCode || "CA",
    exemptionType: over.exemptionType || "resale",
    expectedForm: over.expectedForm || "",
    uploadToken: "tok",
    status: "valid",
    createdAt: over.createdAt || "2025-01-15",
    updatedAt: over.updatedAt || "2025-01-15",
    certificate: over.certificate,
    certificates: over.certificates,
  };
}

// ---------------------------------------------------------------------------
// D1 / D2 — health donut must be certificate-normalised and never subtractive
// ---------------------------------------------------------------------------

test("health breakdown sums its customer-status segments against the customer count", () => {
  // 10 customers holding 9 certificates (one customer carries two, two carry
  // none) — the "multiple certs / no cert" shapes the old single-cert code
  // could not see.
  //   overall status: valid 5, expired 2, pending 1, missing 2
  const primaryValid = (id) => customer({ id, certificate: cert({ id: `${id}1` }) });
  const primaryExpired = (id) =>
    customer({ id, certificate: cert({ id: `${id}1`, expirationDate: "2020-01-01" }) });

  const customers = [
    primaryValid("a"), // 1 cert
    primaryValid("b"), // 1 cert
    primaryValid("c"), // 1 cert
    primaryValid("d"), // 1 cert
    // valid primary + a lapsed second certificate -> still counts as expired
    customer({
      id: "e",
      certificate: cert({ id: "e1", expirationDate: "2020-01-01" }),
      certificates: [cert({ id: "e1", expirationDate: "2020-01-01" })],
    }), // 1 cert
    // two distinct certificates, both current
    customer({
      id: "f",
      certificate: cert({ id: "f1" }),
      certificates: [cert({ id: "f1" }), cert({ id: "f2" })],
    }), // 2 certs
    primaryExpired("g"), // 1 cert
    customer({ id: "h", certificate: cert({ id: "h1", reviewStatus: "pending_review" }) }), // 1 cert
    customer({ id: "i" }), // 0
    customer({ id: "j" }), // 0
  ];
  const statusOf = (c) => {
    if (!c.certificate && !(c.certificates || []).length) return "missing";
    const certs = insights.listCertificates(c);
    if (certs.some((x) => x.reviewStatus === "pending_review")) return "pending_review";
    if (certs.some((x) => x.expirationDate && Date.parse(x.expirationDate) < Date.now())) return "expired";
    return "valid";
  };
  const h = insights.computeHealthBreakdown(customers, statusOf);

  // Certificate volume is reported separately and counts distinct certs.
  assert.equal(h.totalCertificates, 9, "counts every distinct certificate");
  // The donut's segments are customer statuses, so they divide by customers.
  assert.equal(h.healthTotal, 10, "denominator is the customer count");
  assert.equal(h.missing, 2);
  assert.equal(h.expired, 2);
  assert.equal(h.pending, 1);
  assert.equal(h.validForBar, 5);

  assert.equal(h.validPct, 50);
  assert.equal(h.expiredPct, 20);
  assert.equal(h.pendingPct, 10);
  // The old code produced 30% here by subtracting rounded values.
  assert.equal(h.missingInvalidPct, 20, "2 of 10 is 20%, not a computed remainder");
  assert.equal(
    h.validPct + h.expiredPct + h.pendingPct + h.missingInvalidPct,
    100,
    "segments must tile the whole"
  );
});

test("health percentages always total exactly 100", () => {
  const cases = [
    [4, 2, 1, 2],
    [1, 1, 1, 0],
    [2, 2, 2, 1],
    [7, 0, 0, 0],
    [1, 0, 0, 0],
  ];
  for (const [v, e, p, m] of cases) {
    const total = v + e + p + m;
    const customers = [];
    let n = 0;
    const push = (kind) =>
      customers.push(
        customer({
          id: `c${n}`,
          certificate:
            kind === "none"
              ? undefined
              : cert({
                  id: `cert${n++}`,
                  expirationDate: kind === "expired" ? "2020-01-01" : "2027-01-01",
                  reviewStatus: kind === "pending" ? "pending_review" : "approved",
                }),
        })
      );
    for (let i = 0; i < v; i++) push("valid");
    for (let i = 0; i < e; i++) push("expired");
    for (let i = 0; i < p; i++) push("pending");
    for (let i = 0; i < m; i++) push("none");

    const statusOf = (c) => {
      if (!c.certificate) return "missing";
      if (c.certificate.reviewStatus === "pending_review") return "pending_review";
      if (Date.parse(c.certificate.expirationDate) < Date.now()) return "expired";
      return "valid";
    };
    const h = insights.computeHealthBreakdown(customers, statusOf);
    assert.equal(h.healthTotal, total, `${v}/${e}/${p}/${m}: denominator is the customer count`);
    const sum = h.validPct + h.expiredPct + h.pendingPct + h.missingInvalidPct;
    assert.equal(sum, 100, `${v}/${e}/${p}/${m} percentages must sum to 100 (got ${sum})`);
  }
});

test("no phantom slice when nothing is missing or invalid", () => {
  const customers = [
    customer({ id: "a", certificate: cert({ id: "a1" }) }),
    customer({ id: "b", certificate: cert({ id: "b1", expirationDate: "2020-01-01" }) }),
    customer({ id: "c", certificate: cert({ id: "c1", reviewStatus: "pending_review" }) }),
  ];
  const statusOf = (c) => {
    if (c.certificate.reviewStatus === "pending_review") return "pending_review";
    if (Date.parse(c.certificate.expirationDate) < Date.now()) return "expired";
    return "valid";
  };
  const h = insights.computeHealthBreakdown(customers, statusOf);
  assert.equal(h.missingInvalidPct, 0, "1/1/1 must not invent a 1% missing slice");
});

// ---------------------------------------------------------------------------
// D3 — the trend chart must not rewrite history
// ---------------------------------------------------------------------------

test("trend chart does not retroactively expire a certificate that was valid then", () => {
  const c = customer({
    id: "x",
    createdAt: "2027-04-10T00:00:00Z",
    certificate: cert({ id: "x1", expirationDate: "2028-12-31", uploadedAt: "2027-04-10" }),
  });

  // Viewed at the end of 2027 the August bucket must still show a valid cert.
  const at2027 = insights.buildTrendSeries([c], 12, new Date("2027-12-15T00:00:00Z"));
  const aug2027 = at2027.find((p) => p.fullLabel === "Aug 2027");
  assert.ok(aug2027, "Aug 2027 bucket exists");
  assert.equal(aug2027.valid, 1, "valid in Aug 2027 as it was at the time");
  assert.equal(aug2027.expired, 0);

  // Fast-forward to 2029: the SAME historical bucket must be unchanged.
  const at2029 = insights.buildTrendSeries([c], 12, new Date("2029-06-15T00:00:00Z"));
  // Aug 2027 is outside a 12-month window in 2029, so re-derive it directly.
  const statusThen = insights.statusAsOfCustomer(c, new Date("2027-08-31T23:59:59Z"));
  assert.equal(statusThen, "valid", "status as of Aug 2027 is permanently 'valid'");

  // And the moment it genuinely lapsed it reads expired, not before.
  // Nov 2028 is inside the 60-day window, so it is legitimately "expiring soon".
  assert.equal(insights.statusAsOfCustomer(c, new Date("2028-11-01T00:00:00Z")), "expiring_soon");
  assert.equal(insights.statusAsOfCustomer(c, new Date("2028-06-01T00:00:00Z")), "valid");
  assert.equal(insights.statusAsOfCustomer(c, new Date("2029-01-15T00:00:00Z")), "expired");
});

test("trend chart excludes customers that did not exist yet", () => {
  const late = customer({
    id: "late",
    createdAt: "2028-06-01T00:00:00Z",
    certificate: cert({ id: "l1", expirationDate: "2030-01-01", uploadedAt: "2028-06-01" }),
  });
  const series = insights.buildTrendSeries([late], 12, new Date("2027-12-15T00:00:00Z"));
  for (const p of series) {
    assert.equal(p.valid + p.expired + p.pending, 0, `${p.fullLabel} must not count a future customer`);
  }
});

test("trend buckets still show growth as customers are created", () => {
  const jan = customer({
    id: "a",
    createdAt: "2026-01-05T00:00:00Z",
    certificate: cert({ id: "a1", expirationDate: "2030-01-01", uploadedAt: "2026-01-05" }),
  });
  const mar = customer({
    id: "b",
    createdAt: "2026-03-05T00:00:00Z",
    certificate: cert({ id: "b1", expirationDate: "2030-01-01", uploadedAt: "2026-03-05" }),
  });
  const series = insights.buildTrendSeries([jan, mar], 12, new Date("2026-12-15T00:00:00Z"));
  const byLabel = Object.fromEntries(series.map((p) => [p.label, p.valid]));
  assert.equal(byLabel.Jan, 1);
  assert.equal(byLabel.Feb, 1);
  assert.equal(byLabel.Mar, 2);
  assert.equal(byLabel.Dec, 2);
});

// ---------------------------------------------------------------------------
// Multi-certificate status (the original D1 in the audit)
// ---------------------------------------------------------------------------

test("listCertificates de-duplicates and keeps the legacy primary in sync", () => {
  const primary = cert({ id: "p1" });
  const c = customer({ certificate: primary, certificates: [primary, cert({ id: "p2" })] });
  assert.equal(insights.listCertificates(c).length, 2);
});

test("certificate volume counts the primary even when the array is populated", () => {
  const c = customer({
    certificate: cert({ id: "p1" }),
    certificates: [cert({ id: "p2" }), cert({ id: "p3" })],
  });
  assert.equal(insights.countCertificates(c), 3, "old expression reported 2");
});

// ---------------------------------------------------------------------------
// D12 — certificate label must not hardcode "Resale Cert"
// ---------------------------------------------------------------------------

test("certificate label reflects the real exemption type when empty", () => {
  const labels = { resale: "Resale", direct_pay: "Direct Pay" };
  const dp = customer({ exemptionType: "direct_pay", expectedForm: "" });
  const out = insights.formatCertificateLabel(dp, labels);
  assert.ok(!out.startsWith("Resale Cert"), `must not say "Resale Cert" (got "${out}")`);
  assert.match(out, /Direct Pay/);
});

test("certificate label avoids duplicating the type suffix", () => {
  const labels = { resale: "Resale" };
  const c = customer({
    exemptionType: "resale",
    certificate: cert({ formNumber: "MTC Uniform Certificate (Resale)" }),
  });
  assert.equal(
    insights.formatCertificateLabel(c, labels),
    "MTC Uniform Certificate (Resale)",
    "no '(Resale) (Resale)'"
  );
});

// ---------------------------------------------------------------------------
// D13 / D15 / D16 — chart geometry
// ---------------------------------------------------------------------------

test("hovering resolves to the nearest bucket for every month", () => {
  const padL = 26;
  const plotW = 324;
  const n = 12;
  const hits = new Set();
  for (let px = 0; px <= 360; px += 1) {
    hits.add(insights.nearestBucketIndex(px, n, padL, plotW));
  }
  assert.equal(hits.size, n, "all 12 months reachable");
});

test("y-axis no longer floors at 10", () => {
  const tiny = insights.buildYAxis([
    { valid: 1, expired: 0, pending: 0 },
    { valid: 2, expired: 0, pending: 0 },
  ]);
  assert.ok(tiny.maxY < 10, `small data should not use a 0-10 axis (got 0-${tiny.maxY})`);
  assert.ok(tiny.maxY >= 2);

  const big = insights.buildYAxis([{ valid: 200, expired: 0, pending: 0 }]);
  assert.ok(big.maxY >= 200);
});

// ---------------------------------------------------------------------------
// statusAsOfCustomer edge cases
// ---------------------------------------------------------------------------

test("blanket certificates with no expiry never lapse", () => {
  const c = customer({
    createdAt: "2020-01-01",
    certificate: cert({ id: "b1", expirationDate: "", uploadedAt: "2020-01-01" }),
  });
  assert.equal(insights.statusAsOfCustomer(c, new Date("2035-01-01")), "valid");
});

test("a customer with no certificates at all is missing at any point after creation", () => {
  const c = customer({ createdAt: "2020-01-01" });
  assert.equal(insights.statusAsOfCustomer(c, new Date("2021-01-01")), "missing");
});

// ---------------------------------------------------------------------------
// Multi-certificate coverage semantics
// ---------------------------------------------------------------------------

test("a lapse covered by a current certificate in the same state stays valid", () => {
  // Classic renewal trail: old CA cert expired, new CA cert current.
  const c = customer({
    id: "renewed",
    createdAt: "2024-01-01",
    certificate: cert({ id: "new", stateCode: "CA", expirationDate: "2030-01-01", uploadedAt: "2025-06-01" }),
    certificates: [
      cert({ id: "new", stateCode: "CA", expirationDate: "2030-01-01", uploadedAt: "2025-06-01" }),
      cert({ id: "old", stateCode: "CA", expirationDate: "2025-01-01", uploadedAt: "2024-01-01" }),
    ],
  });
  // statusAsOfCustomer is the chart's historical view; both certs existed by 2026.
  assert.equal(insights.statusAsOfCustomer(c, new Date("2026-06-01T00:00:00Z")), "valid");
});

// ---------------------------------------------------------------------------
// Display-certificate selection (table rows, drawer headline)
// ---------------------------------------------------------------------------

test("a blanket certificate always wins the display slot", () => {
  const c = customer({
    certificate: cert({ id: "blanket", expirationDate: "" }),
    certificates: [
      cert({ id: "short", expirationDate: "2027-01-01" }),
      cert({ id: "blanket", expirationDate: "" }),
    ],
  });
  const shown = insights.pickDisplayCertificate(c, new Date("2026-01-01T00:00:00Z"));
  assert.equal(shown.certificate.id, "blanket");
  assert.equal(shown.count, 2);
  assert.equal(shown.isExpired, false);
});

test("without a blanket the latest expiry is shown, and the row is not stale", () => {
  // The legacy pointer still names the superseded certificate; the row must not
  // describe it.
  const c = customer({
    certificate: cert({ id: "old", formNumber: "CDTFA-230", expirationDate: "2025-01-01" }),
    certificates: [
      cert({ id: "old", formNumber: "CDTFA-230", expirationDate: "2025-01-01" }),
      cert({ id: "new", formNumber: "CDTFA-587", expirationDate: "2030-01-01" }),
    ],
  });
  const shown = insights.pickDisplayCertificate(c, new Date("2026-01-01T00:00:00Z"));
  assert.equal(shown.certificate.id, "new");
  assert.equal(shown.certificate.formNumber, "CDTFA-587");
  assert.equal(shown.isExpired, false);
});

test("all certificates expired: the least stale is still shown and flagged expired", () => {
  const c = customer({
    certificate: cert({ id: "older", expirationDate: "2024-01-01" }),
    certificates: [
      cert({ id: "older", expirationDate: "2024-01-01" }),
      cert({ id: "recent", expirationDate: "2025-06-01" }),
    ],
  });
  const shown = insights.pickDisplayCertificate(c, new Date("2026-01-01T00:00:00Z"));
  assert.equal(shown.certificate.id, "recent");
  assert.equal(shown.isExpired, true);
});

test("a customer with no certificates displays nothing rather than a legacy ghost", () => {
  const c = customer({});
  delete c.certificate;
  delete c.certificates;
  const shown = insights.pickDisplayCertificate(c, new Date("2026-01-01T00:00:00Z"));
  assert.equal(shown.certificate, undefined);
  assert.equal(shown.count, 0);
});

// ---------------------------------------------------------------------------
// Form filtering (filter options and matching)
// ---------------------------------------------------------------------------

test("form numbers come from every certificate, not just the legacy pointer", () => {
  const c = customer({
    expectedForm: "CDTFA-230",
    certificate: cert({ id: "a", formNumber: "CDTFA-230" }),
    certificates: [
      cert({ id: "a", formNumber: "CDTFA-230" }),
      cert({ id: "b", formNumber: "ST-120" }),
    ],
  });
  assert.deepEqual(insights.customerFormNumbers(c).sort(), ["CDTFA-230", "ST-120"]);
});

test("form numbers fall back to the expected form when nothing is on file", () => {
  const c = customer({ expectedForm: "MTC-6" });
  delete c.certificate;
  delete c.certificates;
  assert.deepEqual(insights.customerFormNumbers(c), ["MTC-6"]);
});

test("filtering by a secondary form still matches the customer", () => {
  const c = customer({
    expectedForm: "CDTFA-230",
    certificate: cert({ id: "a", formNumber: "CDTFA-230" }),
    certificates: [
      cert({ id: "a", formNumber: "CDTFA-230" }),
      cert({ id: "b", formNumber: "ST-120" }),
    ],
  });
  // The old predicate only read the primary certificate, so this missed.
  assert.equal(insights.customerMatchesAnyForm(c, ["ST-120"]), true);
  assert.equal(insights.customerMatchesAnyForm(c, ["CDTFA-587"]), false);
  assert.equal(insights.customerMatchesAnyForm(c, []), true);
});

// ---------------------------------------------------------------------------
// Table ordering (shared by the Customers page and the dashboard card)
// ---------------------------------------------------------------------------

function row(over = {}) {
  return customer({
    id: over.id,
    companyName: over.companyName,
    stateCode: over.stateCode,
    createdAt: over.createdAt,
    certificate: over.certificate,
    certificates: over.certificates,
    ...(over.certificate === undefined && over.certificates === undefined ? {} : {}),
  });
}

test("default order is newest-first, matching the dashboard card", () => {
  const rows = [
    row({ id: "old", companyName: "Old Co", createdAt: "2020-01-01" }),
    row({ id: "new", companyName: "New Co", createdAt: "2026-01-01" }),
    row({ id: "mid", companyName: "Mid Co", createdAt: "2023-01-01" }),
  ];
  assert.deepEqual(
    insights.sortCustomers(rows, "created", "desc").map((r) => r.id),
    ["new", "mid", "old"]
  );
  assert.deepEqual(
    insights.sortCustomers(rows, "created", "asc").map((r) => r.id),
    ["old", "mid", "new"]
  );
});

test("company sort is case-insensitive and ties break on name, not storage order", () => {
  const rows = [
    row({ id: "b", companyName: "beta LLC" }),
    row({ id: "a", companyName: "Alpha Inc" }),
    row({ id: "c", companyName: "Beta LLC" }),
  ];
  assert.deepEqual(
    insights.sortCustomers(rows, "company", "asc").map((r) => r.id),
    ["a", "b", "c"]
  );
  assert.deepEqual(
    insights.sortCustomers(rows, "company", "desc").map((r) => r.id),
    ["b", "c", "a"],
    "two companies with the same name keep a stable order when the direction flips"
  );
});

test("expiration sort uses the displayed certificate, not the legacy pointer", () => {
  // "renewed" has a stale legacy pointer but a current replacement document.
  const renewed = row({
    id: "renewed",
    companyName: "Renewed",
    createdAt: "2024-01-01",
    certificate: cert({ id: "old", expirationDate: "2025-01-01" }),
    certificates: [
      cert({ id: "old", expirationDate: "2025-01-01" }),
      cert({ id: "new", expirationDate: "2030-01-01" }),
    ],
  });
  const urgent = row({
    id: "urgent",
    companyName: "Urgent",
    createdAt: "2024-01-01",
    certificate: cert({ id: "u", expirationDate: "2027-01-01" }),
  });
  assert.deepEqual(
    insights.sortCustomers([renewed, urgent], "expiration", "asc", new Date("2026-01-01T00:00:00Z")).map((r) => r.id),
    ["urgent", "renewed"],
    "the 2027 renewal is sooner than the 2030 one"
  );
});

test("blanket and certificate-less customers sink to the bottom in both directions", () => {
  const blanket = row({
    id: "blanket",
    companyName: "A Blanket Co", // starts with A, would win a naive name tie
    createdAt: "2024-01-01",
    certificate: cert({ id: "b", expirationDate: "" }),
  });
  const none = row({ id: "none", companyName: "B No Cert Co", createdAt: "2024-01-01" });
  delete none.certificate;
  delete none.certificates;
  const soon = row({
    id: "soon",
    companyName: "Z Soon Co",
    createdAt: "2024-01-01",
    certificate: cert({ id: "s", expirationDate: "2027-01-01" }),
  });

  for (const dir of ["asc", "desc"]) {
    const order = insights.sortCustomers([blanket, none, soon], "expiration", dir, new Date("2026-01-01T00:00:00Z")).map((r) => r.id);
    assert.equal(order[2] === "blanket" || order[2] === "none", true, `${dir}: ${order}`);
    assert.equal(order[0], "soon", `${dir}: a dated certificate always leads`);
  }
});

test("sorting does not mutate the caller's array", () => {
  const rows = [row({ id: "b", companyName: "B", createdAt: "2020-01-01" }), row({ id: "a", companyName: "A", createdAt: "2021-01-01" })];
  const before = rows.map((r) => r.id);
  insights.sortCustomers(rows, "created", "desc");
  assert.deepEqual(rows.map((r) => r.id), before);
});

test("state sort groups by state, then by company name", () => {
  const rows = [
    row({ id: "tx2", companyName: "Zeta", stateCode: "TX", createdAt: "2024-01-01" }),
    row({ id: "ca1", companyName: "Alpha", stateCode: "CA", createdAt: "2024-01-01" }),
    row({ id: "tx1", companyName: "Beta", stateCode: "TX", createdAt: "2024-01-01" }),
  ];
  assert.deepEqual(
    insights.sortCustomers(rows, "state", "asc").map((r) => r.id),
    ["ca1", "tx1", "tx2"]
  );
});
