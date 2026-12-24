/* A running studio's telemetry: its sender, and the diagnostic events it
 * writes (docs/telemetry.md, section 2, "Diagnostics").
 *
 *   createStudio ──► createStudioTelemetry ──┬─ sender: every ~30 s, and on close
 *                                            │  (server/telemetry/sender.mjs)
 *                                            └─ emit() into the outbox:
 *
 *   studio_started   once, as the studio starts: versions, OS, mode
 *   export_finished  an export job ends well: its kind, how long it took
 *   export_failed    an export job fails or is cancelled
 *   build_failed     a voice or media build fails
 *   error            an error reaches the page or the server's 500 answer
 *   feature_used     a page action ("page:<action>") or an MCP tool
 *                    ("tool:<name>"), at most once per name per day;
 *                    the dates are kept in features.json in the
 *                    telemetry folder, so every studio shares them
 *
 * Messages go through cleanMessage (src/content/telemetry-clean.mjs):
 * paths are cut to their file names and secrets are taken out. Nothing
 * here throws: telemetry must never break the app.
 *
 * SHOWCASE_STUDIO_TELEMETRY=off in the environment turns all of it off.
 * The tests set it (server/test-setup.mjs), so they never write to this
 * computer's outbox. */
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { cleanMessage } from "../../src/content/telemetry-clean.mjs";
import { emit as emitToOutbox, makeEvent, telemetryDir, telemetryPolicy } from "./outbox.mjs";
import { createSender, telemetryUrlFrom } from "./sender.mjs";

export const FEATURES_FILE = "features.json";
/** The longest a closing studio waits for its last send. */
export const CLOSE_WAIT_MS = 3000;

/** Whether the environment turned telemetry off. */
export const telemetryOff = (env = process.env) =>
  String(env.SHOWCASE_STUDIO_TELEMETRY ?? "").toLowerCase() === "off";

const NAME = /^[A-Za-z0-9][A-Za-z0-9_.:@/#-]{0,127}$/;

/** A word of a progress label that is safe to send as a step name: its
 *  first word, letters only ("voicing caption 3/9…" → "voicing"). A
 *  label can hold a showcase's id, so nothing past the first word goes. */
export function stepName(label) {
  const word = /^[a-z]+/i.exec(String(label ?? "").trim())?.[0];
  return word ? word.toLowerCase() : "unknown";
}

/** An error's code as a name: error.code when it is one, else "error". */
const codeOf = (error) =>
  typeof error?.code === "string" && NAME.test(error.code) ? error.code : "error";

const cleaned = (message) => cleanMessage(String(message ?? "")).text.slice(0, 500);

/** Which voice provider a build's error names, if any. */
const providerOf = (message) =>
  /elevenlabs/i.test(message) ? "elevenlabs" : /polly|aws/i.test(message) ? "polly" : undefined;

/**
 * settings: { load() } (server/settings.mjs). appVersion: the studio's.
 * mode: desktop, plugin, browser or linux. device(): this computer's id
 * (license.device()).
 */
export function createStudioTelemetry({
  settings,
  appVersion,
  mode = "browser",
  pluginVersion,
  device,
  dir = telemetryDir(),
  env = process.env,
  fetchImpl = fetch,
  now = Date.now,
  log = () => {},
}) {
  const off = telemetryOff(env);
  const policy = () => telemetryPolicy(settings.load(), env);

  const sender = createSender({
    dir,
    device,
    url: () => (off ? null : telemetryUrlFrom({ env, settings })),
    policy,
    fetchImpl,
    now,
    log,
  });

  /** Writes one event to the outbox. Returns why not, or null. */
  function emit(type, { showcase, session, data } = {}) {
    if (off) return "off";
    const event = makeEvent(type, {
      appVersion,
      showcase,
      session,
      data,
      now: new Date(now()),
    });
    const problem = emitToOutbox(event, { dir, policy: policy() });
    if (problem && problem !== "not allowed") log(`studio: telemetry event ${type}: ${problem}`);
    return problem;
  }

  /* ---------- feature_used, once per name per day ---------- */

  const today = () => new Date(now()).toISOString().slice(0, 10);
  function featureUsed(feature) {
    if (off || !NAME.test(String(feature))) return;
    const file = path.join(dir, FEATURES_FILE);
    let dates = {};
    try {
      dates = JSON.parse(readFileSync(file, "utf8")) ?? {};
    } catch {
      // none yet
    }
    if (dates[feature] === today()) return;
    if (emit("feature_used", { data: { feature } })) return;
    /* Only today's dates are kept: an older one means "not yet today". */
    const kept = Object.fromEntries(Object.entries(dates).filter(([, day]) => day === today()));
    kept[feature] = today();
    try {
      mkdirSync(dir, { recursive: true });
      const temp = `${file}.${process.pid}.tmp`;
      writeFileSync(temp, JSON.stringify(kept));
      renameSync(temp, file);
    } catch {
      // sent again later today at worst
    }
  }

  /* ---------- exports and builds ---------- */

  const startedAt = new Map(); // export job id → when it started

  /** An export job's status, on every change (server/export-jobs.mjs). */
  function exportChanged(status) {
    if (status.status === "running") {
      if (!startedAt.has(status.jobId)) startedAt.set(status.jobId, now());
      return;
    }
    const began = startedAt.get(status.jobId);
    startedAt.delete(status.jobId);
    const exportKind = NAME.test(String(status.kind)) ? status.kind : "unknown";
    if (status.status === "done") {
      emit("export_finished", {
        data: { exportKind, ms: Math.max(0, Math.round(now() - (began ?? now()))) },
      });
    } else if (status.status === "failed" || status.status === "canceled") {
      emit("export_failed", {
        data: {
          exportKind,
          step: stepName(status.progress),
          code: status.code && NAME.test(status.code) ? status.code : status.status,
          message: cleaned(status.error),
          ...(status.status === "canceled" && { cancelled: 1 }),
        },
      });
    }
  }

  /** A build job's status, on every change. */
  function buildChanged(status) {
    if (status.status !== "failed") return;
    const provider = providerOf(String(status.error ?? ""));
    emit("build_failed", {
      data: {
        step: stepName(status.progress),
        ...(provider && { provider }),
        code: status.kind === "voiceover" ? "voiceover" : "build",
        message: cleaned(status.error),
      },
    });
  }

  /** An error that reached the page or a 500 answer. where: "page" or a
   *  server module's name. */
  function error(where, problem) {
    emit("error", {
      data: {
        where: NAME.test(String(where)) ? where : "unknown",
        code: codeOf(problem),
        message: cleaned(problem?.message ?? problem),
      },
    });
  }

  return {
    sender,
    emit,
    featureUsed,
    exportChanged,
    buildChanged,
    error,
    /** Writes studio_started and starts sending. */
    start() {
      if (off) return;
      emit("studio_started", {
        data: {
          ...(pluginVersion && NAME.test(pluginVersion) && { pluginVersion }),
          os: os.platform(),
          arch: os.arch(),
          mode,
        },
      });
      sender.start();
    },
    /** Stops the timer and sends what's waiting once more, waiting at
     *  most CLOSE_WAIT_MS: a studio never hangs on quit for it. */
    close: () =>
      Promise.race([sender.stop(), new Promise((resolve) => setTimeout(resolve, CLOSE_WAIT_MS))]),
  };
}
