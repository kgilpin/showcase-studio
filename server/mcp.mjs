/* The studio's MCP tools — how Claude drives the studio. Served as
 * streamable HTTP at /mcp by the studio server (a plain JSON-RPC handler,
 * no SDK) for the Claude terminals the studio opens, and over stdio by
 * scripts/studio-mcp.mjs, the studio Claude Code starts for itself, which
 * runs them in-process through the studio's callTool.
 *
 * Page tools (screenshot_slide, screenshot_frame, check_framing, validate, export) render through the
 * studio's page renderer, so they see the current files on disk — the
 * same files Claude just edited. screenshot_slide, screenshot_frame and
 * check_framing build the media first when it is stale.
 *
 * Where each tool's work is done:
 *
 *   studio_info        here: the guide's and the three schemas' paths, every
 *                      built showcase's media status, the Actions list's
 *                      summary, the git history status, and pageError
 *                      when the last page render failed
 *                      (src/lib/page-error.mjs; validate and the
 *                      screenshot tools quote it too)
 *   edit_showcase      scene-edit.mjs (a recorded pitch's `take` is
 *                      checked by takeProblem in build-plan.mjs)
 *   edit_theme         scene-edit.mjs applyThemeEditsToFolder: theme.yaml
 *                      keys, with the same ifVersion check and change-log
 *                      line as edit_showcase; an `extends` must name
 *                      another showcase and make no cycle
 *   edit_cover         scene-edit.mjs applyCoverEditsToFolder: cover.yaml
 *                      fields (src/content/cover-rules.mjs), with the same
 *                      ifVersion check and change-log line
 *   screenshot_cover   exporter.mjs screenshotCover: the cover's still page
 *   save_cover_picture cover-frame.mjs saveCoverPicture: the cover's
 *                      picture from a moment of the video, by the same
 *                      rule as the Cover page's picker
 *   read_showcase      here: showcase.yaml, plus theme.yaml and cover.yaml
 *                      with their themeVersion and coverVersion
 *   create_showcase    the studio's own scaffold, through the context,
 *                      started from a video template when one is named
 *   list_templates     showcase-templates.mjs: the shipped templates and
 *                      the library's showcase_templates/
 *   add_asset          asset-files.mjs: files on disk copied into a
 *                      showcase's assets/
 *   ffmpeg             asset-files.mjs encodeAsset: the bundled ffmpeg,
 *                      run in the showcase folder with Claude's
 *                      arguments; the output is written under
 *                      .studio/ffmpeg/ and renamed into assets/ only
 *                      when ffmpeg succeeds, replacing a file of the
 *                      same name
 *   commit_showcase    showcase-history.mjs
 *   screenshot_frame   exporter.mjs screenshotFrame: the record page,
 *                      TikTok or 4:3, animations finished unless asked
 *                      live, TikTok's safe area shaded on request
 *   check_framing      face-check.mjs
 *   transcribe, transcribe_status, transcribe_cancel
 *                      transcribe-jobs.mjs, running transcribe.mjs; with
 *                      `save`, it writes the recording's editable
 *                      transcript
 *   build_media, build_status, build_cancel
 *                      build-media.mjs
 *   build_voiceover    voiceover.mjs
 *                      (both builds answer with a build of the showcase
 *                      already running, since the studio builds on its
 *                      own; validate adds each showcase's media status)
 *   check_script       exporter.mjs scriptCheck: the narration alone, for a
 *                      fresh reader to read aloud
 *   check_titles       exporter.mjs titleCheck: the titles alone, for a
 *                      fresh subagent
 *   share_status, share, share_record
 *                      share.mjs
 *   export, export_status, export_cancel
 *
 * export_status, build_status and transcribe_status take waitMs and wait
 * for the job inside the call, up to two minutes, so a session needn't
 * poll. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pageErrorField } from "../src/lib/page-error.mjs";
import { EXPORT_KINDS } from "./launch-options.mjs";
import { addAssetPaths, encodeAsset } from "./asset-files.mjs";
import { coverPictureLog, saveCoverPicture } from "./cover-frame.mjs";
import {
  applyCoverEditsToFolder,
  applySceneEditsToFolder,
  applyThemeEditsToFolder,
  contentHash,
} from "./scene-edit.mjs";
import {
  formatClock,
  MAX_FRAMES_PER_CALL,
  screenshotCover,
  screenshotFrame,
  screenshotSlide,
  scriptText,
  scriptCheck,
  titleCheck,
  showcaseContentFacts,
  validateShowcases,
} from "./exporter.mjs";
import { showcaseStatus } from "../src/content/status-rules.mjs";
import { showcaseIndex } from "./showcase-data.mjs";
import { librarySay } from "./library-config.mjs";
import { graphicTimingWarnings } from "./graphic-timing.mjs";
import { graphicImportWarnings } from "./graphic-imports.mjs";
import {
  LIBRARY_TEMPLATES_DIR,
  libraryViews,
  listTemplates,
  mergedTemplateNote,
  templateGuidance,
  templateSummary,
} from "./showcase-templates.mjs";
import { PLAYER_VIEWS } from "../src/lib/export-kinds.mjs";
import { SHOWCASE_GOALS } from "../src/content/showcase-schema.mjs";
import { createFaceFinder } from "./faces.mjs";
import { checkCaptionsOverFaces, facesSummary } from "./face-check.mjs";
import { DESTINATION_IDS, DESTINATIONS } from "../src/content/publish-rules.mjs";
import {
  COVER_DESTINATIONS,
  COVER_FIELDS,
  coverImage,
  isLandscapeCover,
} from "../src/content/cover-rules.mjs";

const PROTOCOL_VERSIONS = new Set(["2025-06-18", "2025-03-26", "2024-11-05"]);

export const TOOLS = [
  {
    name: "studio_info",
    description:
      "The running studio: its URL (open it to see the studio — in a Claude Code preview, " +
      "open this URL), the library folder, the showcases in it, and the lock (the one " +
      "showcase the studio is locked to, if any). Call it first to find the studio. " +
      "`history` says whether the studio keeps a git history of the library: " +
      "{git, autoCommit, enabled, available, branch, reason?} — reason explains why commits " +
      "are off or waiting. enabled is the user's own switch in the studio; don't change it. " +
      "`actions` is the studio's Actions list — every export, media build and git commit, " +
      "whoever started it: {pending, running, failed: [{id, kind, label, showcaseId, by, " +
      "error}], path}. A failure listed there is one the user has seen in the studio and " +
      "hasn't dismissed; `path` is the list's file (.studio/actions.jsonl, one line per " +
      "state change) to follow with tail -F. " +
      "`pageError` {message, stack, path, at} appears when the last studio page failed to " +
      "render on the server and no page has rendered since: tell the user that error. " +
      "`media` lists every showcase whose media the studio builds (a recorded pitch, a " +
      "voiced showcase) with whether it is up to date: {showcaseId, kind, upToDate, stale: " +
      "[what a build would remake], problem?: why it can't be built yet}; `autoBuild` says " +
      "whether the studio builds on its own when inputs change (the user's switch).",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "screenshot_slide",
    description:
      "Render one slide of a showcase and return it as an image — see exactly how the slide " +
      "looks (App Screens presentation, media and diagrams fully revealed). Use it after " +
      "editing a slide, theme, or TSX graphic to check your work.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
        sceneId: { type: "string", description: "The scene id from showcase.yaml" },
      },
      required: ["showcaseId", "sceneId"],
    },
  },
  {
    name: "screenshot_frame",
    description:
      "Render one frame of the video at a given time and return it as an image: the page the " +
      "video export records, so the frame shows what the exported video shows at that moment " +
      "— overlay captions, the picture's TikTok fit, the brand mark. Use it to answer \"at " +
      'time T, is X right?" (a caption over a face, a cut landing on a word, a graphic clear ' +
      "of the caption rows) instead of rendering a draft and scrubbing it. Free, like " +
      "screenshot_slide. atMs is a time in milliseconds from the start of the video, or a list " +
      `of up to ${MAX_FRAMES_PER_CALL} (one image each, in that order); under each image a ` +
      'line names the scene and the caption showing then. view: "tiktok" (default, the 9:16 ' +
      'frame) or "43" (the 4:3 embed). Animations are moved to their end by default — the ' +
      'still of the frame, as the screens export shows a slide; animations: "live" leaves ' +
      "them where the clock has them at that moment, to check a mark's timing. safeArea: " +
      "true shades where TikTok's tabs, buttons and description cover the frame (TikTok view), " +
      "as the player's TikTok safe area does. Frames come at half size (540×960, or 720×540 " +
      'for 4:3); size: "full" renders them at 1080×1920 / 1440×1080.',
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
        atMs: {
          description: "A time in ms from the start of the video, or a list of them",
          anyOf: [{ type: "number" }, { type: "array", items: { type: "number" }, minItems: 1 }],
        },
        view: { type: "string", enum: ["tiktok", "43"] },
        animations: { type: "string", enum: ["finished", "live"] },
        safeArea: { type: "boolean" },
        size: { type: "string", enum: ["half", "full"] },
      },
      required: ["showcaseId", "atMs"],
    },
  },
  {
    name: "edit_showcase",
    description:
      "Apply structured edits to a showcase.yaml — the same comment-preserving write path as " +
      "in-app editing. It can set every field of showcase.yaml, so use it for every change " +
      "to the file instead of hand-editing, sed, or scripts: every comment, blank line, and quote style elsewhere in the file survives, " +
      "values are validated, and a bad edit is refused with the reason. The edits apply in " +
      "order (later edits see earlier ones — an insert shifts the indexes after it) and land " +
      "as ONE write; if any edit fails, nothing is written. Each edit is an object with " +
      "`field` plus its parameters:\n" +
      '- {field: "scene.set", sceneId, name, value} — one scene field: title, eyebrow, theme, ' +
      "support, ctaNote, captionStyle, transition, durationMs (a new value re-scales the " +
      "captions' own durationMs by the same ratio, so they still add up; scaleCaptions: " +
      "false on the edit leaves them), maxMs (the longest this scene should run — overrides " +
      "meta.sceneMaxMs), speed (a video clip's playing rate, 0.25–4, written to " +
      "media.speed: the player and every export play the clip that fast, so a scene's " +
      "natural length is clip length ÷ speed — the fix for a long screen recording), " +
      "export, id, take (on a recorded " +
      "pitch, the span of the recording the scene owns: {from, to} in seconds, a list of them, " +
      "{silence: <seconds>}, or {audio: [...], video: [...]} lasting the same; plus clip: " +
      "true|false — then run build_media), note (the scene's " +
      "authoring note — keep working context here, not in YAML comments), cta " +
      "({label, url, kind?}), or watermark (false opts this slide out of the showcase's brand " +
      "mark, true forces it on, a map overrides a field or two for this slide — an empty " +
      'asset or text ("") drops the image or the wordmark there), or tiktok ({fit?, focus?, ' +
      "bands?, area?} — written to media.tiktok: how the scene's picture goes into TikTok's " +
      "9:16 frame; fit fill|fit, focus top|center|bottom|<n>%, bands blur|color, area " +
      "{top?, right?, bottom?, left?} insets in % of the frame), media (a map of the media " +
      "keys to change — kind, asset, graphic, alt, motion, frame, align, fit, speed, tiktok, " +
      "overlay, fadeTo; the keys you leave out stay as they are, and null removes one), or " +
      "voiceover (this scene's own synthesized voice, over meta.voiceover's: one voice block, " +
      "{polly: {voice?, engine?}} or {elevenlabs: {voice, model?}} — for a dialogue), or " +
      "titleDurationMs and captionsIn (obsolete: null removes them). null removes " +
      "an optional field.\n" +
      '- {field: "caption.set", sceneId, captionIndex, name, value} — a caption\'s text, ' +
      "durationMs, or position (top|center|lower|bottom — each format places these at its " +
      "own height, clear of TikTok's interface in the TikTok video — or an exact height " +
      'like "14%": the caption\'s top edge that far down, in every format), or id (a name, ' +
      "so a graphic can start with the line: var(--caption-<id>-start)), or voiceover (this " +
      "line's own synthesized voice, over its scene's: the same voice block as scene.set's).\n" +
      '- {field: "caption.insert", sceneId, captionIndex, caption: {text, ...}} and ' +
      '{field: "caption.delete", sceneId, captionIndex}\n' +
      '- {field: "scene.insert", index, scene: {id, theme, captions, media, ...}}, ' +
      '{field: "scene.delete", sceneId}, and {field: "scene.move", sceneId, index}\n' +
      '- {field: "meta.set", name, value} — meta title, description, audience (who watches the ' +
      "video and what they already know), goal (persuade, explain, teach or report: what the " +
      "video is for), loop, pace, sceneMaxMs " +
      "(the longest any scene should run, in ms: validate and the player warn about each " +
      "scene over it, saying why it is long), targetMs (what the whole video should add up " +
      "to, in ms: a warning names the longest scenes when it runs over) — both are for " +
      "short-form: on a 4:3 YouTube video set neither unless the user gives a length — " +
      "captionStyle, " +
      "embedCaptions (true/false: overlay captions in the 4:3 embed; null returns to the " +
      'default, which hides them when a synced voiceover is set), view ("tiktok", "screens" ' +
      'or "embed" — the player view the showcase opens in, for a showcase made for one ' +
      "destination; null returns to TikTok), cover, notes " +
      "(showcase-level authoring notes), soundtrack ({src, volume?, sync?}), tiktok ({fit?, " +
      "focus?, bands?, area?} — how every scene's picture goes into TikTok's 9:16 frame), " +
      "voiceover (a synthesized voice's settings, see build_voiceover: send the whole map, its " +
      "say list included, since a field left out is removed; what didn't change keeps its " +
      "comments), source (a recorded pitch's master recording: {video, audio?, speed?, " +
      "tonemap?, ...} — see the schema), theme (flat style overrides on top of theme.yaml; " +
      "edit_theme is usually the better tool), template, or watermark " +
      "({asset?, text?, position?, inset?, shade?, opacity?, scale?}) — the brand mark drawn " +
      "in a corner of every slide, like a TV network's bug. position is one of the four " +
      "corners (top-left default); inset pushes the mark down from a top corner or up from " +
      'a bottom one to that height, in percent of the frame ("13%", 0–50%, clears ' +
      "TikTok's own interface); shade draws a dark panel behind the mark (true for a medium " +
      "shade, or an opacity 0–1); opacity defaults to 0.85. Use an identity mark (a logo, a " +
      "wordmark), not the App Store badge — that is a call to action and belongs in a " +
      "scene's cta.\n" +
      '- {field: "media.set", sceneId, media} — replace the scene\'s whole media mapping; ' +
      '{field: "media.asset", sceneId, value} just points it at another asset.\n' +
      '- {field: "publish.set", destination?, name, value} — the text the video is posted with ' +
      "(the top-level publish: block): name caption, hashtags (a list, no #) or title " +
      "(YouTube only). Leave destination out to set the default for every destination, " +
      'or name one — "tiktok", "instagram", "youtube" (the Short), "youtube43" (the regular ' +
      'YouTube video, from the 4:3 export) — to override it there. null or "" ' +
      "removes the field, so it inherits again. Check the result with share_status, which " +
      "reports each destination's final text and anything over a platform's limits.\n" +
      "The studio's pages reload on the write; run validate or screenshot_slide to check the " +
      "result. theme.yaml has its own tool, edit_theme. The one thing these edits don't " +
      "write is a YAML comment; keep notes in a scene's note or meta.notes instead.\n" +
      "Returns {applied, version}. Pass ifVersion — the version read_showcase or your last " +
      "edit_showcase returned — so an edit the user made in the studio meanwhile is never " +
      "overwritten unseen: when showcase.yaml has changed since that version, nothing is " +
      "written and the error lists the changes the studio logged since then.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
        edits: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            properties: { field: { type: "string" } },
            required: ["field"],
          },
          description: "The edits, applied in order as one write (see the tool description)",
        },
        ifVersion: {
          type: "string",
          description:
            "The showcase.yaml version these edits were made against (from read_showcase or " +
            "the last edit_showcase result). The write is refused if the file changed since.",
        },
      },
      required: ["showcaseId", "edits"],
    },
  },
  {
    name: "edit_theme",
    description:
      "Apply edits to a showcase's theme.yaml (its colors, fonts and atmosphere) — the same " +
      "comment-preserving write path as the studio's style panel. Use this instead of " +
      "hand-editing theme.yaml: values are checked against what the loader accepts, so a bad " +
      "edit is refused with the reason instead of breaking the showcase, and the studio logs " +
      "and commits the write like any other. The edits apply in order and land as ONE write; " +
      "if any edit fails, nothing is written. theme.yaml is created when it doesn't exist. " +
      "Each edit is {key, value}:\n" +
      "- colors.<name> — background, foreground, card, card-foreground, primary, " +
      "primary-foreground, secondary, secondary-foreground, muted, muted-foreground, accent, " +
      "accent-foreground, border, support, caption-chip, caption-text, caption-word, " +
      'watermark-text. A CSS color as a string ("#4ade80", "oklch(0.7 0.2 150)").\n' +
      "- fonts.display, fonts.body — a CSS font-family; fonts.load — a list of stylesheet " +
      "URLs (Google Fonts, say) for families the app doesn't already load.\n" +
      "- shape.radius — a CSS length.\n" +
      "- atmosphere.gradient-stage (the slide background), atmosphere.gradient-accent (the " +
      "button and the progress bar) — a CSS color or gradient; the defaults are flat colors. " +
      "A gradient in gradient-accent also adds a glow behind pictures.\n" +
      "- atmosphere.shadow-device — a CSS box-shadow.\n" +
      "- extends — another showcase's id: start from its theme, with this one's keys on top.\n" +
      'null, "" or [] removes a key, so it falls back to the default (or the theme it ' +
      "extends). The studio's pages restyle on the write; check with screenshot_slide.\n" +
      "Returns {applied, version}. Pass ifVersion — the themeVersion read_showcase returned, " +
      "or the version your last edit_theme returned — so a style-panel edit the user made " +
      "meanwhile is never overwritten unseen: when theme.yaml has changed since that version, " +
      "nothing is written and the error lists the changes the studio logged since then. " +
      "Leave ifVersion out only when the showcase has no theme.yaml yet (themeVersion null).",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
        edits: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            properties: {
              key: { type: "string", description: 'e.g. "colors.primary" or "extends"' },
              value: {},
            },
            required: ["key", "value"],
          },
          description: "The edits, applied in order as one write (see the tool description)",
        },
        ifVersion: {
          type: "string",
          description:
            "The theme.yaml version these edits were made against (themeVersion from " +
            "read_showcase, or the last edit_theme result). The write is refused if the file " +
            "changed since.",
        },
      },
      required: ["showcaseId", "edits"],
    },
  },
  {
    name: "list_templates",
    description:
      "The video templates a new showcase can start from: what kind of video it is (a " +
      "product launch, a feature explainer, a worked example, a how-to, a code " +
      "issue, a code change, or one the library added in showcase_templates/). Each has a name, " +
      "a one-line description, its settings (targetMs, sceneMaxMs, view), its starting scenes, " +
      "and usually a picker: who watches it (audience), what it is for (goal: persuade, " +
      "explain, teach or report), what a request usually starts from, where it is shown, what " +
      "it is not for, and example requests. Match the user's request and what they handed you " +
      "against the pickers to recommend one. Before you write a new showcase, show the user " +
      'these names and descriptions and ask them to pick one, or "other". With id, returns that template\'s guidance in full: what this kind of video ' +
      "is for, what each scene should do, and good and bad titles. Follow it while you " +
      "write a showcase whose meta.template names it. problems lists template files that " +
      "couldn't be read.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "A template's id, for its full guidance" },
      },
    },
  },
  {
    name: "create_showcase",
    description:
      "Make a new showcase folder in the library from a name — the same scaffold as the " +
      "studio's + card: <id>/showcase.yaml and an empty assets/ folder, the id made from " +
      "the name (lower case, dashes). Ask the user for the template first (list_templates). " +
      "With template, the showcase gets that template's settings (meta.targetMs, " +
      "meta.sceneMaxMs; left out for view embed, a regular YouTube video, unless the " +
      "template is written for 4:3), meta.template naming it, and its starting scenes, and " +
      "the result carries the template's guidance to follow while you write. template: " +
      "view is where the user said the video goes (list_templates' views says how to ask), " +
      "written as meta.view. " +
      "Pass audience, the user's answer to \"who watches it, and what do they already " +
      'know?" (written as meta.audience), and goal, the answer to "what is it for?" ' +
      "(persuade, explain, teach or report; written as meta.goal), whenever the user has " +
      "answered them, and write the script for that audience. " +
      '"other" (or none) gives a one-scene starter; with "other", ask the user what the ' +
      "video is for and pass the answer as purpose (it goes in meta.notes). Returns {id, " +
      "path, template?}. Then write an outline (titles and notes, no captions or media) and " +
      "stop for the user to review it on the script page; see the guide's 'A new showcase: " +
      "outline first'. Once they say go ahead, write the script with edit_showcase, and add " +
      "the recording and pictures with add_asset. Refused when a showcase of that id exists, the template " +
      "isn't one, or the studio is locked to one showcase.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "The showcase's title" },
        view: {
          type: "string",
          enum: PLAYER_VIEWS,
          description: "Where the video goes: tiktok (9:16), embed (4:3) or screens (App Store)",
        },
        template: {
          type: "string",
          description: 'A template id from list_templates, or "other"',
        },
        purpose: {
          type: "string",
          description: 'What the video is for, in the user\'s words (for "other")',
        },
        audience: {
          type: "string",
          description:
            'Who watches the video and what they already know, e.g. "developers who already use the product"',
        },
        goal: {
          type: "string",
          enum: Object.keys(SHOWCASE_GOALS),
          description: Object.entries(SHOWCASE_GOALS)
            .map(([goal, meaning]) => `${goal}: ${meaning}`)
            .join("; "),
        },
      },
      required: ["name"],
    },
  },
  {
    name: "read_showcase",
    description:
      "Read a showcase's showcase.yaml as it is on disk now, with its version (a content " +
      "hash). Pass the version to edit_showcase as ifVersion. When the showcase has a " +
      "theme.yaml, its text follows, and themeVersion is the version to pass to edit_theme " +
      "(null when there is none). Also returns the path of the studio's change log, where " +
      "every edit made in the studio lands as one JSON line. When the showcase has a " +
      "cover, its cover.yaml comes too, with coverVersion — pass that to edit_cover as " +
      "ifVersion.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
      },
      required: ["showcaseId"],
    },
  },
  {
    name: "edit_cover",
    description:
      "Make or change a showcase's cover: the still image TikTok, Instagram and YouTube " +
      "Shorts show before the video plays, and the regular YouTube video's 16:9 thumbnail " +
      "(youtube43) (cover.yaml, beside showcase.yaml). The same " +
      "write path as the Cover page: comments survive, values are checked, a bad edit is " +
      "refused with the reason, and the edits land as ONE write (none if any fails). The " +
      "first edit makes the file. Each edit is {destination?, name, value}: leave " +
      "destination out to set the default every destination starts from, or name one — " +
      `${Object.keys(COVER_DESTINATIONS).join(", ")} — to change that field there only. ` +
      'null or "" removes the field. Fields: ' +
      Object.entries(COVER_FIELDS)
        .map(([name, field]) => `${name} (${field.description})`)
        .join("; ") +
      ". Graphics are TSX files in the showcase's graphics/, as for a scene; the cover " +
      "draws them finished. Check the result with screenshot_cover. Returns {applied, " +
      "version}. Pass ifVersion — coverVersion from read_showcase, or your last edit_cover's " +
      "version; null when the showcase has no cover yet — so an edit the user made on the " +
      "Cover page meanwhile is never overwritten unseen.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
        edits: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            properties: {
              destination: { type: "string", enum: Object.keys(COVER_DESTINATIONS) },
              name: { type: "string", enum: Object.keys(COVER_FIELDS) },
              value: {},
            },
            required: ["name", "value"],
          },
        },
        ifVersion: {
          type: ["string", "null"],
          description:
            "The cover.yaml version these edits were made against (coverVersion from " +
            "read_showcase, or the last edit_cover result); null for a showcase with no " +
            "cover yet. The write is refused if the file changed since.",
        },
      },
      required: ["showcaseId", "edits"],
    },
  },
  {
    name: "screenshot_cover",
    description:
      "Render a showcase's cover and return it as an image — exactly what the saved cover " +
      "shows (1080×1920, or youtube43's 1280×720 thumbnail; graphics drawn finished), at " +
      'half size unless size: "full". ' +
      "destination picks that destination's cover; without it, the default. Use it after " +
      "edit_cover, or after editing a graphic the cover draws. At 9:16 the cover's text and " +
      "graphics belong in the middle 3:4: the profile grids cut 12.5% off the top and the " +
      "bottom. On the 16:9 thumbnail, keep the bottom-right corner clear: YouTube shows the " +
      "video's length there.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
        destination: { type: "string", enum: Object.keys(COVER_DESTINATIONS) },
        size: { type: "string", enum: ["half", "full"] },
      },
      required: ["showcaseId"],
    },
  },
  {
    name: "save_cover_picture",
    description:
      "Save a picture for the cover from a moment of the video, the way the Cover page's " +
      "picker does, and return its asset key; then set it as the cover's picture with " +
      'edit_cover {name: "picture", value: <key>}. atMs is a time in ms from the start of ' +
      "the video (find the moment with screenshot_frame). The studio decides what that " +
      "moment gives: a scene with footage gives a frame of its clip, without captions or " +
      "the brand mark (kind: frame); a scene with an image gives that image, and nothing is " +
      "written (kind: image); a scene that is text or a diagram gives the whole slide as " +
      "the video draws it (kind: scene). whole: true takes the whole slide even on a scene " +
      'with footage or an image. For a whole slide: view "tiktok" (9:16, 1080×1920) or ' +
      '"43" (the 4:3 video, 1440×1080), by default 4:3 when the showcase is made for the ' +
      "4:3 view; title, captions and mark (the brand mark) are left out unless true, since " +
      "the cover draws its own headline. The same moment and choices make the same file.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
        atMs: { type: "number", description: "A time in ms from the start of the video" },
        whole: { type: "boolean" },
        view: { type: "string", enum: ["tiktok", "43"] },
        title: { type: "boolean" },
        captions: { type: "boolean" },
        mark: { type: "boolean" },
      },
      required: ["showcaseId", "atMs"],
    },
  },
  {
    name: "add_asset",
    description:
      "Put files into a showcase's assets/ folder, from paths on this machine. Use it for " +
      "an image or video the user dropped into the chat (Claude Code writes those to a file " +
      "and gives you its path), and for anything you captured yourself, such as a screenshot " +
      "of the user's app. Returns each asset's key — the name without its extension — which " +
      "is what a scene's media refers to. A name already taken is never overwritten: the " +
      "copy becomes shot-2.png beside shot.png, and the result says so. Diagrams and " +
      "explainers don't belong here: write those as TSX graphics (the guide says how).",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
        files: {
          type: "array",
          items: {
            type: "object",
            properties: {
              path: { type: "string", description: "The file to copy in, on this machine" },
              name: {
                type: "string",
                description:
                  "What to call it in assets/ (default: the file's own name). Name it for " +
                  "what it shows — the key comes from this.",
              },
            },
            required: ["path"],
          },
          description: "The files to add",
        },
      },
      required: ["showcaseId", "files"],
    },
  },
  {
    name: "ffmpeg",
    description:
      "Run the bundled ffmpeg and put its output in a showcase's assets/ folder. Use it for " +
      "every clip, audio track or still that ffmpeg makes for a showcase — cutting a scene's " +
      "clip from the master recording, extracting or retiming audio, transcoding — instead " +
      "of running ffmpeg yourself with a path into assets/. `args` is ffmpeg's command line " +
      "without the output path, as a list of strings (no shell); the studio runs it from the " +
      "showcase folder, so inputs can be named as assets/master.mov. The studio writes the " +
      "output to a temporary file and renames it into assets/ as `output` only when ffmpeg " +
      "succeeds, so the player never sees a half-written file and re-cutting a clip that is " +
      "on screen works. An `output` name already in assets/ is replaced — that is what a " +
      "re-cut is. Returns the asset's key (the name without its extension), whether it " +
      "replaced a file, and the output's duration in ms. On failure, the error carries " +
      "ffmpeg's own message, and assets/ is left as it was. ffmpeg is still fine to run " +
      "yourself for reading — probing a duration, grabbing a frame into a temporary folder.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
        output: {
          type: "string",
          description:
            "The file to make in assets/, e.g. clip-hook.mp4 — a name, no folder. Its " +
            "extension picks the container. Name it for what it shows: the key comes from it.",
        },
        args: {
          type: "array",
          items: { type: "string" },
          description:
            'ffmpeg\'s arguments, in order, without the output path: e.g. ["-ss", "12.4", ' +
            '"-i", "assets/master.mov", "-t", "6", "-an", "-c:v", "libx264", "-pix_fmt", ' +
            '"yuv420p"]. -y and -nostdin are added for you.',
        },
      },
      required: ["showcaseId", "output", "args"],
    },
  },
  {
    name: "commit_showcase",
    description:
      "Commit a showcase's changes to git now, with your own message. In the studio Claude " +
      "Code starts, the studio makes no commits on its own — this is how your work gets " +
      "committed, including files you wrote with your own tools (a TSX graphic). " +
      "Elsewhere the studio commits its own writes a few seconds after they " +
      "stop. Either way, call this after you finish a meaningful step, to give it a clear " +
      'name ("Retime scenes to the new voiceover"), and before you run git commands ' +
      "yourself. Only the showcase's folder " +
      "is committed — other staged or unstaged work in the repository is left as it is. The " +
      'subject becomes "<showcaseId>: <message>". Returns {committed: true, sha, message, ' +
      "files}, or {committed: false, reason} when there was nothing to commit or git isn't " +
      "ready (not a repository, a merge in progress, a detached HEAD, commits turned off).",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
        message: {
          type: "string",
          description: "What this step did, in plain words (the commit subject)",
        },
      },
      required: ["showcaseId", "message"],
    },
  },
  {
    name: "validate",
    description:
      "Parse and build every showcase in the library exactly as the app does. Returns the " +
      "showcases that loaded (id, title, slides, runtime, and the target runtime when " +
      "meta.targetMs sets one), the warnings (per scene: a field that isn't one or is in the " +
      "wrong place, against .studio/showcase.schema.json; a wrong value; themes and media; " +
      "a graphic timed to a caption id its scene doesn't have; " +
      "a picture or graphic a scene names that has no file yet, with `file`, where to put it " +
      "in the showcase's folder (graphics/<key>.tsx, assets/<key>.*); " +
      "length — a scene over its maxMs or meta.sceneMaxMs says how far over and why, a " +
      "showcase over meta.targetMs names its longest scenes), and, for any showcase that " +
      "failed, the error message; a warning with an empty showcaseId is about the library's " +
      "showcase_settings.yaml; for a showcase whose media the studio builds, `media` " +
      "{kind, upToDate, stale, problem?}. Use it after YAML edits to confirm nothing broke, " +
      "read the length warnings before telling the user a showcase is done, and never leave " +
      "a warning unresolved.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "showcase_status",
    description:
      "What's done and what's left for one showcase: the same summary the studio page shows " +
      "in the marks on its rail, the scene dots and the Checks card, so your answer matches what the " +
      "user sees. Returns `steps` (script, built — left out when the studio builds nothing " +
      "for this showcase — cover, for the cover of the showcase's format (optional, never " +
      "counted as left to do), exported, for the video of the showcase's format, and posted; " +
      "each state ok, warn, todo or busy, with a few words and a tip naming what's left), " +
      '`length` {durationMs, targetMs, over}, `checks` (everything left: its scene, or "" ' +
      "for the whole video; kind captions, picture, graphic, faces, warning, build or length; level " +
      '"warn" for a problem to fix, "todo" for work not done yet, such as a slide with no ' +
      "captions — a title card, a statement slide with a title and a picture, needs none; " +
      "the message; where it came from; for a picture or graphic with no file yet, `file`, " +
      "where it goes in the showcase's folder), `toFix` and `toDo` (how many of each), and " +
      "`scenes` (each scene's state). It reads what is already known — validate's warnings, the build, the " +
      "export records, the post links, and the last check_framing result while it still fits " +
      '— and runs nothing. Use it to answer "what\'s left?" and before telling the user a ' +
      "showcase is ready to post.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
      },
      required: ["showcaseId"],
    },
  },
  {
    name: "check_framing",
    description:
      "Find captions that sit over a face in the TikTok video of one showcase. For every " +
      "caption on a scene whose picture fills the frame (footage, feature screenshots, a " +
      "full-bleed statement), it renders the frame at the middle of that caption the way the " +
      "export renders it, finds the faces in it, and reports each caption whose chip covers " +
      "one: the scene, the time, where the face and the caption sit (percent of the frame, " +
      "from the top), and the fix — lift the picture with media.tiktok {fit: fill, focus: " +
      "bottom, bands: blur, area: {bottom: N%}}, or move the caption (position: top). Nothing " +
      "is written: apply the fix with edit_showcase, then look with screenshot_frame at the " +
      "time it names. Useful on a recorded pitch (a phone selfie puts the face right where " +
      "the bottom captions go) after a build or after changing a footage scene's media, " +
      "captions or TikTok fit. Takes a few seconds per showcase; a showcase unchanged since " +
      "its last check answers at once. The face finder is Apple's Vision framework, so on " +
      "Windows it answers {available: false, reason} — look at the frames yourself.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
      },
      required: ["showcaseId"],
    },
  },
  {
    name: "transcribe",
    description:
      "Voice-to-text with timestamps: transcribe a recording (whisper.cpp, run locally). " +
      "Name it as {showcaseId, asset} — the asset key, the way add_asset and screenshot_frame " +
      "name files — or as {file}, a path. Returns sentence segments with per-word timestamps " +
      "in milliseconds — whole " +
      "words, so they match caption words one for one. Use it to find what a recording says " +
      "and when: choosing cut points for a take, or checking a line — silencedetect only finds " +
      "pauses, this finds the words. First use downloads the speech model (~142MB), so the " +
      "first call can take a minute.\n" +
      "A long recording can take many minutes, and there is no limit on that: when it isn't " +
      'done after 50 seconds the result is {jobId, status: "running"} in place of the ' +
      "transcript. Wait on it with transcribe_status {jobId, waitMs}; calling transcribe " +
      "again for the same recording joins the same job.\n" +
      "Pass save: true to also write the recording's editable transcript beside it " +
      "(assets/<recording>.transcript.json). That file is what build_media turns into the " +
      "showcase's karaoke words file. The build times each scene's caption words against the " +
      "recording itself, in the captions' spelling, so the transcript only has to say what " +
      "was said, not exactly when. A mishearing in the transcript is fixed in its " +
      "`corrections` list — {at, text} respells the word starting at that millisecond, " +
      "{at, text, through} folds the words up to `through` into one, {at, start, end} moves a " +
      "word. Corrections are re-applied after every re-transcribe, found by whisper's spelling " +
      "when its times move a little, and so is a word you respell in the file itself, so " +
      "nothing is lost by transcribing again.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: {
          type: "string",
          description: "The showcase's folder name (with asset)",
        },
        asset: {
          type: "string",
          description:
            "The recording in that showcase's assets/ folder, by key (take-8) or file name " +
            "(take-8.mp4)",
        },
        file: {
          type: "string",
          description:
            "Instead of showcaseId and asset: the recording as a path — absolute, or " +
            "relative to the showcases library root or to any showcase folder (e.g. " +
            "nova/assets/voiceover.mp3 or assets/voiceover.mp3)",
        },
        save: {
          type: "boolean",
          description:
            "Write the recording's editable transcript beside it, keeping the corrections an " +
            "existing one carries",
        },
      },
    },
  },
  {
    name: "transcribe_status",
    description:
      "Check on a transcribe job that was still running: status (running | done | failed | " +
      "canceled) and what it is doing now; when it is done, the same fields transcribe " +
      "returns (text, segments, and transcript when saved). Pass waitMs to wait for the job " +
      "inside the call (up to 120000 ms); for a long recording, wait in a few calls and " +
      "tell the user between them.",
    inputSchema: {
      type: "object",
      properties: {
        jobId: { type: "string" },
        waitMs: {
          type: "number",
          description: "How long to wait for the transcript before answering (0–120000 ms)",
        },
      },
      required: ["jobId"],
    },
  },
  {
    name: "transcribe_cancel",
    description: "Cancel a running transcribe job: whisper is stopped and nothing is saved.",
    inputSchema: {
      type: "object",
      properties: { jobId: { type: "string" } },
      required: ["jobId"],
    },
  },
  {
    name: "build_media",
    description:
      "Build a recorded pitch's media from its cut list — the voiceover, one muted clip per " +
      "footage scene, the karaoke words file, and every scene's durationMs. The studio does " +
      "this on its own a few seconds after the cut list, a caption, the recording or the transcript " +
      "changes, and before any export or screenshot, so you rarely need to ask; call it to " +
      "force a rebuild, to build only some scenes, or to get a jobId to wait on with " +
      "build_status {waitMs} before you look at the result. Returns the running build of " +
      "the showcase when there is one, else starts one and returns its jobId.\n" +
      "The cut list lives in showcase.yaml: meta.source names the master recording " +
      "({video, speed}), and each scene's `take` names the span of it that scene owns " +
      "({from, to} in seconds; {silence: <seconds>} for a card with nothing spoken over it; a " +
      "list of spans to drop a pause; {audio: [...], video: [...]} when the picture " +
      "fast-forwards a pause the sound cuts out). Everything else is derived, so the picture " +
      "and the voice cannot drift apart — never pin durationMs by hand on a built showcase, " +
      "and never cut clips with your own ffmpeg calls or a script.\n" +
      "To keep the recording's timing in another voice, add meta.voiceover {elevenlabs: " +
      "{voice, voiceChanger: true}}: the joined voiceover goes through ElevenLabs' Voice " +
      "Changer, on the user's own account (the guide says how). `force` calls it again.\n" +
      "Builds are idempotent: only outputs whose inputs changed are rebuilt. `force` rebuilds " +
      "everything; `only` limits it to those scene ids. studio_info's `media` says whether " +
      "a showcase is up to date.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
        force: {
          type: "boolean",
          description: "Rebuild every output, even the ones whose inputs are unchanged",
        },
        only: {
          type: "array",
          items: { type: "string" },
          description: "Build only these scenes' clips (the voiceover is built when listed too)",
        },
      },
      required: ["showcaseId"],
    },
  },
  {
    name: "build_voiceover",
    description:
      "Make a synthesized voiceover from a showcase's captions with AWS Polly, on the user's " +
      "own AWS account (through the aws command), or with ElevenLabs (on the account whose " +
      "key is in ELEVENLABS_API_KEY) — the track, the karaoke words file, and " +
      "every caption's durationMs. The studio does this on its own a few seconds after a " +
      "caption or the voice settings change, and before any export or screenshot; call it " +
      "to force a rebuild or to get a jobId to wait on with build_status {waitMs}. Returns " +
      "the running build of the showcase when there is one, else starts one.\n" +
      "The settings live in showcase.yaml's meta.voiceover: one voice block, which says who " +
      "makes the voice and holds only its settings — polly {voice (default Matthew), engine " +
      "(generative | neural | standard | long-form; default generative); no profile or region: " +
      "the user sets AWS_PROFILE or the aws command's default profile for themselves} or elevenlabs {voice (an ElevenLabs voice " +
      "id, required), model (default eleven_multilingual_v2)}; with neither, Polly's " +
      "defaults — then track (the asset key, default voiceover), say " +
      '(how a word is spoken, with the caption left as written: {GitHub: "Git Hub", records: ' +
      '{ipa: "rɪˈkɔːrdz"}}; showcase_settings.yaml\'s say is the same for the whole library)}. ' +
      "Each caption gets one window: 250 ms lead + its spoken length + 450 ms tail, the last " +
      "one 1.5 s more for the end card (leadMs, tailMs, holdMs change those). The pins add up " +
      "to the track, so never pin durationMs by hand on a voiced showcase, and never make " +
      "the voice with your own Polly, ElevenLabs or ffmpeg calls.\n" +
      "Idempotent: clips are cached by provider, voice, engine or model and the text sent, so " +
      "only captions that changed, or that hold a word whose say entry changed, call " +
      "the voice again. `force` makes every clip again. Polly needs the aws command signed in, " +
      "ElevenLabs needs ELEVENLABS_API_KEY (in the environment, or a .env git ignores); which " +
      "account pays is the user's to say. Without " +
      "whisper the words file falls back to estimated word times (the notes say so).\n" +
      "To voice some scenes and not others — try a voice on one scene, or voice one scene of a " +
      "showcase whose other scenes keep their own timing — pass `only`: it is written to " +
      "meta.voiceover.scenes, so the automatic build keeps to those scenes too. The other " +
      "scenes are silence on the track for as long as they show, and their durationMs is left " +
      "alone. A showcase cut from a recording (meta.source) can't be voiced, in part or whole.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
        force: {
          type: "boolean",
          description: "Call the voice again for every caption, even the unchanged ones",
        },
        only: {
          type: "array",
          items: { type: "string" },
          description:
            "Scene ids: read these scenes and no others, now and in every build after " +
            "(written to meta.voiceover.scenes). Leave out to read what the showcase says.",
        },
      },
      required: ["showcaseId"],
    },
  },
  {
    name: "build_status",
    description:
      "Check on a build_media or build_voiceover job: status (running | done | failed | canceled), what it is " +
      "doing now, and when it is done, what it built, what it left alone, the pins it wrote, " +
      "and any notes worth telling the user. Pass waitMs to wait for the build inside the call (up to 120000 ms).",
    inputSchema: {
      type: "object",
      properties: {
        jobId: { type: "string" },
        waitMs: {
          type: "number",
          description: "How long to wait for the build before answering (0–120000 ms)",
        },
      },
      required: ["jobId"],
    },
  },
  {
    name: "build_cancel",
    description: "Cancel a running build_media or build_voiceover job.",
    inputSchema: {
      type: "object",
      properties: { jobId: { type: "string" } },
      required: ["jobId"],
    },
  },
  {
    name: "script",
    description:
      "The showcase's narration script as share-ready plain text: a title header, the " +
      "description, then one block per scene — '--- Scene N · theme · eyebrow · title' over the " +
      "indented spoken lines (captions and support, read verbatim in order).",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
      },
      required: ["showcaseId"],
    },
  },
  {
    name: "check_script",
    description:
      "The narration alone, for a reader with none of your context. Returns {brief, lines, " +
      "recorded, next}: brief is the whole prompt — every caption in order, numbered, and the " +
      "request to read it aloud and mark each line a person wouldn't say — to hand verbatim to a " +
      "fresh subagent that sees nothing else. lines maps each number to its sceneId and text. " +
      "Rewrite the lines it marks with edit_showcase, keeping what each one says. Run it before " +
      "reporting captions as done; see the guide's 'Narration'.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
      },
      required: ["showcaseId"],
    },
  },
  {
    name: "check_titles",
    description:
      "The slide titles alone, for a reader with none of your context. Returns {brief, check, slides, next}: " +
      "brief is the whole prompt — the titles in order, numbered, and the question: 'what does each " +
      "slide show?', or for a template whose titles follow a story (check: story) 'which part of " +
      "the video is each slide, and which titles can't you take in at a glance?' — to hand verbatim to a fresh subagent that sees nothing else (no notes, no " +
      "captions, no repository). slides maps each number to its sceneId, title, eyebrow, long (true for a title over one line) and what the slide shows: " +
      "its captions (said) once it has them, or its note while it is still an outline. Compare each answer with that. " +
      "A title is a few words that say where the viewer is: fix one by making it shorter or plainer, never longer. Run it before showing an outline to " +
      "the user and before reporting a showcase as done; see the guide's 'Check the titles'.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
      },
      required: ["showcaseId"],
    },
  },
  {
    name: "share_status",
    description:
      "Where a showcase stands for posting to TikTok, Instagram, YouTube Shorts and YouTube " +
      "(destinations tiktok, instagram, youtube, youtube43): for each destination, the text " +
      "it would post with (caption, hashtags, title — the showcase's publish: block with " +
      "that destination's overrides; `from` says where each came from), `paste` (the " +
      'caption box\'s text), `exportKind` (the video it takes: the 9:16 "video" for the ' +
      'first three, the 4:3 "video-43" for a regular YouTube upload), and `problems` (over ' +
      "a limit, too long a video, no title — all four destinations are checked, so act only " +
      "on those the user is posting to, and never shorten a video to suit one they " +
      "aren't); the full-quality exports by kind and whether " +
      "each is `current` (it matches the showcase as it is now); and the hand-offs so far, " +
      "with their post links. `page` is the Share page's URL — open it for the user. Write " +
      "the text with edit_showcase (publish.set).",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
      },
      required: ["showcaseId"],
    },
  },
  {
    name: "share",
    description:
      "Hand a showcase's video off for posting to one destination, from this computer: " +
      "copies the destination's caption to the clipboard, opens its upload page in the " +
      "user's browser, and shows the video file in Finder or Explorer. The user then drags " +
      "the file onto the page, pastes, and posts — nothing is posted for them. Needs a " +
      'current export of the kind the destination takes: the full-quality video ("video" ' +
      'for tiktok, instagram and youtube; "video-43" for youtube43, the regular YouTube ' +
      'upload), or with quality: "draft" that kind\'s quick draft (half size, 12 fps) — good ' +
      "for trying the steps out, not for the real post. When there isn't one, nothing " +
      "happens and the result says so " +
      "(with about how long an export takes) — confirm with the user, run export, wait for " +
      "export_status to say done, then call share again. Ask the user which destination if " +
      "they didn't say. To AirDrop the video to a phone instead, send the user to the Share " +
      "page.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
        destination: { type: "string", enum: DESTINATION_IDS },
        quality: {
          type: "string",
          enum: ["full", "draft"],
          description: "Which export to post (default full)",
        },
      },
      required: ["showcaseId", "destination"],
    },
  },
  {
    name: "share_record",
    description:
      "Keep a post's link once the user has posted: it is saved with the newest hand-off to " +
      "that destination that has no link yet (or a new record when there is none), and " +
      "shows in the Share page's history. The link must be on the destination's own site.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
        destination: { type: "string", enum: DESTINATION_IDS },
        url: { type: "string", description: "The post's link" },
      },
      required: ["showcaseId", "destination", "url"],
    },
  },
  {
    name: "export",
    description:
      "Start an export of a showcase as a background job — returns a jobId immediately; poll " +
      "export_status (you can keep working meanwhile). A recorded or voiced showcase whose " +
      'media is out of date is built first, as part of the job. Kinds: "video-draft" renders a fast, ' +
      "small MP4 (12fps, half size) — use it freely to check your work while iterating; " +
      '"video" is the full-quality 1080×1920 (9:16) TikTok render and takes minutes — confirm with the user ' +
      'before starting one; "video-43" / "video-43-draft" render the 4:3 embed canvas ' +
      "(1440×1080, for YouTube and desktop embeds — feature and footage scenes show text " +
      'beside the media); "screens" captures the App Store screenshot set; "screens-43" ' +
      "saves one 4:3 still per scene (1440×1080, as the 4:3 video draws it near the " +
      'scene\'s end, animations finished) for a slideshow; "script" ' +
      "writes the narration as <id>_script.txt (instant). Output lands in " +
      "~/Downloads/showcase-exports/<id>, named <id>[_43][_draft].mp4 (screenshots in " +
      "screens/, 4:3 slides in screens-43/, each NN-<sceneId>.png); older exports move to " +
      "history/ in that folder, numbered (history/<id>_draft.1.mp4, history/screens.1/). One " +
      "export runs at a time, shared with the studio's Export button. Full-quality videos " +
      '("video", "video-43") are unlimited on the free plan, which shares template data, ' +
      "and with a subscription. A free one is refused only when the studio can't share " +
      "(offline for 7 days, say): the job fails with a message to pass on; the user " +
      "subscribes under the studio's gear. Drafts, screens, screens-43 and script are " +
      "always free.",
    inputSchema: {
      type: "object",
      properties: {
        showcaseId: { type: "string", description: "The showcase's folder name" },
        kind: { type: "string", enum: EXPORT_KINDS },
      },
      required: ["showcaseId", "kind"],
    },
  },
  {
    name: "export_status",
    description:
      "Check on an export job: status (running | done | failed | canceled), the current " +
      "progress label, and the output path once done. Pass waitMs to wait for the job " +
      "inside the call (up to 120000 ms) and get its status when it finishes or the wait " +
      "runs out — one call instead of polling; a full-quality video takes minutes, so " +
      "wait in a few calls and tell the user between them.",
    inputSchema: {
      type: "object",
      properties: {
        jobId: { type: "string" },
        waitMs: {
          type: "number",
          description: "How long to wait for the job before answering (0–120000 ms)",
        },
      },
      required: ["jobId"],
    },
  },
  {
    name: "export_cancel",
    description: "Cancel a running export job.",
    inputSchema: {
      type: "object",
      properties: { jobId: { type: "string" } },
      required: ["jobId"],
    },
  },
];

/** Resolves a tool-supplied file path against the library layout. */
function resolveAudio(file, showcasesDir) {
  if (path.isAbsolute(file)) return existsSync(file) ? file : undefined;
  const direct = path.join(showcasesDir, file);
  if (existsSync(direct)) return direct;
  for (const entry of readdirSync(showcasesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const nested = path.join(showcasesDir, entry.name, file);
    if (existsSync(nested)) return nested;
  }
  return undefined;
}

/* What a recording's asset key can be the key of: the sound and video
 * files whisper can read. A transcript or words file beside the
 * recording shares its key and is never the recording. */
const RECORDING_EXTENSIONS = new Set([
  ".mp4",
  ".mov",
  ".m4v",
  ".webm",
  ".m4a",
  ".mp3",
  ".wav",
  ".aac",
  ".ogg",
  ".flac",
]);

/** The recording a transcribe call names: {showcaseId, asset} — the
 *  asset key or file name in that showcase's assets/ folder, the way
 *  the other tools name files — or {file}, a path. Throws when it names
 *  nothing, saying what was looked for and where. */
export function resolveRecording(args, showcasesDir) {
  const showcaseId = String(args.showcaseId ?? "");
  const asset = String(args.asset ?? "");
  const file = String(args.file ?? "");
  if (asset || (showcaseId && !file)) {
    if (!showcaseId || !asset) {
      throw new Error(
        "Name the recording as {showcaseId, asset} — the showcase's folder name and the " +
          "recording's asset key (take-8) or file name (take-8.mp4) — or as {file}, a path.",
      );
    }
    const assetsDir = path.join(showcasesDir, showcaseId, "assets");
    if (!existsSync(assetsDir)) {
      throw new Error(
        `No showcase named "${showcaseId}" in the library (no ${showcaseId}/assets).`,
      );
    }
    const names = readdirSync(assetsDir);
    const found =
      names.find((n) => n === asset && RECORDING_EXTENSIONS.has(path.extname(n).toLowerCase())) ??
      names.find(
        (n) =>
          path.basename(n, path.extname(n)) === asset &&
          RECORDING_EXTENSIONS.has(path.extname(n).toLowerCase()),
      );
    if (!found) {
      throw new Error(
        `No recording named "${asset}" in ${showcaseId}/assets (looked for a sound or video ` +
          `file by that key or file name).`,
      );
    }
    return path.join(assetsDir, found);
  }
  const audioPath = file && resolveAudio(file, showcasesDir);
  if (!audioPath) {
    throw new Error(
      `No file named "${file}" found (looked in the library root and each showcase folder; ` +
        `absolute paths work too). Or name it as {showcaseId, asset}.`,
    );
  }
  return audioPath;
}

/* How long transcribe waits before it answers with a jobId instead: long
 * enough that a short recording is one call, and under the one minute
 * some MCP clients give a call. */
export const TRANSCRIBE_WAIT_MS = 50_000;

const json = (value) => ({ content: [{ type: "text", text: JSON.stringify(value) }] });

/** Builds a showcase's media first when it is out of date, so a
 *  screenshot or a check never shows stale clips (server/auto-build.mjs). */
async function builtFirst(context, showcaseId, tool) {
  const id = String(showcaseId ?? "");
  if (!id || !context.autoBuild) return;
  await context.autoBuild.ensureBuilt(id, {
    by: "claude",
    why: `${id}'s media was out of date before ${tool}`,
  });
}

/** The refusal for an edit made against an old version: what the change
 *  log recorded since that version, one JSON line per write. */
function staleEditMessage(
  changeLog,
  showcaseId,
  ifVersion,
  currentVersion,
  file = "showcase.yaml",
) {
  const { known, entries } = changeLog?.since(showcaseId, file, ifVersion) ?? {
    known: false,
    entries: [],
  };
  const lastVersion = entries.findLast((e) => e.file === file)?.version;
  const lines = [`${file} changed since version ${ifVersion} — nothing was written.`];
  if (!known) {
    lines.push(
      "The change log has no record of that version: the file was changed outside the studio " +
        "(a hand edit, git) or longer ago than the log keeps." +
        (entries.length ? " The showcase's latest logged changes:" : ""),
    );
  } else if (entries.length === 0) {
    lines.push("The studio logged no changes since then: the file was changed outside the studio.");
  } else {
    lines.push("The studio logged these changes since then, oldest first:");
  }
  lines.push(...entries.map((entry) => JSON.stringify(entry)));
  if (known && entries.length > 0 && lastVersion !== currentVersion) {
    lines.push("The file was also changed outside the studio after the last of these.");
  }
  lines.push(
    `The current version is ${currentVersion ?? "none (the file is gone)"}. Read the ` +
      "showcase again (read_showcase), check your edits against it, and retry with the new " +
      "version as ifVersion.",
  );
  return lines.join("\n");
}

/** The line under a frame: when it is, what the page showed there, and
 *  how it was rendered — "Frame at 24500 ms (0:24.5) — scene
 *  \"grand-finale\" (3 of 5, 1200 ms in), caption 1 of 1 (\"to a grand
 *  finale…\"); TikTok view, 540×960 (half size), animations finished,
 *  safe area shaded." */
export function frameLine(frame, { view, width, height, size, animations, safeArea }) {
  const parts = [`Frame at ${frame.atMs} ms (${formatClock(frame.atMs)})`];
  const shows = [];
  if (frame.scene) {
    shows.push(
      `scene "${frame.scene.id}" (${frame.scene.index + 1} of ${frame.scene.count}, ` +
        `${frame.scene.elapsedMs} ms in)`,
    );
    const caption = frame.caption;
    if (caption) {
      const text = caption.text.length > 60 ? `${caption.text.slice(0, 59)}…` : caption.text;
      shows.push(`caption ${caption.index + 1} of ${caption.count} ("${text}")`);
    } else {
      shows.push("no caption");
    }
  }
  const how = [
    view === "43" ? "4:3 view" : "TikTok view",
    `${width}×${height}${size === "half" ? " (half size)" : ""}`,
    animations === "live" ? "animations live" : "animations finished",
    ...(safeArea ? ["safe area shaded"] : []),
  ];
  return `${parts.join("")}${shows.length ? ` — ${shows.join(", ")}` : ""}; ${how.join(", ")}.`;
}

/** The most a status call waits for a job, and how often it looks. */
export const MAX_WAIT_MS = 120_000;
const WAIT_POLL_MS = 500;

/** A job's status now — or, with `waitMs`, once it is no longer running
 *  or that long has passed, whichever comes first. Null for no such job. */
export async function jobStatus(jobs, jobId, waitMs, { sleep = delay, now = Date.now } = {}) {
  const wait = Math.min(Math.max(Number(waitMs) || 0, 0), MAX_WAIT_MS);
  const deadline = now() + wait;
  let status = jobs.status(jobId);
  while (status?.status === "running" && now() < deadline) {
    await sleep(Math.min(WAIT_POLL_MS, Math.max(0, deadline - now())));
    status = jobs.status(jobId);
  }
  return status;
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs one tool against a studio. `context` is
 *  { info(), getUrl(), getShowcasesDir(), renderer, exportJobs, buildJobs,
 *  transcribeJobs, changeLog, history, share, openUrl, copyText, reveal }. */
export async function callTool(context, { name, arguments: args = {} } = {}) {
  context.onTool?.(name); // feature_used (server/telemetry/studio-telemetry.mjs)
  const showcasesDir = context.getShowcasesDir();
  const sharePage = (showcaseId) =>
    context.getUrl()
      ? `${context.getUrl()}/showcase/${encodeURIComponent(showcaseId)}/share`
      : null;
  if (name === "share_status") {
    const showcaseId = String(args.showcaseId ?? "");
    return json({ ...context.share.status(showcaseId), page: sharePage(showcaseId) });
  }
  if (name === "share") {
    const showcaseId = String(args.showcaseId ?? "");
    const destination = String(args.destination ?? "");
    const quality = args.quality === "draft" ? "draft" : "full";
    let handoff;
    try {
      handoff = context.share.handOff({ showcaseId, destination, method: "computer", quality });
    } catch (error) {
      if (!/no current (draft|full-quality) (4:3 )?video/.test(error.message)) throw error;
      const { exports } = context.share.status(showcaseId);
      /* The kind this destination takes: 9:16, or 4:3 for a regular
       * YouTube upload. */
      const base = DESTINATIONS[destination].exportKind;
      const kind = quality === "draft" ? `${base}-draft` : base;
      const minutes = Math.max(1, Math.round(exports[kind].estimateMs / 60_000));
      const draftReady = quality === "full" && exports[`${base}-draft`].current;
      return json({
        handedOff: false,
        reason: error.message,
        latestExport: exports[kind].latest,
        estimateMs: exports[kind].estimateMs,
        next:
          `Tell the user the video needs a fresh ${quality === "draft" ? "draft" : "full-quality"} ` +
          `export — about ${minutes} minute${minutes > 1 ? "s" : ""} — and with their go-ahead ` +
          `run export {kind: "${kind}"}; when export_status says done, call share again.` +
          (draftReady
            ? ' A current draft exists: share with quality: "draft" tries the steps with it now.'
            : ""),
        page: sharePage(showcaseId),
      });
    }
    const { problems } = context.share
      .status(showcaseId)
      .destinations.find((d) => d.id === destination);
    const copied = handoff.paste ? await context.copyText(handoff.paste) : false;
    context.openUrl(handoff.uploadUrl);
    context.reveal(handoff.video.file);
    return json({
      handedOff: true,
      handoff: handoff.record,
      video: handoff.video.file,
      quality,
      uploadUrl: handoff.uploadUrl,
      copied,
      ...(copied ? {} : { paste: handoff.paste }),
      /* Over a limit, no title: worth telling the user before they post. */
      problems,
      next:
        `Tell the user: the upload page is open in their browser and the video is selected in ` +
        `their file manager — drag it onto the page, ` +
        (copied ? "paste the caption (it's on the clipboard)" : "paste the caption below") +
        (handoff.record.text.title ? `, give it the title "${handoff.record.text.title}"` : "") +
        ", and post. Ask for the post's link afterwards and keep it with share_record.",
      page: sharePage(showcaseId),
    });
  }
  if (name === "share_record") {
    return json(
      context.share.recordPostUrl({
        showcaseId: String(args.showcaseId ?? ""),
        destination: String(args.destination ?? ""),
        url: args.url,
      }),
    );
  }
  if (name === "studio_info") {
    return json({
      ...context.info(),
      showcases: showcaseIndex(showcasesDir).showcases.map((s) => s.id),
      /* What a session reads before it writes: the guide, and the
       * schemas (the fields of showcase.yaml and of theme.yaml, their
       * types, where each goes), all written into the library at every
       * start. */
      guide: path.join(showcasesDir, ".studio", "GUIDE.md"),
      schema: path.join(showcasesDir, ".studio", "showcase.schema.json"),
      themeSchema: path.join(showcasesDir, ".studio", "theme.schema.json"),
      coverSchema: path.join(showcasesDir, ".studio", "cover.schema.json"),
      /* Every showcase whose media the studio builds, and whether it is
       * up to date (server/media-status.mjs). */
      media: context.mediaSummary?.() ?? [],
      changes: context.changeLog?.path(),
      ...(context.history ? { history: await context.history.status() } : {}),
      ...(context.actions ? { actions: context.actions.summary() } : {}),
      ...(context.license ? { license: context.license.status() } : {}),
      ...pageErrorField(),
    });
  }
  if (name === "commit_showcase") {
    const showcaseId = String(args.showcaseId ?? "");
    if (!showcaseId || /[/\\]|\.\./.test(showcaseId) || showcaseId.startsWith(".")) {
      throw new Error("Bad showcase id");
    }
    const message = String(args.message ?? "").trim();
    if (!message) throw new Error("Give the commit a message");
    if (!context.history) throw new Error("This studio keeps no history");
    return json(await context.history.commitNow(showcaseId, message));
  }
  if (name === "read_showcase") {
    const showcaseId = String(args.showcaseId ?? "");
    if (!showcaseId || /[/\\]|\.\./.test(showcaseId)) throw new Error("Bad showcase id");
    const file = path.join(showcasesDir, showcaseId, "showcase.yaml");
    if (!existsSync(file)) throw new Error(`No showcase named "${showcaseId}"`);
    const text = readFileSync(file, "utf8");
    const themeFile = path.join(showcasesDir, showcaseId, "theme.yaml");
    const theme = existsSync(themeFile) ? readFileSync(themeFile, "utf8") : null;
    const coverFile = path.join(showcasesDir, showcaseId, "cover.yaml");
    const cover = existsSync(coverFile) ? readFileSync(coverFile, "utf8") : null;
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({
            showcaseId,
            version: contentHash(text),
            themeVersion: theme == null ? null : contentHash(theme),
            coverVersion: cover == null ? null : contentHash(cover),
            changes: context.changeLog?.path(),
          }),
        },
        { type: "text", text },
        ...(theme == null ? [] : [{ type: "text", text: `# theme.yaml\n${theme}` }]),
        ...(cover == null ? [] : [{ type: "text", text: `# cover.yaml\n${cover}` }]),
      ],
    };
  }
  if (name === "add_asset") {
    const showcaseId = String(args.showcaseId ?? "");
    const result = addAssetPaths(showcasesDir, { showcaseId, files: args.files });
    if (!result.ok) throw new Error(result.error);
    context.changeLog?.append({
      source: "mcp",
      showcaseId,
      kind: "asset.add",
      names: result.assets.map((asset) => asset.name),
    });
    return json({ showcaseId, assets: result.assets });
  }
  if (name === "ffmpeg") {
    const showcaseId = String(args.showcaseId ?? "");
    const result = await encodeAsset(showcasesDir, {
      showcaseId,
      output: args.output,
      args: args.args,
    });
    if (!result.ok) throw new Error(result.error);
    context.changeLog?.append({
      source: "mcp",
      showcaseId,
      kind: "asset.encode",
      name: result.asset.name,
      replaced: result.replaced,
      args: args.args,
    });
    const { ok: _ok, ...rest } = result;
    return json({ showcaseId, ...rest });
  }
  if (name === "edit_showcase") {
    const showcaseId = String(args.showcaseId ?? "");
    const result = applySceneEditsToFolder(showcasesDir, {
      showcaseId: args.showcaseId,
      edits: args.edits,
      baseHash: args.ifVersion,
    });
    if (result.stale) {
      throw new Error(staleEditMessage(context.changeLog, showcaseId, args.ifVersion, result.hash));
    }
    if (!result.ok) throw new Error(result.error);
    context.changeLog?.append({
      source: "mcp",
      showcaseId,
      kind: "edit",
      file: "showcase.yaml",
      previousVersion: result.previousHash,
      version: result.hash,
      edits: args.edits,
    });
    return json({ applied: result.applied, version: result.hash });
  }
  if (name === "edit_theme") {
    const showcaseId = String(args.showcaseId ?? "");
    const result = applyThemeEditsToFolder(showcasesDir, {
      showcaseId: args.showcaseId,
      edits: args.edits,
      baseHash: args.ifVersion,
    });
    if (result.stale) {
      throw new Error(
        staleEditMessage(context.changeLog, showcaseId, args.ifVersion, result.hash, "theme.yaml"),
      );
    }
    if (!result.ok) throw new Error(result.error);
    context.changeLog?.append({
      source: "mcp",
      tool: "edit_theme",
      showcaseId,
      kind: "edit",
      file: "theme.yaml",
      previousVersion: result.previousHash,
      version: result.hash,
      edits: args.edits.map(({ key, value }) => ({ field: "theme.set", key, value })),
    });
    return json({ applied: result.applied, version: result.hash });
  }
  if (name === "edit_cover") {
    const showcaseId = String(args.showcaseId ?? "");
    const result = applyCoverEditsToFolder(showcasesDir, {
      showcaseId: args.showcaseId,
      edits: args.edits,
      baseHash: args.ifVersion,
    });
    if (result.stale) {
      throw new Error(
        staleEditMessage(context.changeLog, showcaseId, args.ifVersion, result.hash, "cover.yaml"),
      );
    }
    if (!result.ok) throw new Error(result.error);
    context.changeLog?.append({
      source: "mcp",
      tool: "edit_cover",
      showcaseId,
      kind: "edit",
      file: "cover.yaml",
      previousVersion: result.previousHash,
      version: result.hash,
      edits: args.edits.map((edit) => ({ field: "cover", ...edit })),
    });
    return json({ applied: result.applied, version: result.hash });
  }
  if (name === "save_cover_picture") {
    const showcaseId = String(args.showcaseId ?? "");
    await builtFirst(context, showcaseId, name);
    const result = await saveCoverPicture(showcasesDir, args, {
      capture: context.renderer
        ? (options) => screenshotFrame(context.renderer, context.getUrl(), showcasesDir, options)
        : undefined,
    });
    if (!result.ok) throw new Error(result.error);
    const entry = coverPictureLog(result);
    if (entry) context.changeLog?.append({ source: "mcp", tool: name, showcaseId, ...entry });
    const { ok: _ok, ...rest } = result;
    return json({ showcaseId, ...rest });
  }
  if (name === "screenshot_cover") {
    const destination = args.destination ? String(args.destination) : undefined;
    const image = await screenshotCover(context.renderer, context.getUrl(), showcasesDir, {
      showcaseId: String(args.showcaseId ?? ""),
      destination,
      size: args.size === "full" ? "full" : "half",
    });
    const thumbnail = isLandscapeCover(destination);
    return {
      content: [
        {
          type: "image",
          data: image.toString("base64"),
          mimeType: coverImage(destination).format === "jpeg" ? "image/jpeg" : "image/png",
        },
        {
          type: "text",
          text:
            `The cover of "${args.showcaseId}"` +
            (destination ? ` for ${COVER_DESTINATIONS[destination].label}` : " (the default)") +
            (thumbnail
              ? ": the regular video's 16:9 thumbnail. YouTube shows the video's length over its bottom-right corner."
              : ". The profile grids show only its middle 3:4."),
        },
      ],
    };
  }
  if (name === "script") {
    return {
      content: [{ type: "text", text: scriptText(showcasesDir, String(args.showcaseId ?? "")) }],
    };
  }
  if (name === "check_script") {
    const check = scriptCheck(showcasesDir, String(args.showcaseId ?? ""));
    const next = !check.lines.length
      ? "No scene has a caption yet, so there is nothing to check."
      : check.recorded
        ? "This showcase is cut from a recording (meta.source): its captions are what was " +
          "said, so don't rewrite them."
        : "Hand brief, exactly as it is, to a new subagent with no other context. Rewrite every " +
          "line it marks so a person would say it, keeping what the line says and its scene's " +
          "length, and run the check again.";
    return { content: [{ type: "text", text: JSON.stringify({ ...check, next }, null, 2) }] };
  }
  if (name === "check_titles") {
    const check = titleCheck(showcasesDir, String(args.showcaseId ?? ""));
    const handOver = "Hand brief, exactly as it is, to a new subagent with no other context. ";
    const next = !check.slides.length
      ? "No scene has a title, so there is nothing to check."
      : check.check === "story"
        ? handOver +
          "Then compare where it placed each slide with that slide's eyebrow and said (or note, on an outline). " +
          "Rewrite every title it placed wrongly, every title it couldn't take in at a glance, and every " +
          'title marked long, as a few words that name the slide\'s part of the story ("Before", "After", ' +
          '"How to check it"). Never fix a title by adding words: what the slide shows belongs in its ' +
          "picture and first caption. Run the check again."
        : handOver +
          "Then compare each answer with that slide's said (or note, on an outline). Rewrite every title the reader couldn't " +
          "explain or explained wrongly, so it says what is on the screen in a few words, and every title marked " +
          "long. Never fix a title by adding words: the detail belongs in the picture and the captions. Run the check again.";
    return { content: [{ type: "text", text: JSON.stringify({ ...check, next }, null, 2) }] };
  }
  if (name === "build_media" || name === "build_voiceover") {
    const showcaseId = String(args.showcaseId ?? "");
    /* The studio may already be building this showcase on its own: that
     * build is the one to wait on, unless a rebuild was asked for. */
    const running = context.buildJobs.current();
    if (running?.status === "running" && running.showcaseId === showcaseId && !args.force) {
      return json(running);
    }
    /* A build that can't start — the cut list doesn't read, or no AWS
     * profile is set up for the voice — is answered here, as the problem,
     * rather than run to fail: the Actions list already says so once,
     * from the automatic build, and a second failed record would only
     * repeat it. */
    const status = context.mediaStatus?.(showcaseId);
    if (status?.built && status.ok === false) throw new Error(status.problem);
    return json(
      context.buildJobs.start(name === "build_media" ? "build" : "voiceover", showcaseId, {
        force: args.force === true,
        only: Array.isArray(args.only) ? args.only.map(String) : undefined,
        by: "claude",
      }),
    );
  }
  if (name === "build_status" || name === "build_cancel") {
    const jobId = String(args.jobId ?? "");
    const result =
      name === "build_cancel"
        ? context.buildJobs.cancel(jobId)
        : await jobStatus(context.buildJobs, jobId, args.waitMs);
    if (!result) throw new Error(`No build job named "${jobId}"`);
    return json(result);
  }
  if (name === "export") {
    const kind = String(args.kind ?? "");
    if (!EXPORT_KINDS.includes(kind)) {
      throw new Error(`Unknown export kind "${kind}" — use one of: ${EXPORT_KINDS.join(", ")}`);
    }
    return json(context.exportJobs.start(kind, String(args.showcaseId ?? ""), { by: "claude" }));
  }
  if (name === "export_status" || name === "export_cancel") {
    const jobId = String(args.jobId ?? "");
    const result =
      name === "export_cancel"
        ? context.exportJobs.cancel(jobId)
        : await jobStatus(context.exportJobs, jobId, args.waitMs);
    if (!result) throw new Error(`No export job named "${jobId}"`);
    return json(result);
  }
  if (name === "transcribe") {
    const file = resolveRecording(args, showcasesDir);
    const { jobId } = context.transcribeJobs.start({ file, save: args.save === true });
    const result = await jobStatus(context.transcribeJobs, jobId, TRANSCRIBE_WAIT_MS);
    if (result.status === "running") {
      return json({
        ...result,
        next:
          "Still transcribing, as expected for a long recording: call transcribe_status " +
          `{jobId: "${jobId}", waitMs: 120000} until it says done, and tell the user between calls.`,
      });
    }
    if (result.status !== "done") throw new Error(result.error ?? "Transcription was canceled");
    return json(result);
  }
  if (name === "transcribe_status" || name === "transcribe_cancel") {
    const jobId = String(args.jobId ?? "");
    const result =
      name === "transcribe_cancel"
        ? context.transcribeJobs.cancel(jobId)
        : await jobStatus(context.transcribeJobs, jobId, args.waitMs);
    if (!result) {
      throw new Error(
        `No transcribe job named "${jobId}" (restarting the studio ends them: call transcribe again)`,
      );
    }
    return json(result);
  }
  if (name === "screenshot_slide") {
    await builtFirst(context, args.showcaseId, name);
    const data = await screenshotSlide(context.renderer, context.getUrl(), args);
    return {
      content: [
        { type: "image", data, mimeType: "image/png" },
        {
          type: "text",
          text: `Slide "${args.sceneId}" of "${args.showcaseId}" — App Screens presentation, media fully revealed.`,
        },
      ],
    };
  }
  if (name === "screenshot_frame") {
    await builtFirst(context, args.showcaseId, name);
    const result = await screenshotFrame(context.renderer, context.getUrl(), showcasesDir, args);
    const content = [];
    for (const frame of result.frames) {
      content.push({ type: "image", data: frame.png, mimeType: "image/png" });
      content.push({ type: "text", text: frameLine(frame, result) });
    }
    return { content };
  }
  if (name === "list_templates") {
    const { templates, problems } = listTemplates(showcasesDir);
    if (args.id != null) {
      const template = templates.find((t) => t.id === String(args.id));
      if (!template) {
        throw new Error(
          `No template named "${args.id}"${mergedTemplateNote(String(args.id))}. The templates are: ${templates.map((t) => t.id).join(", ")}`,
        );
      }
      return json({ ...templateSummary(template), ...templateGuidance(template) });
    }
    return json({
      templates: templates.map(templateSummary),
      other: "None of these: a one-scene starter. Ask the user what the video is for.",
      views: {
        ...libraryViews(showcasesDir),
        ask:
          "Templates don't say where a video goes. After the template, ask the user: TikTok, " +
          "Instagram or YouTube Shorts (tiktok, 9:16); YouTube, a docs page or LinkedIn (embed, " +
          "4:3); or App Store screenshots (screens). Offer suggested first: it is what most of " +
          "this library's showcases use. Pass the answer to create_showcase as view.",
      },
      libraryFolder: path.join(showcasesDir, LIBRARY_TEMPLATES_DIR),
      ...(problems.length > 0 ? { problems } : {}),
    });
  }
  if (name === "create_showcase") {
    if (!context.createShowcase) throw new Error("This studio can't create showcases");
    const title = String(args.name ?? "").trim();
    const template = args.template == null ? undefined : String(args.template).trim();
    if (args.view != null && !PLAYER_VIEWS.includes(args.view)) {
      throw new Error(`view must be one of: ${PLAYER_VIEWS.join(", ")}`);
    }
    const goals = Object.keys(SHOWCASE_GOALS);
    if (args.goal != null && !goals.includes(args.goal)) {
      throw new Error(`goal must be one of: ${goals.join(", ")}`);
    }
    if (args.audience != null && typeof args.audience !== "string") {
      throw new Error("audience must be text");
    }
    const result = context.createShowcase(title, {
      template,
      purpose: args.purpose,
      view: args.view,
      audience: args.audience,
      goal: args.goal,
    });
    if (!result.ok) throw new Error(result.error);
    context.changeLog?.append({
      source: "mcp",
      tool: "create_showcase",
      showcaseId: result.id,
      kind: "showcase.create",
      title,
      ...(template ? { template } : {}),
    });
    return json({
      id: result.id,
      path: path.join(showcasesDir, result.id),
      ...(result.template ? { template: templateGuidance(result.template) } : {}),
    });
  }
  if (name === "showcase_status") {
    const showcaseId = String(args.showcaseId ?? "");
    if (!showcaseId) throw new Error("showcaseId is required");
    const content = await showcaseContentFacts(context.renderer, context.getUrl(), showcaseId);
    if (!content) throw new Error(`No showcase "${showcaseId}" loaded — run validate to see why`);
    return json({ showcaseId, ...showcaseStatus(content, context.statusFacts(showcaseId)) });
  }
  if (name === "check_framing") {
    const showcaseId = String(args.showcaseId ?? "");
    if (!showcaseId) throw new Error("showcaseId is required");
    const finder = context.faceFinder ?? createFaceFinder();
    if (!finder.available) return json({ available: false, showcaseId, reason: finder.reason });
    await builtFirst(context, showcaseId, name);
    const result = await checkCaptionsOverFaces({
      renderer: context.renderer,
      appUrl: context.getUrl(),
      showcasesDir,
      showcaseId,
      finder,
      cacheFile: path.join(showcasesDir, ".studio", "build", `${showcaseId}.faces.json`),
      appVersion: context.info?.()?.version ?? null,
    });
    return json({
      available: true,
      showcaseId,
      summary: facesSummary(showcaseId, result),
      checked: result.checked,
      overlaps: result.overlaps,
      fromCache: result.fromCache,
    });
  }
  if (name === "validate") {
    const report = await validateShowcases(context.renderer, context.getUrl());
    /* The library's say list, which no page reads. */
    report.warnings = [
      ...(report.warnings ?? []),
      ...librarySay(context.getShowcasesDir()).warnings.map((message) => ({
        showcaseId: "",
        sceneId: "",
        message,
      })),
    ];
    /* Whether each built showcase's media is up to date (media-status.mjs). */
    for (const loaded of report.loaded ?? []) {
      const media = context.mediaStatus?.(loaded.id);
      if (!media?.built) continue;
      const { kind, ok, stale, upToDate, problem } = media;
      loaded.media = { kind, ...(ok ? { upToDate, stale } : { upToDate: false, problem }) };
    }
    /* Captions that graphics wait for and that aren't there, and
     * imports a graphic can't use. */
    const graphicWarnings = (report.loaded ?? []).flatMap(({ id }) => [
      ...graphicImportWarnings(showcasesDir, id),
      ...graphicTimingWarnings(showcasesDir, id),
    ]);
    if (graphicWarnings.length) report.warnings = [...(report.warnings ?? []), ...graphicWarnings];
    return { content: [{ type: "text", text: JSON.stringify(report, null, 2) }] };
  }
  throw new Error(`Unknown tool: ${name}`);
}

