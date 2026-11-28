import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { settingsFile } from "./settings.mjs";

/* Every test works on a settings.json in its own temporary folder, never
 * the real one in the studio's data folder. */
let dir;
const newFile = () => {
  dir = mkdtempSync(path.join(os.tmpdir(), "settings-test-"));
  return path.join(dir, "settings.json");
};
afterEach(() => {
  vi.restoreAllMocks();
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

const KEY = "SS-AAAA-BBBB-CCCC-DDDD";
const full = {
  showcasesDir: "/Users/someone/Showcases",
  license: { key: KEY, lastCheck: { valid: true, status: "active" } },
};

/** What license.mjs saves after a check: the license section, merged into
 *  the license the save reads. */
const licenseCheck = (current) => ({
  license: { ...current.license, free: { used: 0, limit: 2 }, offlineUsed: 0 },
});

describe("settingsFile", () => {
  it("starts from nothing when there's no file yet", () => {
    const file = path.join(newFile(), "..", "more", "settings.json");
    const settings = settingsFile(file);
    expect(settings.load()).toEqual({});
    settings.save({ autoBuild: false });
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ autoBuild: false });
  });

  it("merges a change into what's there and leaves no temporary file", () => {
    const file = newFile();
    writeFileSync(file, JSON.stringify(full));
    const settings = settingsFile(file);
    settings.save({ autoCommit: true });
    settings.save(licenseCheck);
    expect(settings.load()).toEqual({
      ...full,
      autoCommit: true,
      license: { ...full.license, free: { used: 0, limit: 2 }, offlineUsed: 0 },
    });
    expect(readdirSync(dir)).toEqual(["settings.json"]);
  });

  it("keeps the license key when the file is half-written as the save starts", async () => {
    const file = newFile();
    const text = JSON.stringify(full, null, 2);
    // Another studio has emptied the file and written only part of it…
    writeFileSync(file, text.slice(0, text.indexOf(KEY) + 5));
    // …and finishes a moment later, in its own process.
    const other = spawn(process.execPath, [
      "-e",
      `setTimeout(() => require("fs").writeFileSync(${JSON.stringify(file)}, ${JSON.stringify(text)}), 100)`,
    ]);
    const done = new Promise((resolve) => other.on("exit", resolve));
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const saved = settingsFile(file, { tries: 250, pauseMs: 20 }).save(licenseCheck);
    await done;

    expect(saved.license.key).toBe(KEY);
    expect(JSON.parse(readFileSync(file, "utf8")).license).toMatchObject({
      key: KEY,
      lastCheck: { valid: true },
      offlineUsed: 0,
    });
  });

  it("refuses to save over a file it can't read, and leaves it as it was", () => {
    const file = newFile();
    writeFileSync(file, '{"license": {"key": "SS-');
    const settings = settingsFile(file, { tries: 3, pauseMs: 1 });
    expect(() => settings.save(licenseCheck)).toThrow(/Couldn't read .*settings\.json/);
    expect(readFileSync(file, "utf8")).toBe('{"license": {"key": "SS-');
    expect(readdirSync(dir)).toEqual(["settings.json"]);
  });

  it("refuses a file that holds something other than an object", () => {
    const file = newFile();
    writeFileSync(file, "[1, 2]");
    expect(() => settingsFile(file, { tries: 1 }).save({ autoBuild: true })).toThrow(
      /doesn't hold a JSON object/,
    );
    expect(readFileSync(file, "utf8")).toBe("[1, 2]");
  });

  it("reads an unreadable file as empty, with a warning, so the studio keeps running", () => {
    const file = newFile();
    writeFileSync(file, "not json");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(settingsFile(file, { tries: 2, pauseMs: 1 }).load()).toEqual({});
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/Couldn't read/));
  });
});
