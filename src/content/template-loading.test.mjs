import { beforeAll, describe, expect, it } from "vitest";
import { listTemplates, starterShowcaseYaml } from "../../server/showcase-templates.mjs";
import { loadFromSource, showcaseErrors, showcasesReady, showcaseWarnings } from "./showcases";

/* A new showcase made from each shipped template, through the loader the
 * page uses: it loads, and nothing in it warns before anyone edits it,
 * its placeholder titles included. */

/* The module loads the bundled library on import; let that finish so it
 * can't land on top of a test's load. */
beforeAll(() => showcasesReady);

const { templates } = listTemplates("/no-library-here");

describe("a new showcase from a shipped template", () => {
  it.each(templates.map((template) => [template.id, template]))(
    "loads with no warnings: %s",
    async (id, template) => {
      for (const view of ["tiktok", "screens", "embed"]) {
        const yaml = starterShowcaseYaml("New", { template, view });
        const [showcase] = await loadFromSource({
          load: async () => [
            { id, yaml, assets: new Map(), words: new Map(), graphics: new Map() },
          ],
        });
        expect(showcaseErrors).toEqual([]);
        expect(showcase?.scenes.map((s) => s.id)).toEqual(template.scenes.map((s) => s.id));
        expect(showcaseWarnings.filter((w) => w.showcaseId === id)).toEqual([]);
      }
    },
  );
});
