/* The page's telemetry actions (POST /studio/api/<action>, wired into
 * ACTIONS in server/studio-server.mjs): the settings' Data sharing
 * section and the "See what's sent" page (docs/telemetry.md, section 5).
 *
 *   telemetry-settings     what is shared now: { policy, subscriber,
 *                          diagnostics, device } — diagnostics is the
 *                          subscriber's own switch, shown on the free plan
 *                          as locked on; device is this computer's ID as
 *                          events name it, which a request about the
 *                          user's data needs (the Privacy page, "Your
 *                          rights"). The outbox holds events without it.
 *   telemetry-diagnostics  { on } — saves the subscriber's switch; on the
 *                          free plan it's refused, since the plan sets it
 *   telemetry-sent         the last SHOWN_DAYS of events: { waiting, sent },
 *                          each newest first, as plain events. waiting is
 *                          the outbox and any file a send has claimed;
 *                          sent is SENT_LOG, which the sender appends to
 *                          when the server confirms a batch (sent form, so
 *                          the user sees exactly what left the computer). */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  OUTBOX_FILE,
  SENDING_PREFIX,
  readEvents,
  telemetryDir,
  telemetryPolicy,
} from "./outbox.mjs";

/** Where the sender records what the server confirmed, in sent form. */
export const SENT_LOG = "sent.jsonl";
/** How far back "See what's sent" goes. */
export const SHOWN_DAYS = 7;

const DAY = 24 * 60 * 60 * 1000;

/* Sent events are in sent form, which readEvents (outbox form) would
 * skip, so the sent log is read plainly. */
function readJsonLines(file) {
  try {
    return readFileSync(file, "utf8")
      .split("\n")
      .filter((line) => line.trim())
      .flatMap((line) => {
        try {
          return [JSON.parse(line)];
        } catch {
          return [];
        }
      });
  } catch {
    return [];
  }
}

export function telemetryActions({
  settings,
  device = () => null,
  dir = telemetryDir(),
  env = process.env,
  now = Date.now,
}) {
  const subscriberOf = (saved) => Boolean(saved?.license?.key && saved?.license?.lastCheck?.valid);

  return {
    "telemetry-settings": () => {
      const saved = settings.load();
      return {
        ok: true,
        policy: telemetryPolicy(saved, env),
        subscriber: subscriberOf(saved),
        diagnostics: saved?.telemetry?.diagnostics !== false,
        device: device() ?? null,
      };
    },
    "telemetry-diagnostics": ({ on } = {}) => {
      if (typeof on !== "boolean") return { ok: false, error: "Send on: true or on: false" };
      if (!subscriberOf(settings.load())) {
        return { ok: false, error: "On the free plan, diagnostics are part of the plan." };
      }
      settings.save((current) => ({ telemetry: { ...current.telemetry, diagnostics: on } }));
      return { ok: true, diagnostics: on };
    },
    "telemetry-sent": () => {
      const since = now() - SHOWN_DAYS * DAY;
      const recent = (event) => Date.parse(event.at) >= since;
      const newestFirst = (a, b) => b.at.localeCompare(a.at);
      let files = [];
      try {
        files = readdirSync(dir).filter(
          (name) =>
            name === OUTBOX_FILE || (name.startsWith(SENDING_PREFIX) && name.endsWith(".jsonl")),
        );
      } catch {
        // no telemetry folder yet
      }
      const waiting = files.flatMap((name) => readEvents(path.join(dir, name)));
      const sent = readJsonLines(path.join(dir, SENT_LOG));
      return {
        ok: true,
        days: SHOWN_DAYS,
        waiting: waiting.filter(recent).sort(newestFirst),
        sent: sent.filter(recent).sort(newestFirst),
      };
    },
  };
}
