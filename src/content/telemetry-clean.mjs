/* Cleaning text before it is stored or sent as telemetry
 * (docs/telemetry.md, "Cleaning prompts"). Shared by the plugin hooks,
 * the studio (error messages, a library's own templates) and the
 * telemetry Lambda, which runs the same checks and drops an event that
 * still matches. Plain JavaScript with no imports.
 *
 * Five layers, in order:
 *
 *   known values   exact secrets this computer knows (environment, .env)
 *   known formats  AWS, Anthropic, Stripe, GitHub keys, private keys,
 *                  JWTs, user:pass@ in URLs, KEY=value lines
 *   random strings long tokens with high entropy
 *   personal       emails, phone numbers, home paths, links to accounts
 *                  and posts on the platforms showcases go to, URL
 *                  query strings
 *   big pastes     keep the first `maxChars` characters
 *
 * Every function returns { text, redactions }: how many items were
 * taken out, so the studio can say so. */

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

/* A link to someone's account or post on a platform a showcase is shared
 * to. There's no telling the user's own account from anyone else's, so
 * every such link is taken out. The site's name stays, so the analysis
 * still sees "a YouTube link". */
const ACCOUNT_LINK =
  /\bhttps?:\/\/(?:www\.|m\.)?(youtube\.com|youtu\.be|tiktok\.com|instagram\.com|x\.com|twitter\.com|linkedin\.com)\/[^\s)>\]"']+/gi;

const PERSONAL = [
  ["email", /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED:email]"],
  /* Grouped like a phone number (+1 617 555 0100, (617) 555-0100), so
   * dates and times ("2026-12-02 at 8.55.05") don't match. A full stop
   * after one ends a sentence; one followed by a digit is a time. */
  [
    "phone",
    /(?<![\w.:-])(\+\d{1,3}[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}(?![\w:-]|\.\d)/g,
    "[REDACTED:phone]",
  ],
  ["account-link", ACCOUNT_LINK, (_m, site) => `[REDACTED:account-link ${site.toLowerCase()}]`],
  ["home-path", /\/(Users|home)\/[^/\s]+/g, "~"],
  ["windows-home", /\b[A-Za-z]:\\Users\\[^\\\s]+/g, "~"],
  ["query", /(https?:\/\/[^\s?#]+)\?[^\s#)]+/g, (_m, base) => `${base}?[REDACTED:query]`],
];

/** How much of a prompt is kept. */
export const PROMPT_MAX_CHARS = 500;

function entropy(s) {
  const counts = {};
  for (const c of s) counts[c] = (counts[c] || 0) + 1;
  return -Object.values(counts).reduce((sum, n) => {
    const p = n / s.length;
    return sum + p * Math.log2(p);
  }, 0);
}

/** Cleans any text. knownValues: secret strings this computer holds (8
 *  characters or more). maxChars: where a long text is cut. */
export function cleanText(raw, { knownValues = [], maxChars = PROMPT_MAX_CHARS } = {}) {
  let text = String(raw);
  let redactions = 0;
  const replace = (re, replacement) => {
    text = text.replace(re, (...m) => {
      const out = typeof replacement === "function" ? replacement(...m) : replacement;
      if (out !== m[0]) redactions++;
      return out;
    });
  };

  for (const value of knownValues) {
    if (value && value.length >= 8 && text.includes(value)) {
      redactions += text.split(value).length - 1;
      text = text.split(value).join("[REDACTED:env]");
    }
  }
  for (const [kind, re] of FORMATS) {
    replace(
      re,
      kind === "assignment" ? (_m, name) => `${name}=[REDACTED:${kind}]` : `[REDACTED:${kind}]`,
    );
  }
  /* Long tokens of mixed letters and digits with high entropy. "/" ends a
   * token, so a file path is left to the home-path rule, and a git sha (40
   * hex characters, entropy about 4) stays under the bar. */
  replace(/\b[A-Za-z0-9_+=-]{32,}\b/g, (m) =>
    /[a-z]/.test(m) && /[A-Z]/.test(m) && /\d/.test(m) && entropy(m) > 4.5 ? "[REDACTED:token]" : m,
  );
  for (const [, re, replacement] of PERSONAL) replace(re, replacement);

  if (text.length > maxChars) {
    text = `${text.slice(0, maxChars)} [truncated ${text.length - maxChars} chars]`;
  }
  return { text, redactions };
}

/** A prompt to Claude: cleaned, and cut to PROMPT_MAX_CHARS. */
export const cleanPrompt = (raw, options = {}) =>
  cleanText(raw, { ...options, maxChars: PROMPT_MAX_CHARS });

/** An error message for a diagnostic: cleaned, every path cut to its
 *  file name (a path can name the user's folders or showcases), and cut
 *  to 300 characters. */
export function cleanMessage(raw, options = {}) {
  let paths = 0;
  const withoutPaths = String(raw).replace(
    /(?:[A-Za-z]:\\|~?\/)(?:[^\s/\\:"'`]+[/\\])+([^\s/\\:"'`]*)/g,
    (_m, file) => {
      paths++;
      return `…/${file}`;
    },
  );
  const { text, redactions } = cleanText(withoutPaths, { ...options, maxChars: 300 });
  return { text, redactions: redactions + paths };
}

/** The secret values this computer knows: environment variables whose
 *  names look secret, and the values of such KEY=value lines in .env
 *  files' text. */
export function knownSecretValues(env = {}, dotenvTexts = []) {
  const looksSecret = /KEY|TOKEN|SECRET|PASSWORD|CREDENTIAL/i;
  const values = Object.entries(env)
    .filter(([name, value]) => looksSecret.test(name) && value && value.length >= 8)
    .map(([, value]) => value);
  for (const text of dotenvTexts) {
    for (const line of String(text).split("\n")) {
      const m = line.match(/^\s*(?:export\s+)?([A-Za-z0-9_]+)\s*=\s*["']?([^"'\n]+)["']?/);
      if (m && looksSecret.test(m[1]) && m[2].trim().length >= 8) values.push(m[2].trim());
    }
  }
  return values;
}
