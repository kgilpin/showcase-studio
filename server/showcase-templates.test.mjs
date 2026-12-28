import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parse } from "yaml";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  LIBRARY_TEMPLATES_DIR,
  PICKER_GOALS,
  MERGED_TEMPLATES,
  findTemplate,
  libraryViews,
  listTemplates,
  mergedTemplateNote,
  migrateLibraryTemplates,
  migrateTemplateYaml,
  starterShowcaseYaml,
  templateSummary,
} from "./showcase-templates.mjs";
import { SHOWCASE_SCHEMA } from "../src/content/showcase-schema.mjs";

let library;
beforeEach(() => {
  library = mkdtempSync(path.join(tmpdir(), "templates-"));
});
afterEach(() => rmSync(library, { recursive: true, force: true }));

const addLibraryTemplate = (file, text) => {
  mkdirSync(path.join(library, LIBRARY_TEMPLATES_DIR), { recursive: true });
  writeFileSync(path.join(library, LIBRARY_TEMPLATES_DIR, file), text);
};

describe("the shipped templates", () => {
  it("are the six shipped templates, all readable", () => {
    const { templates, problems } = listTemplates(library);
    expect(problems).toEqual([]);
    expect(templates.map((t) => t.id)).toEqual([
      "code-change",
      "code-issue",
      "feature-explainer",
      "how-to",
      "product-launch",
      "worked-example",
    ]);
    for (const t of templates) {
      expect(t.source).toBe("studio");
      expect(t.meta.targetMs).toBeGreaterThan(0);
      expect(t.meta.sceneMaxMs).toBeGreaterThan(0);
      expect(t.meta.view).toBeUndefined();
      expect(t.guidance.length).toBeGreaterThan(100);
      expect(t.titles.good.length).toBeGreaterThan(0);
      expect(t.titles.bad.length).toBeGreaterThan(0);
      expect(t.captions.good.length).toBeGreaterThan(0);
      expect(t.captions.bad.length).toBeGreaterThan(0);
      expect(t.scenes.length).toBeGreaterThan(2);
    }
  });

  /* The opening shows the subject: a picture with the title above it,
   * not a text card (server/showcase-guide.md, "Opening"). */
  it("each open on a picture of the subject, with the title", () => {
    for (const t of listTemplates(library).templates) {
      expect(t.scenes[0]?.id).toBe("title");
      expect(["console", "feature"]).toContain(t.scenes[0]?.theme);
    }
  });

  it("never put two statement slides in a row, or a problem card on its own", () => {
    for (const t of listTemplates(library).templates) {
      t.scenes.forEach((scene, index) => {
        if (scene.theme !== "statement") return;
        expect(t.scenes[index - 1]?.theme, `${t.id}: ${scene.id}`).not.toBe("statement");
        expect(scene.id, t.id).not.toBe("problem");
      });
    }
  });

  it("end on a card with one caption", () => {
    for (const t of listTemplates(library).templates) {
      const last = t.scenes.at(-1);
      expect(last?.theme, t.id).toBe("statement");
      expect(last?.captions, t.id).toHaveLength(1);
    }
  });

  /* The icon is advice, not a setting: a scene that named the file would
   * warn about a missing picture in every showcase without one. */
  it("say to show the product's icon on the end slide, without naming a file in the scene", () => {
    for (const id of ["feature-explainer", "product-launch"]) {
      const t = findTemplate(library, id);
      const icon = "media: { kind: image, asset: app-icon, frame: mark }";
      expect(t.guidance, id).toContain(icon);
      expect(t.scenes.at(-1).note, id).toContain(icon);
      expect(t.scenes.at(-1).media, id).toBeUndefined();
    }
  });

  it("only use scene fields and themes the schema knows", () => {
    const sceneFields = Object.keys(SHOWCASE_SCHEMA.properties.scenes.items.properties);
    for (const t of listTemplates(library).templates) {
      for (const scene of t.scenes) {
        for (const key of Object.keys(scene)) expect(sceneFields).toContain(key);
        expect(["statement", "feature", "console", "footage"]).toContain(scene.theme);
      }
    }
  });

  /* The code templates once asked for diff lines and a test command,
   * so every video of a change came out as a code review. */
  it("keep code off the screen in the code templates unless asked for", () => {
    for (const id of ["code-change", "code-issue"]) {
      const t = findTemplate(library, id);
      expect(t.guidance).toMatch(/No code on screen/);
      expect(t.guidance).not.toMatch(/The viewer is a developer/);
      const notes = t.scenes.map((s) => s.note ?? "").join("\n");
      expect(notes).not.toMatch(/diff|the test to run|the command/i);
    }
  });
});

