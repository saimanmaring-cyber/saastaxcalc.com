export function normalizeConfirmTarget(value: string): string {
  return String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function resolveOrgConfirmTarget(companyName?: string | null): string {
  const clean = String(companyName || "").trim();
  return clean || "Unnamed Company";
}

export function resolveCustomerConfirmTarget(
  companyName?: string | null,
  contactEmail?: string | null,
  customerCode?: string | null
): string {
  const name = String(companyName || "").trim();
  if (name) return name;
  const email = String(contactEmail || "").trim();
  if (email) return email;
  const code = String(customerCode || "").trim();
  if (code) return code;
  return "DELETE";
}

export function matchesConfirmTarget(typed: string, expected: string): boolean {
  const normExpected = normalizeConfirmTarget(expected);
  if (!normExpected) return false;
  return normalizeConfirmTarget(typed) === normExpected;
}
