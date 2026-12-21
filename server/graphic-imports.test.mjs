import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  compileGraphic,
  graphicFiles,
  graphicImportWarnings,
  graphicVersion,
} from "./graphic-imports.mjs";
import { graphicTimingWarnings } from "./graphic-timing.mjs";

let root;
let graphics;
const write = (name, text) => writeFileSync(path.join(graphics, name), text);

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "graphic-imports-"));
  graphics = path.join(root, "demo", "graphics");
  mkdirSync(graphics, { recursive: true });
  write(
    "_shared.tsx",
    'import { Frame } from "./_frame";\nexport const Phone = () => <Frame>phone</Frame>;\n',
  );
  write(
    "_frame.tsx",
    "export const Frame = ({ children }) => <div className='frame'>{children}</div>;\n",
  );
  write("before.tsx", 'import { Phone } from "./_shared";\nexport default () => <Phone />;\n');
  write("plain.tsx", "export default () => <em>plain</em>;\n");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("graphicFiles", () => {
  it("follows a graphic's imports through every shared file it reaches", () => {
    const { files, problems } = graphicFiles(graphics, path.join(graphics, "before.tsx"));
    expect(files.map((file) => path.basename(file))).toEqual([
      "before.tsx",
      "_shared.tsx",
      "_frame.tsx",
    ]);
    expect(problems).toEqual([]);
  });
});

describe("graphicVersion", () => {
  it("is the newest of the graphic and the files it imports", () => {
    const old = new Date("2026-01-01T00:00:00Z");
    const newer = new Date("2026-06-01T00:00:00Z");
    for (const name of ["before.tsx", "_shared.tsx", "plain.tsx"]) {
      utimesSync(path.join(graphics, name), old, old);
    }
    utimesSync(path.join(graphics, "_frame.tsx"), newer, newer);
    expect(graphicVersion(graphics, path.join(graphics, "before.tsx"))).toBe(newer.getTime());
    expect(graphicVersion(graphics, path.join(graphics, "plain.tsx"))).toBe(old.getTime());
  });
});

describe("compileGraphic", () => {
  it("bundles the shared files in and leaves react to the page", async () => {
    const code = await compileGraphic(graphics, path.join(graphics, "before.tsx"));
    expect(code).toContain("phone");
    expect(code).toContain("frame");
    expect(code).toContain('require("react/jsx-runtime")');
    expect(code).not.toContain("./_shared");
  });

  it("leaves the graphics kit to the page too", async () => {
    write(
      "kit.tsx",
      'import { Device } from "studio";\nexport default () => <Device kind="phone" />;\n',
    );
    const code = await compileGraphic(graphics, path.join(graphics, "kit.tsx"));
    expect(code).toContain('require("studio")');
    expect(graphicFiles(graphics, path.join(graphics, "kit.tsx")).problems).toEqual([]);
  });

  it("refuses a package other than react, saying what a graphic can import", async () => {
    write("bad.tsx", 'import pad from "left-pad";\nexport default () => <em>{pad}</em>;\n');
    await expect(compileGraphic(graphics, path.join(graphics, "bad.tsx"))).rejects.toThrow(
      /bad\.tsx:1:\d+: Graphic "bad" imports "left-pad"\. A graphic can import only react/,
    );
  });

  it("refuses a file outside graphics/", async () => {
    writeFileSync(path.join(root, "demo", "outside.tsx"), "export const x = 1;\n");
    write("escape.tsx", 'import { x } from "../outside";\nexport default () => <em>{x}</em>;\n');
    await expect(compileGraphic(graphics, path.join(graphics, "escape.tsx"))).rejects.toThrow(
      /can import only react/,
    );
  });
});

describe("graphicImportWarnings", () => {
  it("warns on the scene whose graphic or overlay imports what it can't", () => {
    write("broken.tsx", 'import { Phone } from "./_shard";\nexport default () => <Phone />;\n');
    writeFileSync(
      path.join(root, "demo", "showcase.yaml"),
      [
        "meta: {title: Demo}",
        "scenes:",
        "  - {id: fine, media: {kind: graphic, graphic: before}}",
        "  - {id: broken, media: {kind: graphic, graphic: broken}}",
        "  - {id: over, media: {kind: image, asset: shot, overlay: broken}}",
        "  - {id: shared, media: {kind: graphic, graphic: _shared}}",
      ].join("\n"),
    );
    expect(graphicImportWarnings(root, "demo")).toEqual(
      ["broken", "over"].map((sceneId) => ({
        showcaseId: "demo",
        sceneId,
        message: 'Graphic "broken" imports "./_shard", and there is no such file in graphics/.',
      })),
    );
  });

  it("says nothing about a showcase that doesn't parse", () => {
    writeFileSync(path.join(root, "demo", "showcase.yaml"), "scenes: [");
    expect(graphicImportWarnings(root, "demo")).toEqual([]);
  });
});

describe("graphicTimingWarnings with shared files", () => {
  it("reads the caption starts a shared file waits for", () => {
    write(
      "_timed.tsx",
      "export const css = `.a { animation-delay: var(--caption-gone-start) }`;\n",
    );
    write(
      "timed.tsx",
      'import { css } from "./_timed";\nexport default () => <style>{css}</style>;\n',
    );
    writeFileSync(
      path.join(root, "demo", "showcase.yaml"),
      "scenes:\n  - {id: one, captions: [{text: Hi}], media: {kind: graphic, graphic: timed}}\n",
    );
    expect(graphicTimingWarnings(root, "demo")).toEqual([
      {
        showcaseId: "demo",
        sceneId: "one",
        message: expect.stringContaining("no caption in this scene has id: gone"),
      },
    ]);
  });
});
