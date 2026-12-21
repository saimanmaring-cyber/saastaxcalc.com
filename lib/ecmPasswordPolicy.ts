/**
 * One place for the rules a NEW password must meet (sign-up, invitation, password reset, and
 * workspaces created from the admin console). Imported by both the browser forms and the server,
 * so the hint a person reads and the check that is enforced can never drift apart.
 *
 * Signing in is deliberately not covered: passwords chosen under the earlier, shorter minimum
 * must keep working until their owner changes them.
 */

export const NEW_PASSWORD_MIN_LENGTH = 10;
/** The authentication service hashes with bcrypt, which reads at most 72 bytes of a password. */
export const NEW_PASSWORD_MAX_LENGTH = 72;

/** Passcode that protects a read-only auditor link. */
export const AUDITOR_PASSCODE_MIN_LENGTH = 8;
export const AUDITOR_PASSCODE_MAX_LENGTH = 64;

/**
 * Words that head every leaked-password list. A password that is one of these with only digits
 * or symbols added around it ("qwerty1234", "Password2024!", "welcome123") is rejected.
 *
 * This is a guard against the most predictable choices, not a full breach-list lookup.
 */
const COMMON_BASE_WORDS = new Set([
  "password",
  "passwort",
  "passcode",
  "pass",
  "qwerty",
  "qwertyuiop",
  "qwertz",
  "azerty",
  "asdfgh",
  "asdfghjkl",
  "zxcvbn",
  "zxcvbnm",
  "qazwsx",
  "qazwsxedc",
  "abc",
  "abcd",
  "abcdef",
  "abcdefgh",
  "abcdefghij",
  "letmein",
  "welcome",
  "iloveyou",
  "admin",
  "administrator",
  "root",
  "login",
  "user",
  "guest",
  "test",
  "testing",
  "demo",
  "changeme",
  "secret",
  "default",
  "master",
  "monkey",
  "dragon",
  "football",
  "baseball",
  "sunshine",
  "princess",
  "superman",
  "batman",
  "hello",
  "trustno",
  "whatever",
  "starwars",
  "summer",
  "winter",
  "spring",
  "autumn",
  "saastaxcalc",
  "saastax",
  "salestax",
  "exemption",
  "certificate",
]);

/** Fixed runs that are typed without thinking, in either direction. */
const PREDICTABLE_RUNS = [
  "01234567890123456789",
  "abcdefghijklmnopqrstuvwxyz",
  "qwertyuiopasdfghjklzxcvbnm",
  "1q2w3e4r5t6y7u8i9o0p",
  "1qaz2wsx3edc4rfv5tgb6yhn7ujm",
];

function reverse(value: string): string {
  return Array.from(value).reverse().join("");
}

/** Undo the usual letter swaps ("p@ssw0rd" -> "password") before comparing with common words. */
function undoLetterSwaps(value: string): string {
  return value
    .replace(/@/g, "a")
    .replace(/\$/g, "s")
    .replace(/0/g, "o")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t")
    .replace(/[1!|]/g, "i");
}

function isTooPredictable(lower: string): boolean {
  // Digits only: a phone number, a date or a counting run.
  if (/^\d+$/.test(lower)) return true;
  // One fixed run from start to end ("qwertyuiop", "1q2w3e4r5t", "9876543210").
  for (const run of PREDICTABLE_RUNS) {
    if (run.includes(lower) || reverse(run).includes(lower)) return true;
  }
  // A common word with only digits / symbols before or after it.
  const strip = (v: string) => v.replace(/^[^a-z]+/, "").replace(/[^a-z]+$/, "");
  const plainCore = strip(lower);
  if (plainCore && COMMON_BASE_WORDS.has(plainCore)) return true;
  // The same check after undoing letter swaps; the tail is stripped first so that a trailing
  // "123" is not read as letters.
  const swappedCore = strip(undoLetterSwaps(lower.replace(/[^a-z]+$/, "").replace(/^[^a-z@$]+/, "")));
  if (swappedCore && COMMON_BASE_WORDS.has(swappedCore)) return true;
  // The same common word typed twice ("passwordpassword", "adminadmin").
  const half = lower.length % 2 === 0 ? lower.slice(0, lower.length / 2) : "";
  if (half && lower === half + half && (COMMON_BASE_WORDS.has(strip(half)) || /^\d+$/.test(half))) return true;
  return false;
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

/**
 * Returns a sentence explaining why `password` cannot be used as a new password, or null when
 * it is acceptable. `email` (optional) rejects a password that is simply the account address.
 */
export function describeNewPasswordProblem(password: string, email?: string): string | null {
  const value = typeof password === "string" ? password : "";
  if (value.length < NEW_PASSWORD_MIN_LENGTH) {
    return `Choose a password of at least ${NEW_PASSWORD_MIN_LENGTH} characters.`;
  }
  if (byteLength(value) > NEW_PASSWORD_MAX_LENGTH) {
    return `Choose a password of at most ${NEW_PASSWORD_MAX_LENGTH} characters.`;
  }
  const lower = value.toLowerCase();
  if (new Set(lower).size < 4) {
    return "That password repeats the same few characters. Please choose a less predictable one.";
  }
  if (isTooPredictable(lower)) {
    return "That password is too common and easy to guess. Please choose a different one.";
  }
  const cleanEmail = (email || "").trim().toLowerCase();
  if (cleanEmail) {
    const localPart = cleanEmail.split("@")[0] || "";
    if (lower === cleanEmail || (localPart.length >= 4 && lower === localPart)) {
      return "Your password cannot be your email address. Please choose a different one.";
    }
  }
  return null;
}

/** Returns a sentence explaining why an auditor passcode cannot be used, or null when it is fine. */
export function describeAuditorPasscodeProblem(passcode: string): string | null {
  const value = typeof passcode === "string" ? passcode : "";
  if (value.length < AUDITOR_PASSCODE_MIN_LENGTH || value.length > AUDITOR_PASSCODE_MAX_LENGTH) {
    return `The passcode must be between ${AUDITOR_PASSCODE_MIN_LENGTH} and ${AUDITOR_PASSCODE_MAX_LENGTH} characters.`;
  }
  if (new Set(value.toLowerCase()).size < 3) {
    return "That passcode repeats the same characters. Please choose a less predictable one.";
  }
  return null;
}
