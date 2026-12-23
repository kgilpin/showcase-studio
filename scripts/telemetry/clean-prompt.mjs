/* Cleaning a prompt before it is stored or sent (docs/telemetry.md,
 * "Cleaning prompts"). Five layers, in order:
 *
 *   known values   exact secrets this machine knows (environment, .env)
 *   known formats  AWS, Anthropic, Stripe, GitHub keys, private keys,
 *                  JWTs, user:pass@ in URLs, KEY=value lines
 *   random strings long tokens with high entropy
 *   personal       emails, phone numbers, home paths, URL query strings
 *   big pastes     keep the first 500 characters
 *
 * Returns { text, redactions } so the export result can say how many
 * items were taken out. */

const FORMATS = [
  ["aws-key", /\b(AKIA|ASIA)[0-9A-Z]{16}\b/g],
  ["anthropic-key", /\bsk-ant-[A-Za-z0-9_-]{20,}/g],
  ["stripe-key", /\b[sr]k_(live|test)_[A-Za-z0-9]{16,}/g],
  ["github-token", /\bgh[pousr]_[A-Za-z0-9]{30,}/g],
  ["private-key", /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g],
  ["jwt", /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g],
  ["url-password", /(?<=[a-z]+:\/\/[^\s:/@]+:)[^\s@/]+(?=@)/g],
  ["assignment", /\b([A-Z][A-Z0-9_]*(KEY|TOKEN|SECRET|PASSWORD)[A-Z0-9_]*)=\S+/g],
];

const PERSONAL = [
  ["email", /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED:email]"],
  // Grouped like a phone number (+1 617 555 0100, (617) 555-0100), so dates and times don't match.
  [
    "phone",
    /(?<![\w.:-])(\+\d{1,3}[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}(?![\w.:-])/g,
    "[REDACTED:phone]",
  ],
  ["home-path", /\/(Users|home)\/[^/\s]+/g, "~"],
  ["query", /(https?:\/\/[^\s?#]+)\?[^\s#)]+/g, (_m, base) => `${base}?[REDACTED:query]`],
];

const MAX_CHARS = 500;

function entropy(s) {
  const counts = {};
  for (const c of s) counts[c] = (counts[c] || 0) + 1;
  return -Object.values(counts).reduce((sum, n) => {
    const p = n / s.length;
    return sum + p * Math.log2(p);
  }, 0);
}

/** knownValues: secret strings this machine holds (8+ characters). */
export function cleanPrompt(raw, { knownValues = [] } = {}) {
  let text = String(raw);
  let redactions = 0;
  const count = (re, replacement) => {
    text = text.replace(re, (...m) => {
      redactions++;
      return typeof replacement === "function" ? replacement(...m) : replacement;
    });
  };

  for (const value of knownValues) {
    if (value && value.length >= 8 && text.includes(value)) {
      redactions += text.split(value).length - 1;
      text = text.split(value).join("[REDACTED:env]");
    }
  }
  for (const [kind, re] of FORMATS) {
    count(
      re,
      kind === "assignment" ? (_m, name) => `${name}=[REDACTED:${kind}]` : `[REDACTED:${kind}]`,
    );
  }
  // Long tokens of mixed letters and digits with high entropy. Paths,
  // words and hashes the user pasted on purpose (a git sha) are spared,
  // and "/" ends a token, so a file path is left to the home-path rule:
  // a sha is 40 hex characters, entropy about 4, under the bar.
  count(/\b[A-Za-z0-9_+=-]{32,}\b/g, (m) =>
    /[a-z]/.test(m) && /[A-Z]/.test(m) && /\d/.test(m) && entropy(m) > 4.5
      ? "[REDACTED:token]"
      : (redactions--, m),
  );
  for (const [, re, replacement] of PERSONAL) count(re, replacement);

  if (text.length > MAX_CHARS) {
    text = `${text.slice(0, MAX_CHARS)} [truncated ${text.length - MAX_CHARS} chars]`;
  }
  return { text, redactions };
}

/** The secret values this machine knows: environment variables whose
 *  names look secret, and KEY=value lines of a .env file's text. */
export function knownSecretValues(env = process.env, dotenvTexts = []) {
  const looksSecret = /KEY|TOKEN|SECRET|PASSWORD/i;
  const values = Object.entries(env)
    .filter(([name, value]) => looksSecret.test(name) && value && value.length >= 8)
    .map(([, value]) => value);
  for (const text of dotenvTexts) {
    for (const line of text.split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"\n]+)"?/);
      if (m && looksSecret.test(m[1]) && m[2].length >= 8) values.push(m[2].trim());
    }
  }
  return values;
}
