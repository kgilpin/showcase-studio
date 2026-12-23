/* The telemetry sender: takes what waits in the outbox and posts it to
 * the telemetry service (docs/telemetry.md, section 3). Every running
 * studio has one (the app, the MCP server, the Linux build): it sends
 * every ~30 s and once more when the studio closes.
 *
 *   outbox.jsonl ──rename──► sending-<pid>-<time>.jsonl     (claimed: no
 *        ▲                          │                        other studio
 *        │ new events               │ leftover claimed files  sends it)
 *        │ start a fresh            │ from a failed or crashed
 *        │ outbox                   │ send are picked up too
 *                                   ▼
 *                     drop what the policy no longer allows
 *                     (a user who subscribed: template events go)
 *                                   │
 *                     sent form: + kind, + device,
 *                     showcase id ──► showcaseKey
 *                                   │
 *                     POST <telemetryUrl>/telemetry, MAX_BATCH at a time
 *                                   │
 *            ┌──────────────────────┼─────────────────────────┐
 *        200 { ids }            4xx: refused             5xx, offline:
 *        ids ──► sent.jsonl     the batch is dropped     the batch stays in
 *        the rest: refused,     (it can't succeed)       the claimed file for
 *        dropped                                         the next round
 *
 * When a round leaves nothing waiting, the outbox has been emptied: the
 * time goes in emptied.json. The license (server/license.mjs) allows a
 * free full-quality export offline only while that was under
 * OFFLINE_DAYS ago.
 *
 * sent.jsonl is what "See what's sent" shows (page-actions.mjs); lines
 * older than SENT_KEEP_DAYS are pruned each round.
 *
 * The outbox holds showcase ids, the user's own text. They never leave
 * the computer: each is sent as showcaseKey = sha256(device + id). Nothing
 * here throws: telemetry must never break the app. */
import {
  existsSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
  appendFileSync,
  mkdirSync,
} from "node:fs";
import path from "node:path";
import { EVENT_TYPES, MAX_BATCH, eventProblem } from "../../src/content/telemetry-rules.mjs";
import { OUTBOX_FILE, SENDING_PREFIX, readEvents, telemetryDir } from "./outbox.mjs";
import { SENT_LOG } from "./page-actions.mjs";
import { showcaseKeyFor } from "../license.mjs";

/* The telemetry service's Function URL (cdk/, the Telemetry Lambda).
 * For now this is the DEV service (ShowcaseLicenseStack-Dev's
 * TelemetryApiUrl). Before a release it becomes PROD_TELEMETRY_URL
 * (docs/telemetry.md, "Turning the free plan on at release"). The license
 * service is prod (LICENSE_URL); /export takes the studio's word that it
 * shares, so the two needn't be the same stack. telemetryUrl in
 * settings.json or TELEMETRY_URL in the environment points a machine
 * elsewhere. */
export const TELEMETRY_URL =
  "https://lxgwynnmnpxq2q6wrc5c5gutuq0scgxi.lambda-url.us-east-1.on.aws/";

/** The prod telemetry service (ShowcaseLicenseStack-Prod's
 *  TelemetryApiUrl), deployed and ready. TELEMETRY_URL becomes this at
 *  release; docs/licensing.md lists every prod and dev address. */
export const PROD_TELEMETRY_URL =
  "https://k6iuduh7maql4hwk2ipqbngneu0erdap.lambda-url.us-east-1.on.aws/";

/** How often a running studio sends. */
export const SEND_EVERY_MS = 30_000;
/** How long sent.jsonl keeps a line. */
export const SENT_KEEP_DAYS = 7;
/** Where the time the outbox was last emptied is kept. */
export const EMPTIED_FILE = "emptied.json";

const DAY = 24 * 60 * 60 * 1000;

/** A showcase's key: sha256(device + showcase id), base64url. Kept in
 *  license.mjs, which sends it to /export. */
export { showcaseKeyFor };

/** One event in sent form, or null when it can't be sent (an unknown
 *  type, or a problem in the sent form). */