describe("template versions", () => {
  it("are set on every shipped template, for telemetry to compare", () => {
    for (const template of listTemplates(library).templates) {
      expect(Number.isInteger(template.version), template.id).toBe(true);
    }
  });

  it("are optional in a library's own template", () => {
    addLibraryTemplate("mine.yaml", "name: Mine\n");
    const mine = listTemplates(library).templates.find((t) => t.id === "mine");
    expect(mine).toBeDefined();
    expect(mine.version).toBeUndefined();
  });

  it("are required of a shipped template", () => {
    const shippedDir = path.join(library, "shipped");
    mkdirSync(shippedDir);
    writeFileSync(path.join(shippedDir, "plain.yaml"), "name: Plain\n");
    expect(listTemplates(null, { shippedDir }).problems).toEqual([
      "plain.yaml: a shipped template needs a version",
    ]);
  });
});

describe("the pickers", () => {
  it("are filled in on every shipped template, so Claude can tell them apart", () => {
    for (const t of listTemplates(library).templates) {
      expect(t.picker.audience.length).toBeGreaterThan(10);
      expect(PICKER_GOALS).toContain(t.picker.goal);
      for (const key of ["startsFrom", "destinations", "notFor", "examples"]) {
        expect(t.picker[key].length).toBeGreaterThan(0);
      }
    }
  });

  it("name only templates that exist in their notFor lines", () => {
    const ids = listTemplates(library).templates.map((t) => t.id);
    for (const t of listTemplates(library).templates) {
      for (const line of t.picker.notFor) {
        const named = [...line.matchAll(/\(([a-z-]+)(?: or ([a-z-]+))?\)/g)].flatMap((m) =>
          m.slice(1).filter(Boolean),
        );
        expect(named.length).toBeGreaterThan(0);
        for (const id of named) expect(ids).toContain(id);
      }
    }
  });

  it("are in the list, beside the description", () => {
    const summary = templateSummary(findTemplate(library, "feature-explainer"));
    expect(summary.picker).toMatchObject({ goal: "explain" });
  });

  it("are optional in a library's own template", () => {
    addLibraryTemplate("team-update.yaml", "name: Team update\n");
    const t = findTemplate(library, "team-update");
    expect(t.picker).toBeUndefined();
    expect(templateSummary(t)).not.toHaveProperty("picker");
  });
});

describe("what check_titles asks", () => {
  it("is the story question for a worked example, and what each slide shows otherwise", () => {
    expect(findTemplate(library, "worked-example").titleCheck).toBe("story");
    expect(findTemplate(library, "feature-explainer").titleCheck).toBe("screen");
  });
});

