import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  exportOutputPath,
  latestExports,
  moveIntoPlace,
  partialPath,
  revealCommand,
} from "./export-output.mjs";

const dirs = [];
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

function outDir() {
  const dir = mkdtempSync(path.join(tmpdir(), "export-output-"));
  dirs.push(dir);
  return dir;
}

/** Writes `text` under the partial name and moves it into place. */
function finish(dir, name, text) {
  const final = path.join(dir, name);
  const partial = partialPath(final);
  writeFileSync(partial, text);
  return moveIntoPlace(partial, final);
}

const read = (dir, name) => readFileSync(path.join(dir, name), "utf8");

describe("moving a finished export into place", () => {
  it("keeps only the newest beside it, and older ones numbered in history/", () => {
    const dir = outDir();
    finish(dir, "nova_draft.mp4", "first");
    finish(dir, "nova_draft.mp4", "second");
    finish(dir, "nova_draft.mp4", "third");
    expect(readdirSync(dir).sort()).toEqual(["history", "nova_draft.mp4"]);
    expect(readdirSync(path.join(dir, "history")).sort()).toEqual([
      "nova_draft.1.mp4",
      "nova_draft.2.mp4",
    ]);
    expect(read(dir, "nova_draft.mp4")).toBe("third");
    expect(read(dir, "history/nova_draft.1.mp4")).toBe("second");
    expect(read(dir, "history/nova_draft.2.mp4")).toBe("first");
  });

  it("leaves other exports' numbers alone", () => {
    const dir = outDir();
    finish(dir, "nova.mp4", "full");
    finish(dir, "nova_draft.mp4", "draft 1");
    finish(dir, "nova_draft.mp4", "draft 2");
    finish(dir, "nova.mp4", "full 2");
    expect(readdirSync(dir).sort()).toEqual(["history", "nova.mp4", "nova_draft.mp4"]);
    expect(readdirSync(path.join(dir, "history")).sort()).toEqual([
      "nova.1.mp4",
      "nova_draft.1.mp4",
    ]);
    expect(read(dir, "history/nova.1.mp4")).toBe("full");
  });

  it("moves numbered copies an earlier studio left beside it into history/", () => {
    const dir = outDir();
    writeFileSync(path.join(dir, "nova.mp4"), "a");
    writeFileSync(path.join(dir, "nova.1.mp4"), "b");
    writeFileSync(path.join(dir, "nova.3.mp4"), "c");
    finish(dir, "nova.mp4", "new");
    expect(readdirSync(dir).sort()).toEqual(["history", "nova.mp4"]);
    expect(readdirSync(path.join(dir, "history")).sort()).toEqual([
      "nova.1.mp4",
      "nova.2.mp4",
      "nova.3.mp4",
    ]);
    expect(read(dir, "history/nova.1.mp4")).toBe("a");
    expect(read(dir, "history/nova.2.mp4")).toBe("b");
    expect(read(dir, "history/nova.3.mp4")).toBe("c");
  });

  it("numbers folders too: screens, history/screens.1", () => {
    const dir = outDir();
    for (const shot of ["one", "two"]) {
      const final = path.join(dir, "screens");
      const partial = partialPath(final, { isDir: true });
      mkdirSync(partial);
      writeFileSync(path.join(partial, "01-intro.png"), shot);
      moveIntoPlace(partial, final);
    }
    expect(readdirSync(dir).sort()).toEqual(["history", "screens"]);
    expect(read(dir, "screens/01-intro.png")).toBe("two");
    expect(read(dir, "history/screens.1/01-intro.png")).toBe("one");
  });

  it("writes partials under a hidden name that keeps the extension", () => {
    expect(path.basename(partialPath("/x/nova_43.mp4"))).toBe(".nova_43.partial.mp4");
    expect(path.basename(partialPath("/x/screens", { isDir: true }))).toBe(".screens.partial");
  });
});

describe("the newest export of each kind", () => {
  it("names each kind's file the way the exporter writes it", () => {
    expect(exportOutputPath("/e", "video", "nova")).toBe(path.join("/e", "nova.mp4"));
    expect(exportOutputPath("/e", "video-draft", "nova")).toBe(path.join("/e", "nova_draft.mp4"));
    expect(exportOutputPath("/e", "video-43", "nova")).toBe(path.join("/e", "nova_43.mp4"));
    expect(exportOutputPath("/e", "video-43-draft", "nova")).toBe(
      path.join("/e", "nova_43_draft.mp4"),
    );
    expect(exportOutputPath("/e", "screens-43", "nova")).toBe(path.join("/e", "screens-43"));
    expect(exportOutputPath("/e", "script", "nova")).toBe(path.join("/e", "nova_script.txt"));
    expect(exportOutputPath("/e", "../x", "nova")).toBeNull();
  });

  it("lists only the kinds there are, with sizes, leaving out history", () => {
    const dir = outDir();
    expect(latestExports(dir, "nova")).toEqual([]);
    finish(dir, "nova_43_draft.mp4", "old");
    finish(dir, "nova_43_draft.mp4", "newer");
    mkdirSync(path.join(dir, "screens-43"));
    writeFileSync(path.join(dir, "screens-43", "01.png"), "1234");
    writeFileSync(path.join(dir, "screens-43", "02.png"), "56");
    const found = latestExports(dir, "nova");
    expect(found.map(({ kind, folder, bytes }) => ({ kind, folder, bytes }))).toEqual([
      { kind: "video-43-draft", folder: false, bytes: 5 },
      { kind: "screens-43", folder: true, bytes: 6 },
    ]);
    expect(found[0].file).toBe(path.join(dir, "nova_43_draft.mp4"));
    expect(Date.parse(found[0].modifiedAt)).not.toBeNaN();
  });
});

describe("revealing an export", () => {
  it("selects a file, or opens a folder, in each platform's file manager", () => {
    expect(revealCommand("/e/nova.mp4", { platform: "darwin" })).toEqual([
      "open",
      ["-R", "/e/nova.mp4"],
    ]);
    expect(revealCommand("/e/screens", { platform: "darwin", isDir: true })).toEqual([
      "open",
      ["/e/screens"],
    ]);
    expect(revealCommand("C:\\e\\nova.mp4", { platform: "win32" })).toEqual([
      "explorer",
      ["/select,C:\\e\\nova.mp4"],
    ]);
    expect(revealCommand("/e/nova.mp4", { platform: "linux" })).toEqual(["xdg-open", ["/e"]]);
  });
});
