const dns = require("dns").promises;

// Common disposable / burner email domains
const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com", "yopmail.com", "guerrillamail.com", "tempmail.com", "10minutemail.com",
  "trashmail.com", "sharklasers.com", "getairmail.com", "throwawaymail.com", "dispostable.com",
  "mytemp.email", "fakeinbox.com", "fakemailgenerator.com", "burnermail.io", "maildrop.cc",
  "mohmal.com", "crazymailing.com", "temp-mail.org", "inboxkitten.com", "nada.ltd"
]);

/**
 * Validates syntax, disposable domains, and live DNS MX records.
 * @param {string} email
 * @returns {Promise<{ valid: boolean, reason?: string, mxRecords?: string[] }>}
 */
async function verifyEmail(email) {
  if (!email || typeof email !== "string") {
    return { valid: false, reason: "EMPTY_EMAIL" };
  }

  const cleaned = email.trim().toLowerCase();

  // 1. Strict RFC 5322 regex check
  const emailRegex = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
  if (!emailRegex.test(cleaned)) {
    return { valid: false, reason: "INVALID_SYNTAX" };
  }

  const [localPart, domain] = cleaned.split("@");

  if (!domain || domain.indexOf(".") === -1) {
    return { valid: false, reason: "INVALID_DOMAIN_FORMAT" };
  }

  // 2. Check disposable / burner provider
  if (DISPOSABLE_DOMAINS.has(domain)) {
    return { valid: false, reason: "DISPOSABLE_EMAIL" };
  }

  // 3. DNS MX Record Lookup (checks if domain has live mail servers ready to receive mail)
  try {
    const mxRecords = await dns.resolveMx(domain);
    if (!mxRecords || mxRecords.length === 0) {
      return { valid: false, reason: "NO_MX_RECORDS" };
    }

    // Sort by priority (lowest number = highest priority)
    mxRecords.sort((a, b) => a.priority - b.priority);
    const topServers = mxRecords.map(m => m.exchange);

    return {
      valid: true,
      reason: "OK",
      mxRecords: topServers
    };
  } catch (err) {
    if (err.code === "ENOTFOUND" || err.code === "NODATA") {
      return { valid: false, reason: "DOMAIN_NOT_FOUND_OR_NO_MX" };
    }
    return { valid: false, reason: `DNS_ERROR_${err.code || err.message}` };
  }
}

module.exports = { verifyEmail };

// Direct execution test CLI: node scripts/email-verifier.js <email>
if (require.main === module) {
  const testEmail = process.argv[2] || "test@example.com";
  console.log(`\nTesting verification for: ${testEmail}...`);
  verifyEmail(testEmail).then(res => {
    console.log("Result:", res);
  });
}
