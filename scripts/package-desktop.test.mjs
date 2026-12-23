/* The packaged builds carry only the src files package-files.mjs lists.
 * A server or shell module that imports any other src file works from
 * source and in every test, then stops the packaged studio from starting.
 * The Windows build would catch it, but that runs only for releases; this
 * catches it on every pull request. */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SHARED_SRC } from "./package-files.mjs";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/** The src paths (relative to src/) that `file` imports. */
function srcImports(file) {
  const text = readFileSync(file, "utf8");
  const found = [];
  for (const [, spec] of text.matchAll(/(?:from|import)\s*\(?\s*["'](\.[^"']+)["']/g)) {
    const target = path.resolve(path.dirname(file), spec);
    const fromSrc = path.relative(path.join(root, "src"), target);
    if (!fromSrc.startsWith("..")) found.push(fromSrc.split(path.sep).join("/"));
  }
  return found;
}

/** The modules in `dir` and every folder inside it, less tests. */
function modulesIn(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : modulesIn(file);
    return /\.m?js$/.test(entry.name) && !/\.test\./.test(entry.name) ? [file] : [];
  });
}

/** Every src file the packaged app loads: imported by a module anywhere
 *  in server/ or electron/ (server/telemetry/ included), or by one of
 *  those src files in turn. */
function srcNeeded() {
  const needed = new Set();
  const queue = [];
  for (const dir of ["server", "electron"]) queue.push(...modulesIn(path.join(root, dir)));
  while (queue.length) {
    for (const shared of srcImports(queue.pop())) {
      if (needed.has(shared)) continue;
      needed.add(shared);
      queue.push(path.join(root, "src", shared));
    }
  }
  return needed;
}

describe("package-files.mjs", () => {
  it("copies every src file the studio server and the shell import", () => {
    const packaged = new Set(SHARED_SRC);
    const missing = [...srcNeeded()].filter((file) => !packaged.has(file));
    expect(missing).toEqual([]);
  });
});