export function toSentForm(event, device) {
  const spec = EVENT_TYPES[event?.type];
  if (!spec) return null;
  const { showcase, ...rest } = event;
  const sent = { ...rest, kind: spec.kind, device };
  if (spec.showcase && showcase !== undefined) sent.showcaseKey = showcaseKeyFor(device, showcase);
  if (Array.isArray(event.data?.showcases)) {
    sent.data = {
      ...event.data,
      showcases: event.data.showcases.map((id) => showcaseKeyFor(device, id)),
    };
  }
  return eventProblem(sent, { form: "sent" }) ? null : sent;
}

/** When the outbox was last emptied (ms), from emptied.json. A computer
 *  that has never sent starts its count now, so a new install can export
 *  offline. */
export function lastEmptied(dir = telemetryDir(), now = Date.now) {
  const file = path.join(dir, EMPTIED_FILE);
  try {
    const at = Date.parse(JSON.parse(readFileSync(file, "utf8")).at);
    if (Number.isFinite(at)) return at;
  } catch {
    // none yet, or unreadable: start now
  }
  markEmptied(dir, now());
  return now();
}

function markEmptied(dir, at) {
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, EMPTIED_FILE), JSON.stringify({ at: new Date(at).toISOString() }));
  } catch {
    // the next round tries again
  }
}

/** The service URL: an explicit one, else TELEMETRY_URL in the
 *  environment, else telemetryUrl in settings.json, else the constant. */
export function telemetryUrlFrom({ serviceUrl, env = process.env, settings } = {}) {
  const url = serviceUrl ?? env.TELEMETRY_URL ?? settings?.load?.()?.telemetryUrl ?? TELEMETRY_URL;
  return url ? String(url).replace(/\/+$/, "") : null;
}

/**
 * dir: the telemetry folder. device(): this computer's id (the one the
 * license sends, license.device()). url(): the service's base URL, or
 * null to send nothing. policy(): what may be sent now (telemetryPolicy).
 */
