/**
 * Resend requires `from` to be `Display Name <address@domain>` or a bare address.
 * A display name on its own is accepted by the API (HTTP 200) but has no sender
 * address behind it, so the message never reaches anyone — the worst kind of
 * failure because the UI reports success.
 *
 * `resolveFrom` keeps whatever the operator typed and repairs the address part,
 * falling back to a verified sender on the account.
 */
const ADDRESS = /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/;

function splitSpec(spec: string): { name: string; address: string } {
  const angled = spec.match(/^(.*?)\s*<\s*([^>]+?)\s*>$/);
  if (angled) {
    return { name: angled[1].replace(/["']/g, "").trim(), address: angled[2].trim() };
  }
  return { name: "", address: spec.trim() };
}

export function resolveFrom(
  raw: string | null | undefined,
  fallbackSpec = "SaaSTaxCalc <support@saastaxcalc.com>"
): string {
  const fb = splitSpec(fallbackSpec);
  const fallbackAddress = ADDRESS.test(fb.address) ? fb.address : "support@saastaxcalc.com";
  const fallbackName = fb.name || "SaaSTaxCalc";

  const value = (raw || "").trim();
  if (!value) return `${fallbackName} <${fallbackAddress}>`;

  const parsed = splitSpec(value);
  if (ADDRESS.test(parsed.address)) {
    const name = parsed.name.replace(/[<>"]/g, "").trim();
    return name ? `${name} <${parsed.address}>` : parsed.address;
  }

  // Display name only, or something malformed: attach the verified address.
  const name = value.replace(/["<>]/g, "").trim();
  return name ? `${name} <${fallbackAddress}>` : `${fallbackName} <${fallbackAddress}>`;
}
