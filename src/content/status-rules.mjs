/* What's done and what's left for one showcase: the status summary.
 *
 * Two halves go in. The page (or the renderer, for the MCP tool) knows
 * the loaded showcase: its scenes, captions, warnings and length. The
 * studio server knows the files beside it: whether the built media is
 * up to date, the export records, the post links, and the last framing
 * check (server/showcase-status.mjs). showcaseStatus combines the two
 * here, in one place, so the page and Claude get the same answer.
 *
 *   contentFacts(showcase)  ─┐
 *                            ├─ showcaseStatus() ─→ { steps, length, checks, toFix, toDo, scenes }
 *   server facts            ─┘
 *
 *   steps   Script, Built, Cover, Exported, Posted: each ok, warn, todo
 *           or busy, with a few words and a tip saying what's left.
 *           Built is left out for a showcase that derives nothing (no
 *           voiceover, no recording). Cover and Exported follow the
 *           format the showcase is made in (meta.view). A cover is
 *           optional, so it's never counted as work left to do.
 *   length  the video's length against the template's target.
 *   checks  everything left, each tied to a scene (or "" for the whole
 *           video), with what kind it is, so the page can offer a fix.
 *           Level "warn" is a problem to fix (a missing picture or graphic, a
 *           validate warning); "todo" is work not done yet (a slide
 *           with no captions). toFix and toDo count them.
 *   scenes  each scene's state, for the dots on the scene rail.
 *
 * Plain .mjs: the page, the renderer and the server all import it. */
import { COVER_DESTINATIONS, resolveCover } from "./cover-rules.mjs";
import { DESTINATIONS } from "./publish-rules.mjs";
import { showcaseLengthWarning } from "./timing.mjs";

/** The facts a loaded showcase gives the status. `showcase` is the
 *  loader's Showcase; `warnings` are its whole-video warnings (sceneId
 *  ""), which live beside it in the loader. The length warning is left
 *  out: the length is reported on its own. */
export function contentFacts(showcase, warnings = []) {
  const durationMs = showcase.scenes.reduce((sum, scene) => sum + scene.durationMs, 0);
  const lengthWarning = showcaseLengthWarning(showcase.scenes, showcase.targetMs ?? undefined);
  return {
    durationMs,
    targetMs: showcase.targetMs ?? null,
    lengthWarning: lengthWarning ?? null,
    warnings: warnings.filter((message) => message !== lengthWarning),
    view: showcase.view ?? "tiktok",
    cover: coverFacts(showcase.coverDoc, showcase.view ?? "tiktok"),
    scenes: showcase.scenes.map((scene, index) => ({
      id: scene.id,
      number: index + 1,
      title: scene.title ?? null,
      captions: scene.captions.length,
      titleCard: isTitleCard(scene),
      warnings: scene.warnings ?? [],
      missing: (scene.missing ?? []).map(({ kind, key, message, file }) => ({
        kind,
        key,
        message,
        file,
      })),
    })),
  };
}

/* The cover the showcase's format is posted with: the regular YouTube
 * video's 16:9 thumbnail for a 4:3 showcase, else the 9:16 cover TikTok
 * shows (Instagram and Shorts share its default). It's made once it has
 * a picture or a headline (cover.yaml, src/content/cover-rules.mjs). */
function coverFacts(doc, view) {
  const destination = view === "embed" ? "youtube43" : "tiktok";
  if (doc === undefined || doc === null) return { destination, made: false };
  const cover = resolveCover(doc, destination);
  return { destination, made: Boolean(cover.picture || cover.headline) };
}

/* A title card says what it has to say in its title: a statement slide
 * with a title and a picture (a logo, say) needs no captions. A slide
 * with a title and nothing else is still an outline: an outline scene
 * has no captions and no media (server/showcase-guide.md). */
function isTitleCard(scene) {
  return (
    scene.theme === "statement" &&
    Boolean(scene.title) &&
    scene.media != null &&
    scene.media.kind !== "none"
  );
}

/** The summary (see the top of this file). `content` is contentFacts;
 *  `server` is what server/showcase-status.mjs returns. */