describe("a library's own templates", () => {
  it("are added to the list, and one with a shipped id replaces it", () => {
    addLibraryTemplate("team-update.yaml", "name: Team update\nscenes:\n  - id: news\n");
    addLibraryTemplate("how-to.yaml", "name: Our how-to\nmeta:\n  targetMs: 30000\n");
    const { templates, problems } = listTemplates(library);
    expect(problems).toEqual([]);
    expect(templates.map((t) => `${t.id}:${t.source}`)).toEqual([
      "code-change:studio",
      "code-issue:studio",
      "feature-explainer:studio",
      "how-to:library",
      "product-launch:studio",
      "worked-example:studio",
      "team-update:library",
    ]);
    expect(findTemplate(library, "how-to").name).toBe("Our how-to");
  });

  it("are left out with a problem when a file is wrong, never stopping the list", () => {
    addLibraryTemplate("broken.yaml", "name: [unclosed\n");
    addLibraryTemplate("no-name.yaml", "description: x\n");
    addLibraryTemplate("loud.yaml", "name: Loud\nmeta:\n  captionStyle: karaoke\n");
    addLibraryTemplate("bad-view.yaml", "name: Bad\nmeta:\n  view: cinema\n");
    addLibraryTemplate("other.yaml", "name: Other\n");
    addLibraryTemplate("Capital.yaml", "name: Capital\n");
    addLibraryTemplate("odd-check.yaml", "name: Odd\ntitleCheck: vibes\n");
    addLibraryTemplate("odd-goal.yaml", "name: Odd goal\npicker:\n  goal: entertain\n");
    addLibraryTemplate("odd-picker.yaml", "name: Odd picker\npicker:\n  mood: calm\n");
    addLibraryTemplate("odd-list.yaml", "name: Odd list\npicker:\n  examples: one request\n");
    addLibraryTemplate("odd-version.yaml", "name: Odd version\nversion: 1.5\n");
    const { templates, problems } = listTemplates(library);
    expect(templates).toHaveLength(6);
    expect(problems).toHaveLength(11);
    expect(problems.join("\n")).toContain("odd-version.yaml: version must be a whole number");
    expect(problems.join("\n")).toContain("picker.goal must be persuade, explain, teach, report");
    expect(problems.join("\n")).toContain("picker.mood is not a picker field");
    expect(problems.join("\n")).toContain("picker.examples must be a list of text");
    expect(problems.join("\n")).toContain("odd-check.yaml: titleCheck must be screen or story");
    expect(problems.join("\n")).toContain("meta.captionStyle can't be set by a template");
    expect(problems.join("\n")).toContain(`${LIBRARY_TEMPLATES_DIR}/no-name.yaml: needs a name`);
  });
});

describe("a new showcase's starter showcase.yaml", () => {
  it("is the one-scene starter with no template", () => {
    const doc = parse(starterShowcaseYaml("Play Together!"));
    expect(doc.meta).toEqual({
      title: "Play Together!",
      description: "Describe Play Together! in a sentence.",
      loop: true,
    });
    expect(doc.scenes.map((s) => s.id)).toEqual(["intro"]);
  });

  it("takes a template's settings and scenes, and names the template", () => {
    const template = findTemplate(library, "how-to");
    const doc = parse(starterShowcaseYaml("Export a PDF", { template }));
    expect(doc.meta).toMatchObject({ ...template.meta, template: "how-to" });
    expect(doc.scenes.map((s) => s.id)).toEqual(template.scenes.map((s) => s.id));
    expect(doc.scenes.every((s) => s.media?.kind === "none")).toBe(true);
  });

  it("opens in the view the user chose, and ignores one that isn't a view", () => {
    const template = findTemplate(library, "worked-example");
    expect(parse(starterShowcaseYaml("Busy", { template, view: "embed" })).meta.view).toBe("embed");
    expect(parse(starterShowcaseYaml("Busy", { template })).meta.view).toBeUndefined();
    expect(parse(starterShowcaseYaml("Busy", { view: "cinema" })).meta.view).toBeUndefined();
  });

  it("gives a 4:3 video no length limits from a template made for short videos", () => {
    const template = findTemplate(library, "feature-explainer");
    const in43 = parse(starterShowcaseYaml("Long", { template, view: "embed" })).meta;
    expect(in43.targetMs).toBeUndefined();
    expect(in43.sceneMaxMs).toBeUndefined();
    expect(in43.template).toBe("feature-explainer");

    const short = parse(starterShowcaseYaml("Short", { template, view: "tiktok" })).meta;
    expect(short.targetMs).toBe(template.meta.targetMs);

    /* A template written for 4:3 keeps what its author chose. */
    const own = { ...template, meta: { ...template.meta, view: "embed" } };
    expect(parse(starterShowcaseYaml("Own", { template: own })).meta.targetMs).toBe(
      template.meta.targetMs,
    );
  });

  it("records the template's own goal when the user gave none, and the user's when they did", () => {
    const template = findTemplate(library, "feature-explainer");
    expect(parse(starterShowcaseYaml("Tour", { template })).meta.goal).toBe("explain");
    expect(parse(starterShowcaseYaml("Tour", { template, goal: "persuade" })).meta.goal).toBe(
      "persuade",
    );
    expect(parse(starterShowcaseYaml("Plain")).meta.goal).toBeUndefined();
  });

  it("records who watches the video and what it is for, and drops a goal that isn't one", () => {
    const meta = parse(
      starterShowcaseYaml("For Fans", { audience: " people who use the app ", goal: "explain" }),
    ).meta;
    expect(meta.audience).toBe("people who use the app");
    expect(meta.goal).toBe("explain");
    const odd = parse(starterShowcaseYaml("Odd", { audience: "  ", goal: "inspire" })).meta;
    expect(odd.audience).toBeUndefined();
    expect(odd.goal).toBeUndefined();
  });

  it('keeps the answer to "what is this video for?" in meta.notes', () => {
    const doc = parse(starterShowcaseYaml("Odd One", { purpose: "A thank-you to our testers" }));
    expect(doc.meta.notes).toBe("What this video is for: A thank-you to our testers");
    expect(doc.meta.template).toBeUndefined();
  });
});