export function createSender({
  dir = telemetryDir(),
  device,
  url,
  policy,
  fetchImpl = fetch,
  now = Date.now,
  pid = process.pid,
  log = () => {},
}) {
  let running = null; // the round in progress, so two never overlap
  let timer = null;

  const claimedFiles = () => {
    try {
      return readdirSync(dir)
        .filter((name) => name.startsWith(SENDING_PREFIX) && name.endsWith(".jsonl"))
        .sort()
        .map((name) => path.join(dir, name));
    } catch {
      return [];
    }
  };

  /** Renames the outbox to a file of this studio's own. Another studio
   *  renaming it first is fine: then there is nothing to claim. */
  function claim() {
    const outbox = path.join(dir, OUTBOX_FILE);
    if (!existsSync(outbox)) return;
    /* Never over a file this studio claimed earlier and still holds. */
    let name = `${SENDING_PREFIX}${pid}-${now()}.jsonl`;
    for (let n = 1; existsSync(path.join(dir, name)); n++) {
      name = `${SENDING_PREFIX}${pid}-${now()}-${n}.jsonl`;
    }
    try {
      renameSync(outbox, path.join(dir, name));
    } catch {
      // another studio claimed it
    }
  }

  /** Posts one batch. "sent" with the ids taken, "refused", or "later". */
  async function post(base, batch) {
    let response;
    try {
      response = await fetchImpl(`${base}/telemetry`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ events: batch }),
      });
    } catch (error) {
      return { result: "later", why: error.message };
    }
    if (response.status >= 500) return { result: "later", why: `status ${response.status}` };
    if (response.status >= 400) return { result: "refused", why: `status ${response.status}` };
    const body = await response.json().catch(() => ({}));
    const ids = Array.isArray(body.ids) ? body.ids : [];
    /* Events the service will never take (a bad shape, text that still
     * looks secret): dropped, and logged with the service's reason. */
    if (Array.isArray(body.rejected) && body.rejected.length > 0) {
      const reasons = [...new Set(body.rejected.map((r) => String(r?.reason ?? "?")))];
      log(
        `studio: the telemetry service refused ${body.rejected.length} events (${reasons.join("; ")})`,
      );
    }
    return { result: "sent", ids: new Set(ids) };
  }

  function recordSent(events) {
    if (events.length === 0) return;
    try {
      appendFileSync(
        path.join(dir, SENT_LOG),
        events.map((event) => `${JSON.stringify(event)}\n`).join(""),
      );
    } catch (error) {
      log(`studio: couldn't record sent events (${error.message})`);
    }
  }

  function pruneSent() {
    const file = path.join(dir, SENT_LOG);
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      return;
    }
    const since = now() - SENT_KEEP_DAYS * DAY;
    const kept = text.split("\n").filter((line) => {
      if (!line.trim()) return false;
      try {
        return Date.parse(JSON.parse(line).at) >= since;
      } catch {
        return false;
      }
    });
    if (kept.length === text.split("\n").filter((line) => line.trim()).length) return;
    try {
      writeFileSync(file, kept.map((line) => `${line}\n`).join(""));
    } catch {
      // pruned next round
    }
  }

  /** Sends one claimed file. True when nothing of it is left. */
  async function sendFile(file, base, id, allowed) {
    const events = readEvents(file);
    const waiting = [];
    for (const event of events) {
      if (!allowed[EVENT_TYPES[event.type]?.kind]) continue; // the policy changed: dropped
      const sent = toSentForm(event, id);
      if (sent) waiting.push(sent);
    }
    const left = [];
    for (let start = 0; start < waiting.length; start += MAX_BATCH) {
      const batch = waiting.slice(start, start + MAX_BATCH);
      if (left.length > 0) {
        left.push(...batch); // the service is away: don't knock again this round
        continue;
      }
      const answer = await post(base, batch);
      if (answer.result === "sent") {
        recordSent(batch.filter((event) => answer.ids.has(event.id)));
      } else if (answer.result === "refused") {
        log(`studio: the telemetry service refused ${batch.length} events (${answer.why})`);
      } else {
        left.push(...batch);
      }
    }
    try {
      if (left.length === 0) {
        rmSync(file, { force: true });
      } else if (left.length < events.length) {
        /* Only what is left stays in the file, as the original outbox
         * lines, so the next round reads it like any other. */
        const ids = new Set(left.map((event) => event.id));
        writeFileSync(
          file,
          events
            .filter((event) => ids.has(event.id))
            .map((event) => `${JSON.stringify(event)}\n`)
            .join(""),
        );
      }
    } catch {
      // the next round sees the file again; the server ignores repeats
    }
    return left.length === 0;
  }

  async function round() {
    pruneSent();
    const base = url()?.replace(/\/+$/, "");
    if (!base) return { sent: false, empty: false, why: "no telemetry service" };
    let id;
    try {
      id = device();
    } catch {
      return { sent: false, empty: false, why: "no device id" };
    }
    claim();
    const allowed = policy();
    let empty = true;
    for (const file of claimedFiles()) {
      if (!(await sendFile(file, base, id, allowed))) empty = false;
    }
    /* Emptied only when no file is left at all, including one another
     * studio claimed meanwhile and a new outbox. */
    if (empty && claimedFiles().length === 0 && !existsSync(path.join(dir, OUTBOX_FILE))) {
      markEmptied(dir, now());
    }
    return { sent: true, empty };
  }

  /** Sends everything waiting now. Resolves with { sent, empty }: empty
   *  when nothing is left waiting. Never rejects. */
  function flush() {
    if (!running) {
      running = round()
        .catch((error) => {
          log(`studio: telemetry send failed (${error.message})`);
          return { sent: false, empty: false, why: error.message };
        })
        .finally(() => {
          running = null;
        });
    }
    return running;
  }

  return {
    flush,
    /** Sends every `everyMs` until stop(). */
    start(everyMs = SEND_EVERY_MS) {
      clearInterval(timer);
      timer = setInterval(() => void flush(), everyMs);
      timer.unref?.();
      void flush();
    },
    /** Stops the timer and sends what's waiting one last time. */
    async stop() {
      clearInterval(timer);
      timer = null;
      await running;
      await flush();
    },
    lastEmptied: () => lastEmptied(dir, now),
    /** Whether there is a service to send to at all. */
    configured: () => Boolean(url()),
  };
}