export function showcaseStatus(content, server = {}) {
  const checks = [];
  const scenes = {};

  for (const scene of content.scenes) {
    const own = [];
    if (needsCaptions(scene)) {
      own.push({
        kind: "captions",
        level: "todo",
        message: `Slide ${scene.number} has no captions yet.`,
        source: "the script",
      });
    }
    /* A picture or graphic the scene names with no file yet: the loader
     * draws a stand-in and says which kind it is and where the file goes.
     * Its message is among the warnings too, so it isn't listed twice. */
    const missing = scene.missing ?? [];
    for (const file of missing) {
      own.push({
        kind: file.kind,
        level: "warn",
        message: file.message,
        source: "validate",
        file: file.file,
        /* The page can't draw a graphic; Claude can. */
        ...(file.kind === "graphic" ? { hint: "Ask Claude to draw it." } : {}),
      });
    }
    for (const message of scene.warnings) {
      if (missing.some((file) => file.message === message)) continue;
      own.push({ kind: "warning", level: "warn", message, source: "validate" });
    }
    for (const overlap of server.faces?.overlaps ?? []) {
      if (overlap.sceneId !== scene.id) continue;
      own.push({
        kind: "faces",
        level: "warn",
        message: overlap.message,
        source: "the framing check",
      });
    }
    scenes[scene.id] = own.some((check) => check.level === "warn")
      ? "warn"
      : own.length > 0
        ? "todo"
        : "ok";
    checks.push(...own.map((check) => ({ sceneId: scene.id, ...check })));
  }

  for (const message of content.warnings) {
    checks.push({ sceneId: "", kind: "warning", level: "warn", message, source: "validate" });
  }

  const media = server.media ?? null;
  if (media && !server.building) {
    if (!media.ok) {
      checks.push({
        sceneId: "",
        kind: "build",
        level: "warn",
        message: media.problem,
        source: "the build",
      });
    } else if (!media.upToDate) {
      checks.push({
        sceneId: "",
        kind: "build",
        level: "warn",
        message: "The voiceover and timings are older than the script.",
        source: "the build",
      });
    }
  }

  const { durationMs, targetMs } = content;
  const over = targetMs != null && durationMs > targetMs;
  if (over && content.lengthWarning) {
    checks.push({
      sceneId: "",
      kind: "length",
      level: "warn",
      message: `The video ${content.lengthWarning}.`,
      source: "the length target",
    });
  }

  const steps = [
    scriptStep(content.scenes),
    ...(media ? [builtStep(media, server.building)] : []),
    coverStep(content.cover),
    exportedStep(server.exports ?? {}, content.view),
    postedStep(server.posts ?? []),
  ];

  return {
    steps,
    length: { durationMs, targetMs, over },
    checks,
    toFix: checks.filter((check) => check.level === "warn").length,
    toDo: checks.filter((check) => check.level === "todo").length,
    scenes,
  };
}

/** Where you'd deal with a check: a slide's captions on the Script
 *  page, anything else about one scene on the Video page. A check about
 *  the whole video (the build, the length) has no one place: null. */
export function checkHome(check) {
  if (!check.sceneId) return null;
  return { page: check.kind === "captions" ? "script" : "video", sceneId: check.sceneId };
}

const needsCaptions = (scene) => scene.captions === 0 && !scene.titleCard;

/* Done when every slide that needs captions has them. The tip names the
 * slides still without, so hovering says what's left. */
function scriptStep(scenes) {
  const step = { key: "script", label: "Script" };
  const unwritten = scenes.filter(needsCaptions);
  if (unwritten.length === 0) {
    return { ...step, state: "ok", text: "", tip: "Every slide has its captions" };
  }
  const named = unwritten.slice(0, 3).map((scene) => `slide ${scene.number}`);
  const more = unwritten.length > 3 ? ` and ${unwritten.length - 3} more` : "";
  const list = named.length > 1 ? `${named.slice(0, -1).join(", ")} and ${named.at(-1)}` : named[0];
  return {
    ...step,
    state: "todo",
    text: `${unwritten.length} to write`,
    tip: `No captions yet on ${list}${more}`,
  };
}

function builtStep(media, building) {
  const step = { key: "built", label: "Built", tip: "The voiceover and timings match the script" };
  if (building) return { ...step, state: "busy", text: "building…" };
  if (!media.ok) return { ...step, state: "warn", text: "won't build" };
  return media.upToDate
    ? { ...step, state: "ok", text: "" }
    : { ...step, state: "warn", text: "older than the script" };
}

/* The video the format you work in makes, as the Share page shows it:
 * 4:3 (view: embed) exports the 4:3 video; TikTok and App Screens the
 * 9:16 one. */
function exportKinds(view) {
  return view === "embed"
    ? { full: "video-43", draft: "video-43-draft", name: "the 4:3 video" }
    : { full: "video", draft: "video-draft", name: "the 9:16 video" };
}

/* The cover for the format's destination. Optional: without one, the
 * platform picks a frame of the video, so "not yet" is never a check. */