describe("the views a library's showcases use", () => {
  const addShowcase = (id, text) => {
    mkdirSync(path.join(library, id), { recursive: true });
    writeFileSync(path.join(library, id, "showcase.yaml"), text);
  };

  it("suggests the most used one", () => {
    addShowcase("a", "meta:\n  view: embed\nscenes: []\n");
    addShowcase("b", "meta:\n  view: embed\nscenes: []\n");
    addShowcase("c", "meta:\n  view: tiktok\nscenes: []\n");
    addShowcase("d", "meta:\n  title: No view\nscenes: []\n");
    addShowcase("e", "meta: [unclosed\n");
    expect(libraryViews(library)).toEqual({ counts: { embed: 2, tiktok: 1 }, suggested: "embed" });
  });

  it("suggests nothing in a library where no showcase sets one", () => {
    expect(libraryViews(library)).toEqual({ counts: {} });
  });
});

describe("a template merged into another", () => {
  const TOUR = `meta:
  title: Tour
  # Made from the tour, before it was merged.
  template: feature-tour
  notes: |-
    Keep this.
    And this.
scenes: []
`;
  const addShowcase = (id, text) => {
    mkdirSync(path.join(library, id), { recursive: true });
    writeFileSync(path.join(library, id, "showcase.yaml"), text);
  };

  it("is gone from the list, and each one it went into is there", () => {
    const ids = listTemplates(library).templates.map((t) => t.id);
    for (const [from, into] of Object.entries(MERGED_TEMPLATES)) {
      expect(ids).not.toContain(from);
      expect(ids).toContain(into);
    }
  });

  it("is named in the message for its old id", () => {
    expect(mergedTemplateNote("feature-tour")).toBe(
      ". feature-tour was merged into feature-explainer: use that one",
    );
    expect(mergedTemplateNote("vlog")).toBe("");
  });

  it("is rewritten in an older showcase, with its comments and layout kept", () => {
    expect(migrateTemplateYaml(TOUR)).toBe(TOUR.replace("feature-tour", "feature-explainer"));
    expect(migrateTemplateYaml(TOUR.replace("feature-tour", "how-to"))).toBeUndefined();
    expect(migrateTemplateYaml("meta:\n  title: None\n")).toBeUndefined();
    expect(migrateTemplateYaml("meta: [unclosed\n  template: feature-tour\n")).toBeUndefined();
  });

  it("is rewritten across the library once, as the studio's own writes", () => {
    addShowcase("tour", TOUR);
    addShowcase("other", TOUR.replace("feature-tour", "how-to"));
    const writes = [];
    const write = (file, text) => {
      writes.push(file);
      writeFileSync(file, text);
    };
    expect(migrateLibraryTemplates(library, write)).toEqual(["tour"]);
    expect(writes).toEqual([path.join(library, "tour", "showcase.yaml")]);
    expect(parse(readFileSync(writes[0], "utf8")).meta.template).toBe("feature-explainer");
    expect(migrateLibraryTemplates(library, write)).toEqual([]);
  });

  it("is left alone where the library has its own template of that name", () => {
    addShowcase("tour", TOUR);
    addLibraryTemplate("feature-tour.yaml", "name: Our tour\n");
    expect(migrateLibraryTemplates(library, () => {})).toEqual([]);
  });
});
