import { describe, expect, it } from "vitest";
import {
  GRAPHIC_MODULES,
  graphicImports,
  importProblem,
  isSharedGraphicFile,
  localImportName,
} from "./graphic-imports-rules.mjs";
import { GRAPHIC_RUNTIME_MODULES } from "./graphics-runtime";

describe("graphicImports", () => {
  it("finds every kind of import, each once", () => {
    const source = [
      'import { Phone } from "./_shared";',
      "import * as React from 'react';",
      'import "./_styles.css";',
      'export { Frame } from "./_frame";',
      'import type { Props } from "./_types";',
      'const x = require("lodash");',
      'import {\n  a,\n  b,\n} from "./_shared";',
    ].join("\n");
    expect(graphicImports(source)).toEqual([
      "./_shared",
      "react",
      "./_styles.css",
      "./_frame",
      "./_types",
      "lodash",
    ]);
  });

  it("finds nothing in a graphic with no imports", () => {
    expect(graphicImports("export default () => <div>import from here</div>;")).toEqual([]);
  });
});

describe("localImportName", () => {
  it("names a file in the same folder, and nothing else", () => {
    expect(localImportName("./_shared")).toBe("_shared");
    expect(localImportName("./_shared.tsx")).toBe("_shared.tsx");
    expect(localImportName("../other/_shared")).toBeUndefined();
    expect(localImportName("./sub/_shared")).toBeUndefined();
    expect(localImportName("react")).toBeUndefined();
  });
});

describe("importProblem", () => {
  const exists = (name: string) => name === "_shared";
  it("allows react, the graphics kit and a file that is there", () => {
    expect(importProblem("flow", "react", exists)).toBeUndefined();
    expect(importProblem("flow", "studio", exists)).toBeUndefined();
    expect(importProblem("flow", "./_shared", exists)).toBeUndefined();
  });

  it("says what a graphic can import when it imports a package", () => {
    expect(importProblem("flow", "lodash", exists)).toBe(
      'Graphic "flow" imports "lodash". A graphic can import only react, studio and files in its own graphics/ folder, as "./_name".',
    );
    expect(importProblem("flow", "../../src/x", exists)).toContain("can import only");
  });

  it("says when the file isn't there", () => {
    expect(importProblem("flow", "./_shard", exists)).toBe(
      'Graphic "flow" imports "./_shard", and there is no such file in graphics/.',
    );
  });
});

describe("isSharedGraphicFile", () => {
  it("is a name starting with _", () => {
    expect(isSharedGraphicFile("_shared")).toBe(true);
    expect(isSharedGraphicFile("_shared.tsx")).toBe(true);
    expect(isSharedGraphicFile("flow")).toBe(false);
    expect(isSharedGraphicFile(undefined)).toBe(false);
  });
});

describe("the page's graphics runtime", () => {
  it("supplies every package a graphic may import, and no other", () => {
    expect(Object.keys(GRAPHIC_RUNTIME_MODULES).sort()).toEqual([...GRAPHIC_MODULES].sort());
  });
});