/** The JSON-RPC side of MCP: answers one message, or returns undefined
 *  for a notification. `callTool(params)` runs a tool and returns its
 *  result; a thrown error becomes a tool error Claude can read. `tools`
 *  is the tool list to offer. */
export function createMcpRpc({ version, callTool: runTool, tools = TOOLS }) {
  return async (message) => {
    const { id, method, params } = message ?? {};
    if (id === undefined) return undefined;
    const respond = (result) => ({ jsonrpc: "2.0", id, result });
    switch (method) {
      case "initialize":
        return respond({
          protocolVersion: PROTOCOL_VERSIONS.has(params?.protocolVersion)
            ? params.protocolVersion
            : "2025-06-18",
          capabilities: { tools: {} },
          serverInfo: { name: "showcase-studio", version },
        });
      case "ping":
        return respond({});
      case "tools/list":
        return respond({ tools });
      case "tools/call":
        try {
          return respond(await runTool(params));
        } catch (error) {
          return respond({
            content: [{ type: "text", text: String(error?.message ?? error) }],
            isError: true,
          });
        }
      default:
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Method not found: ${method}` },
        };
    }
  };
}

/** The /mcp request handler for a studio (see callTool for `context`). */
export function createMcpHandler({ version, context }) {
  const rpc = createMcpRpc({ version, callTool: (params) => callTool(context, params) });
  return async (req, res) => {
    if (req.method !== "POST") {
      // No server-push stream, no sessions — POST only.
      res.statusCode = 405;
      res.setHeader("Allow", "POST");
      res.end();
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    let message;
    try {
      message = JSON.parse(body);
    } catch {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          jsonrpc: "2.0",
          id: null,
          error: { code: -32700, message: "Parse error" },
        }),
      );
      return;
    }
    const reply = await rpc(message);
    if (!reply) {
      // A notification (e.g. notifications/initialized) — no reply body.
      res.statusCode = 202;
      res.end();
      return;
    }
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(reply));
  };
}
