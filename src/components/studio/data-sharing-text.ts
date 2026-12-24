/* The words the page uses about data sharing, from docs/telemetry.md,
 * section 5 ("Words in the app"), in one place so the settings, the
 * first-run notice, the Export menu and the "See what's sent" page say
 * the same thing. Never the word "telemetry": that's the name in code.
 *
 *   where                        words
 *   --------------------------   ------------------------------------------
 *   settings, free plan          TEMPLATES.free, DIAGNOSTICS.free, FREE_FOOT
 *   settings, subscriber         TEMPLATES.subscriber, DIAGNOSTICS.subscriber
 *   first run, free plan         FIRST_RUN
 *   Export menu, Full quality    FULL_QUALITY_NOTE
 *   a free export, offline       OFFLINE_QUEUED
 *   refused after 7 days offline SHARING_REQUIRED */

export const SECTION_TITLE = "Data sharing";

export const TEMPLATES = {
  label: "Help improve templates",
  free: {
    state: "On with the free plan",
    detail:
      "Sends your prompts to Claude while you work on a showcase, how you changed it from its " +
      "template, and any templates you write. Secrets and personal details are removed first. " +
      "We use it to make the templates better.",
  },
  subscriber: {
    state: "Off for subscribers",
    detail: "Your prompts and showcases are never sent.",
  },
};

export const DIAGNOSTICS = {
  label: "Send diagnostics",
  free: {
    state: "On with the free plan",
    detail:
      "Sends errors, failed exports and which features you use. Never your showcases or your prompts.",
  },
  subscriber: {
    detail:
      "Sends errors, failed exports and which features you use. Never your showcases or your " +
      "prompts. It helps us fix the app for everyone.",
  },
};

export const FREE_FOOT = "Subscribers can turn these off.";

/* The ID events are stored under, for a request about the user's data
 * (the Privacy page, "Your rights", tells them to copy it from here). */
export const COMPUTER_ID = {
  label: "This computer's ID",
  detail: "To ask for a copy of your data, or to have it deleted, include this ID in your email.",
};
export const SEE_SENT = "See what's sent";

export const FIRST_RUN =
  "Showcase Studio is free. In return, it shares your prompts to Claude while you work on a " +
  "showcase, how you changed it from its template, any templates you write, and diagnostics. " +
  "Secrets and personal details are removed first. We use this to make the templates and the " +
  "app better. Subscribe to keep it all private.";

export const FULL_QUALITY_NOTE = "Free: shares this showcase's changes and prompts.";

export const OFFLINE_QUEUED =
  "You're offline. This showcase's changes will be shared when you're back online.";

export const SHARING_REQUIRED =
  "The free plan needs to share what's waiting before it can export at full quality, and the " +
  "studio hasn't been online for 7 days. Connect and try again, or subscribe to export without " +
  "sharing.";

/** The error code a free full-quality export fails with after 7 days
 *  without reaching the service (server/license.mjs). */
export const SHARING_REQUIRED_CODE = "sharing-required";
