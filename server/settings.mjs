/* The studio's persisted settings: settings.json in the studio's data
 * folder — the chosen library, recent folders, prompter tokens, the
 * license, and which showcases' terminals ran before. Plain Node, so every
 * mode (the dev servers and the packaged app) shares one file. The folder
 * is the one Electron uses for an app named "Showcase Studio" (its
 * userData), so settings saved by earlier desktop builds carry over.
 *
 * Several studios can run at once on one computer (the installed app, the
 * one Claude Code starts, dev studios, worktrees), and they all share this
 * one file. So:
 *
 *   save ──► read the file ──► merge the change ──► write settings.json.<pid>.tmp
 *                │                                        │
 *                │ missing: start from {}                 └─► rename over settings.json
 *                │ unreadable: try again for a moment,
 *                │ then refuse the save (throw)
 *
 * The rename replaces the file in one step, so another studio never reads
 * half of it. A save never writes over a file it couldn't read: that is how
 * a license key was once lost (issue #102). A plain load that can't read
 * the file returns {} so the studio keeps running. */
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const APP_NAME = "Showcase Studio";

/** The studio's data folder: settings, the speech model, and the list of
 *  running studios. */
export function studioDataDir() {
  const home = os.homedir();
  if (process.platform === "darwin") {
    return path.join(home, "Library", "Application Support", APP_NAME);
  }
  if (process.platform === "win32") {
    return path.join(process.env.APPDATA ?? path.join(home, "AppData", "Roaming"), APP_NAME);
  }
  return path.join(process.env.XDG_CONFIG_HOME ?? path.join(home, ".config"), APP_NAME);
}

/** How many times, and how far apart, an unreadable file is read again. An
 *  older studio still empties the file before refilling it, so a read can
 *  land in between. */
const READ_TRIES = 5;
const READ_PAUSE_MS = 20;

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** settings.json at `file`: { load(), save(patch), path }. patch is an
 *  object of top-level settings, or a function from the current settings
 *  to that object (so a change to one part of a section, such as the
 *  license, is made from the same read that is written back). */
export function settingsFile(file, { tries = READ_TRIES, pauseMs = READ_PAUSE_MS } = {}) {
  /** The settings on disk. {} when there's no file yet. Throws when the
   *  file is there but still can't be read after a few tries. */
  function read() {
    let lastError;
    for (let attempt = 0; attempt < tries; attempt++) {
      if (attempt > 0) pause(pauseMs);
      let text;
      try {
        text = readFileSync(file, "utf8");
      } catch (error) {
        if (error.code === "ENOENT") return {};
        lastError = error;
        continue;
      }
      try {
        const settings = JSON.parse(text);
        if (settings && typeof settings === "object" && !Array.isArray(settings)) return settings;
        lastError = new Error("it doesn't hold a JSON object");
      } catch (error) {
        lastError = error;
      }
    }
    throw new Error(`Couldn't read ${file} (${lastError.message}), so it wasn't changed`, {
      cause: lastError,
    });
  }

  function load() {
    try {
      return read();
    } catch (error) {
      console.warn(error.message);
      return {};
    }
  }

  function save(patch) {
    const current = read();
    const settings = { ...current, ...(typeof patch === "function" ? patch(current) : patch) };
    mkdirSync(path.dirname(file), { recursive: true });
    const temporary = `${file}.${process.pid}.tmp`;
    try {
      writeFileSync(temporary, JSON.stringify(settings, null, 2));
      renameSync(temporary, file);
    } catch (error) {
      rmSync(temporary, { force: true });
      throw error;
    }
    return settings;
  }

  return { load, save, path: file };
}

const defaultFile = () => settingsFile(path.join(studioDataDir(), "settings.json"));

/** The settings, for reading. {} when the file can't be read. */
export const loadSettings = () => defaultFile().load();

/** Saves top-level settings (an object, or a function of the current
 *  settings). Throws rather than write over a file it couldn't read. */
export const saveSettings = (patch) => defaultFile().save(patch);