function coverStep(cover) {
  const name = COVER_DESTINATIONS[cover?.destination ?? "tiktok"]?.label ?? "TikTok";
  const step = {
    key: "cover",
    label: "Cover",
    tip:
      cover?.destination === "youtube43"
        ? "The YouTube video's thumbnail is made"
        : `The cover ${name} shows is made`,
  };
  return cover?.made
    ? { ...step, state: "ok", text: "" }
    : {
        ...step,
        state: "todo",
        text: "not yet",
        tip: `No cover yet, so ${cover?.destination === "youtube43" ? "YouTube" : name} picks a frame of the video`,
      };
}

function exportedStep(exports, view) {
  const { full, draft, name } = exportKinds(view);
  const step = {
    key: "exported",
    label: "Exported",
    tip: `${name[0].toUpperCase()}${name.slice(1)}, in full quality, matches your latest edits`,
  };
  if (exports[full]?.current) return { ...step, state: "ok", text: "" };
  if (exports[draft]?.current) return { ...step, state: "todo", text: "draft only" };
  if (exports[full]?.latest || exports[draft]?.latest) {
    return { ...step, state: "todo", text: "older than your edits" };
  }
  return { ...step, state: "todo", text: "not yet" };
}

function postedStep(posts) {
  const step = { key: "posted", label: "Posted", tip: "A post's link is saved with the showcase" };
  const places = [...new Set(posts.filter((post) => post.postUrl).map((post) => post.destination))];
  if (places.length === 0) return { ...step, state: "todo", text: "" };
  return {
    ...step,
    state: "ok",
    text: places.map((id) => DESTINATIONS[id]?.label ?? id).join(", "),
  };
}

/* ---------- every slide shows something ---------- */

/* A slide with captions and nothing to look at holds the viewer on text
 * they could have read in the description. Three checks, from the
 * guide's "Every slide carries something" (server/showcase-guide.md):
 *
 *   a slide with no picture and more than one caption
 *   a statement slide right after another statement slide
 *   the first picture later than FIRST_PICTURE_BY_MS into the video
 *
 * The loader runs them, so their warnings show in validate, the
 * diagnostics tray, the Checks card, the Script page and the
 * showcase_status tool, like every other scene warning.
 *
 * A scene that still has its note is still being planned (a template's
 * starting scenes, an outline), so it's left alone until the note goes,
 * which the guide says happens when its captions are written. App Store
 * screenshots are stills, so the first picture's time doesn't apply to
 * them. */

/** How far into the video the first picture should appear, in ms. */
export const FIRST_PICTURE_BY_MS = 10000;

/** The warnings for slides with nothing to look at. Each scene is
 *  { theme, picture (its media is something other than none), captions
 *  (how many), durationMs, planned (it still has a note) }. Returns one
 *  list of warnings per scene, in order. The first picture's warning goes
 *  on the first slide, since that's where it's fixed. */
export function pictureWarnings(scenes, { view } = {}) {
  const out = scenes.map(() => []);
  scenes.forEach((scene, index) => {
    if (scene.planned) return;
    if (!scene.picture && scene.captions > 1) {
      out[index].push(
        `${scene.captions} captions and nothing to look at — give the slide a picture, ` +
          `or move its lines to a slide that has one`,
      );
    }
    const before = scenes[index - 1];
    if (before && !before.planned && before.theme === "statement" && scene.theme === "statement") {
      out[index].push(
        `a second statement slide in a row — show something on one of them, ` +
          `or fold this one's line into the next slide's first caption`,
      );
    }
  });
  if (view !== "screens" && scenes.length > 0) {
    const first = scenes.findIndex((scene) => scene.picture);
    const shown = first === -1 ? scenes.length : first;
    const startMs = scenes.slice(0, shown).reduce((sum, scene) => sum + scene.durationMs, 0);
    const planned = scenes.slice(0, shown).some((scene) => scene.planned);
    if (!planned && startMs > FIRST_PICTURE_BY_MS) {
      const by = `${FIRST_PICTURE_BY_MS / 1000} s`;
      out[0].push(
        first === -1
          ? `no slide has a picture — open on a picture of the subject, within the first ${by}`
          : `the first picture comes at ${(startMs / 1000).toFixed(1)} s — open on a picture ` +
              `of the subject, within the first ${by}`,
      );
    }
  }
  return out;
}

/** How many slides have no picture, for the Script page's count. A
 *  scene that still has its note is being planned, and gets its picture
 *  when it's built, so it counts only when it's a statement slide: those
 *  are the ones planned as text. */
export function slidesWithoutPicture(scenes) {
  return scenes.filter(
    (scene) =>
      (scene.media?.kind ?? "none") === "none" && (!scene.note || scene.theme === "statement"),
  ).length;
}
