/* The studio server: every Showcase Studio feature, in plain Node.
 *
 * createStudio() returns one request handler, handle(req, res, next),
 * that any Node HTTP server can mount — the Vite dev server in the dev
 * modes (scripts/dev.mjs) and the packaged app's own server
 * (electron/main.mjs). The page, the Electron window, and Claude are all
 * clients of it:
 *
 *   GET  /showcase-data/…       the library's files, for the page
 *                               (server/showcase-data.mjs)
 *   GET  /showcase-data-snapshot/<id>/…
 *                               the same shape, from the snapshot a video
 *                               export renders (server/export-snapshot.mjs)
 *   GET  /studio/api/info       the studio: URL, library folder, lock, features
 *   GET  /studio/api/history    the library's git history status, for the
 *                               "Commit changes to git" switch
 *   GET  /studio/api/actions    the Actions list: every export, build and
 *                               commit — pending, running, done, failed —
 *                               for the top bar's activity slot
 *                               (server/actions-log.mjs)
 *   GET  /studio/api/events     live events (server-sent events):
 *                               showcase-changed, reload, info, export,
 *                               build, action, terminal-data, terminal-exit
 *   GET  /studio/api/export-video?showcase=<id>&id=<record id>
 *                               a recorded export's video, for the Share
 *                               page's preview (byte ranges, so it seeks)
 *   GET  /studio/api/export-file?showcase=<id>&kind=<video kind>
 *                               the newest video of that kind, for the
 *                               Export menu's Play
 *   GET  /studio/api/frame?showcase=<id>&at=<ms>[&view=tiktok|43][&safeArea=1]
 *                               one frame of the video at that time, as a
 *                               PNG to save (the player's This frame as PNG;
 *                               the screenshot_frame MCP tool renders the
 *                               same page)
 *   GET  /studio/api/cover?showcase=<id>[&destination=tiktok|instagram|youtube|youtube43]
 *                               the showcase's cover (cover.yaml) to save:
 *                               a 1080×1920 PNG, or youtube43's 1280×720
 *                               JPEG thumbnail (the Cover page's Save
 *                               button; screenshot_cover renders the
 *                               same page)
 *   POST /studio/api/<action>   page actions, JSON in and out (ACTIONS below):
 *                               scene edits, new showcases, assets, the
 *                               prompter link, the two switches, exports,
 *                               media builds, sharing, the license, the
 *                               library switch, terminals, data sharing
 *   POST /mcp                   the MCP tools, for Claude (server/mcp.mjs)
 *
 * Everything the studio serves — library files, API, events, MCP — only
 * answers requests made on this machine: the files are private, and the
 * actions write files and start terminals.
 *
 * The studio also keeps its library folder scaffolded (README, CLAUDE.md,
 * .studio/GUIDE.md, .studio/mcp.json), and watches it: when files change
 * outside the studio — a build's new voiceover, Claude's edit, a hand
 * edit — it names the showcase to the pages, which re-read it in place;
 * a new showcase folder counts as that showcase's change too. Only a
 * showcase folder that went away, or a file at the library root, reloads
 * them. The studio's own
 * writes are recognized by content hash and not sent, since the page
 * already applied them. callTool runs the MCP tools
 * in-process, for the studio Claude Code starts over stdio
 * (scripts/studio-mcp.mjs). */
import {
  appendFileSync,
  createReadStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmdirSync,
  statSync,
  unlinkSync,
  watch,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { isPair, isScalar, isSeq, parseDocument, visit } from "yaml";
import { buildMedia } from "./build-media.mjs";
import { createAutoBuild } from "./auto-build.mjs";
import { mediaStatus, mediaSummary } from "./media-status.mjs";
import { buildVoiceover, hasVoiceover, migrateLibraryVoiceovers } from "./voiceover.mjs";
import { addAssetData } from "./asset-files.mjs";
import { coverPictureLog, saveCoverPicture } from "./cover-frame.mjs";
import { createActionsLog } from "./actions-log.mjs";
import { createChangeLog, editForLog } from "./change-log.mjs";
import { watchStudioCode } from "./code-changes.mjs";
import { createExportJobs } from "./export-jobs.mjs";
import {
  DEFAULT_EXPORT_DIR,
  exportOutputPath,
  latestExports,
  revealInFileManager,
} from "./export-output.mjs";
import { createExportRecords, RECORDED_KINDS, showcaseDurationMs } from "./export-records.mjs";
import {
  coverFileName,
  frameFileName,
  runExport,
  screenshotCover,
  screenshotFrame,
  videoFps,
} from "./exporter.mjs";
import { COVER_SCHEMA } from "../src/content/cover-rules.mjs";
import { clearSnapshots, snapshotDir, snapshotId, takeSnapshot } from "./export-snapshot.mjs";
import { exportLabel } from "../src/lib/export-kinds.mjs";
import { onPageError, registerStudio } from "../src/lib/page-error.mjs";
import { SHOWCASE_SCHEMA } from "../src/content/showcase-schema.mjs";
import { THEME_SCHEMA } from "../src/content/theme-rules.mjs";
import { EXPORT_KINDS } from "./launch-options.mjs";
import { callTool, createMcpHandler } from "./mcp.mjs";
import { prompterScript } from "./prompter-script.mjs";
import { applySceneEditToFolder, contentHash } from "./scene-edit.mjs";
import { handleShowcaseRequest, showcaseIndex } from "./showcase-data.mjs";
import { createShowcaseHistory } from "./showcase-history.mjs";
import { alreadyOpen, clearPresence, runningStudio, writePresence } from "./studio-presence.mjs";
import { hasStaleInlineGuide, studioGuide } from "./showcase-guide.mjs";
import {
  findTemplate,
  listTemplates,
  mergedTemplateNote,
  migrateLibraryTemplates,
  OTHER_TEMPLATE,
  starterShowcaseYaml,
} from "./showcase-templates.mjs";
import {
  ensureLibrarySettings,
  libraryExportDir,
  libraryProblem,
  SETTINGS_FILE,
} from "./library-config.mjs";
import { loadSettings, saveSettings } from "./settings.mjs";
import { telemetryActions } from "./telemetry/page-actions.mjs";
import { createStudioTelemetry } from "./telemetry/studio-telemetry.mjs";
import { createTemplateEvents } from "./telemetry/scenes.mjs";
import { snapshotReason } from "./telemetry/snapshot.mjs";
import { airDrop, canAirDrop } from "./airdrop.mjs";
import { copyToClipboard, createShare, openInBrowser } from "./share.mjs";
import { createLicense, LicenseRequired } from "./license.mjs";
import { createTerminals } from "./terminals.mjs";
import { createTranscribeJobs } from "./transcribe-jobs.mjs";
import { serverStatusFacts } from "./showcase-status.mjs";
import { whisperPath } from "./transcribe.mjs";

const require_ = createRequire(import.meta.url);
let ffmpegPath;
try {
  ffmpegPath = require_("ffmpeg-static");
} catch {
  /* exports degrade too; the guide says "(unavailable)" */
}

/* The README's settings paragraph before the file was renamed. A README
 * that still has it word for word gets the new one; any other README is
 * the user's, and stays as it is. */
const OLD_README_SETTINGS = `A showcase.yaml at this top level (next to the showcase folders) holds
library settings — currently just one:`;
const README_SETTINGS = `showcase_settings.yaml at this top level (next to the showcase folders)
marks this folder as a library and holds its settings — currently just one:`;

const FOLDER_README = `# Showcases

This folder is managed by Showcase Studio. Each showcase is a folder:

    <id>/showcase.yaml   the script: scenes, narration, timing
    <id>/theme.yaml      optional styling (colors, fonts, atmosphere)
    <id>/assets/         screenshots and marks (asset keys = file names without extension)
    <id>/graphics/       optional TSX diagrams (default-export React components, CSS-only animation)

${README_SETTINGS}

    show_in_recent: false   keep this folder out of File > Open Recent

The studio live-reloads whenever files here change.

When this folder is inside a git repository, the studio keeps a history:
a few seconds after a showcase stops changing, it commits that showcase's
folder (and nothing else) with a message saying what changed. Find those
commits with \`git log --grep Showcase-Studio\`. Revert one with
\`git revert <sha>\`, or start a new cut with \`git switch -c <name>\` —
switching branches reloads the app. If this folder isn't in a git
repository yet, the studio starts one the first time it has a change to
save, so there is a history from your first edit. To turn commits off
(or back on) — which also stops it starting one — use the "Commit
changes to git" switch under the gear button at the top right of a
showcase's screens.
`;

/* New folders start with scaffolding only — no sample showcases; the
 * samples live in the app repo, and the "+" card creates real content.
 *
 * Two ownership rules keep instructions current without clobbering the
 * user: CLAUDE.md and README are seeded once and then belong to the
 * user; .studio/GUIDE.md belongs to the studio and is rewritten on every
 * start (and library switch), so any Claude Code session here — embedded,
 * external, or user-started — always sees instructions that match the
 * running app. The seeded CLAUDE.md pulls the guide in via Claude Code's
 * @-import; folders seeded before the split get the import line (and the
 * .gitignore entry) appended once. */
const GUIDE_IMPORT = "@.studio/GUIDE.md";

/* Earlier studios wrote a .claude/launch.json into each showcase folder
 * for Claude Code's preview button. That button started a second studio,
 * separate from the one the MCP tools use, so Claude now opens the
 * preview itself, at studio_start's URL. On start the studio removes the
 * files it wrote, which begin with this marker line; a launch.json
 * without it is the user's own and is left alone. */
const LAUNCH_MARKER = "// Written by Showcase Studio";

/* The production prompter site's publish endpoint (the PublishUrl output
 * of cdk/'s ShowcasePrompterStack-Prod). It changes only if that stack's
 * publish function is replaced. */
const PROMPTER_PUBLISH_URL =
  "https://zg6kaabzhvp2m55d2zrug7n3d40agpus.lambda-url.us-east-1.on.aws/";

const LOOPBACK_ADDRESSES = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

const hostnameOf = (host) =>
  String(host ?? "")
    .toLowerCase()
    .replace(/:\d+$/, "");

/** True for a request made on this machine to a local host name. The
 *  address check keeps other machines out; the Host and Origin checks
 *  keep web pages from other sites (DNS rebinding, cross-site POSTs) out. */
export function isLocalRequest(req) {
  if (!LOOPBACK_ADDRESSES.has(req.socket?.remoteAddress ?? "")) return false;
  if (!LOCAL_HOSTNAMES.has(hostnameOf(req.headers.host))) return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return LOCAL_HOSTNAMES.has(new URL(origin).host.toLowerCase().replace(/:\d+$/, ""));
  } catch {
    return false;
  }
}

const isDirectory = (dir) => {
  try {
    return statSync(dir).isDirectory();
  } catch {
    return false;
  }
};

/** A file or folder name the page may name: no separators, no "..". */
const badName = (s) => !s || s.includes("/") || s.includes("\\") || s.includes("..");

const sendJson = (res, status, value) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(value));
};

async function readJson(req) {
  let body = "";
  for await (const chunk of req) body += chunk;
  return body.trim() ? JSON.parse(body) : {};
}

/** Where each rewritten asset reference sits in showcase.yaml `text`:
 *  its key path ("scenes.2.media.asset") and, inside a scene, the scene's
 *  id. `found` holds each value's offset in `text` (`at`) and the names
 *  it changed between. */
function locateReferences(text, found) {
  const doc = parseDocument(text);
  const located = new Map();
  visit(doc, {
    Scalar(_key, node, ancestors) {
      const [start, end] = node.range ?? [];
      const hit = found.find((f) => start <= f.at && f.at < end);
      if (!hit || located.has(hit)) return;
      const chain = [...ancestors, node];
      const keys = [];
      chain.forEach((item, i) => {
        if (isPair(item)) keys.push(isScalar(item.key) ? item.key.value : String(item.key));
        else if (isSeq(item)) keys.push(item.items.indexOf(chain[i + 1]));
      });
      const sceneId =
        keys[0] === "scenes" && Number.isInteger(keys[1])
          ? doc.getIn(["scenes", keys[1], "id"])
          : undefined;
      located.set(hit, {
        path: keys.join("."),
        ...(sceneId != null ? { sceneId: String(sceneId) } : {}),
        from: hit.from,
        to: hit.to,
      });
    },
  });
  return found.map((f) => located.get(f) ?? { from: f.from, to: f.to });
}

/**
 * Creates a studio for one library folder.
 *
 *   showcasesDir  the library
 *   lock          { kind: "showcase", showcaseId } | { kind: "new" } | null
 *   version       the app version (reported in info and MCP)
 *   srcDir        the studio app's source, for the guide and terminals
 *   renderer      draws pages for screenshots and exports (optional)
 *   features      { terminal: false } turns the embedded terminals off;
 *                 { autoCommit: false } makes git commits off until the
 *                 user turns them on (the studio Claude Code starts —
 *                 the session commits its own work); { watch: false }
 *                 leaves the library unwatched, so pages don't reload on
 *                 outside changes (tests: the watcher's timer would
 *                 otherwise race each test's end, and gold traces would
 *                 record it only sometimes) — and the studio's own code
 *                 unwatched too (server/code-changes.mjs)
 *   exportDir    where exports land (<exportDir>/<showcase id>), unless
 *                 the library's showcase_settings.yaml names its own
 *                 export_dir (server/library-config.mjs)
 *   reveal        opens the file manager on a path (export-reveal)
 *   openUrl       opens a web page in the user's browser (a share
 *                 hand-off's upload page)
 *   copyText      puts text on the system clipboard (the share tool)
 *   sendToPhone   opens the AirDrop window for a file (a Mac only)
 *   settings      { load, save } — the persisted settings
 *   licensing     makes the license client (server/license.mjs) from
 *                 { settings, openUrl, onChange, telemetry }; tests pass a
 *                 fake, so nothing reaches the license service
 *   mode          desktop, plugin, browser or linux, for telemetry's
 *                 studio_started event
 *   telemetry     makes the outbox's sender and the diagnostic events
 *                 (server/telemetry/studio-telemetry.mjs)
 *   commitDelayMs how long a showcase must stay unchanged before the
 *                 studio commits its own writes (server/showcase-history.mjs)
 *   outsideCommitDelayMs
 *                 the same for changes made outside the studio, which the
 *                 file watcher sees (30 s)
 */

/** Groups a burst of changed files by the showcase folder each is in:
 *  a Map of showcase id → the files' paths inside that folder. Pages
 *  then re-read just those showcases in place (the "showcase-changed"
 *  event) instead of reloading. Returns null when the burst holds
 *  anything a page can't take in that way — a file at the library's
 *  root (showcase_settings.yaml), a showcase folder itself appearing or
 *  going, or a change the watcher couldn't name — which calls for a
 *  reload. */
export function changesByShowcase(showcasesDir, changed) {
  const byShowcase = new Map();
  for (const file of changed) {
    if (file == null) return null;
    const relative = path.relative(showcasesDir, file);
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) return null;
    const [showcaseId, ...rest] = relative.split(path.sep);
    if (!showcaseId || showcaseId.startsWith(".")) return null;
    if (rest.length === 0) {
      /* The entry itself. Windows reports a showcase's folder beside the
       * file written in it; a folder that is there is that showcase's
       * change (the page re-reads it, and reloads on its own if it turns
       * out to be new). A folder that went, or a file at the root, is
       * the library changing. */
      if (!isDirectory(path.join(showcasesDir, showcaseId))) return null;
      if (!byShowcase.has(showcaseId)) byShowcase.set(showcaseId, []);
      continue;
    }
    const files = byShowcase.get(showcaseId) ?? [];
    files.push(rest.join("/"));
    byShowcase.set(showcaseId, files);
  }
  return byShowcase;
}

export function createStudio({
  showcasesDir: initialDir,
  lock: initialLock = null,
  version,
  srcDir,
  renderer,
  features = {},
  exportDir = DEFAULT_EXPORT_DIR,
  reveal = revealInFileManager,
  openUrl = openInBrowser,
  copyText = copyToClipboard,
  sendToPhone = canAirDrop() ? airDrop : null,
  settings = { load: loadSettings, save: saveSettings },
  licensing = createLicense,
  /* Telemetry (server/telemetry/studio-telemetry.mjs): how this studio
   * runs, for studio_started (desktop, plugin, browser or linux). */
  mode = "browser",
  telemetry: makeTelemetry = createStudioTelemetry,
  log = (message) => console.log(message),
  commitDelayMs = 5000,
  outsideCommitDelayMs = 30_000,
  buildDelayMs = 3000,
  /* The aws command's configuration (voiceover.mjs awsConfig), which the
   * voice build and its status read; tests pass a stand-in. */
  aws,
  /* What makes each voice clip (voiceover.mjs's synthesize); left out,
   * the build calls Polly or ElevenLabs. Tests pass a stand-in, so they
   * never call a paid service. */
  synthesize,
}) {
  let showcasesDir = path.resolve(initialDir);
  /* Never make a library inside another one: scaffold() would write
   * library files into a showcase's folder (libraryProblem). */
  {
    const problem = libraryProblem(showcasesDir);
    if (problem) throw new Error(problem);
  }
  /* While this studio runs, the page's error page may show error details
   * to requests from this machine (src/lib/page-error.mjs). */
  const unregisterStudio = registerStudio();
  let lock = initialLock;
  let url = null;
  const startedAt = new Date().toISOString();
  const terminalsOn = features.terminal !== false;

  /* ---------- live events ---------- */

  const listeners = new Set();
  const emit = (event, data) => {
    const chunk = `event: ${event}\ndata: ${JSON.stringify(data ?? {})}\n\n`;
    for (const res of listeners) res.write(chunk);
  };

  let codeWatch = null;
  const info = () => ({
    version,
    url,
    library: showcasesDir,
    lock,
    features: { terminal: terminalsOn, airDrop: sendToPhone != null },
    /* The "Build media when it changes" switch (server/auto-build.mjs). */
    autoBuild: settings.load()?.autoBuild !== false,
    pid: process.pid,
    startedAt,
    /* The studio's code files changed since it started, from source
     * (server/code-changes.mjs): the page shows a banner until a restart. */
    ...(codeWatch ? { changedCode: codeWatch.changed() } : {}),
  });

  /* The app's source, when it is really there. The studio run from source
   * has it; the packaged app ships only the modules it runs, so the guide
   * and terminals mustn't send sessions looking for it. */
  const sourceDir =
    srcDir && existsSync(path.join(srcDir, "src", "components")) ? srcDir : undefined;

  /* From source, Node keeps running the server code it loaded at the
   * start while Vite serves the page every save (issue #18). Watch that
   * code and tell the pages when it differs from what runs. */
  if (sourceDir && features.watch !== false) {
    codeWatch = watchStudioCode(sourceDir, {
      onChange: (changed) => emit("code", { changed }),
      onError: (message) => log(`studio: not watching its own code (${message})`),
    });
  }

  /* ---------- the library folder ---------- */

  function scaffold() {
    /* The files written at the library's root here are the studio's
     * own, recorded like its other writes so the watcher drops their
     * echo. On macOS it reports them a moment after the start, and an
     * unrecorded one looks like the library changing: every page
     * reloads once for nothing (issue #64). Writes under .studio/ need
     * no record; the watcher never reports that folder. */
    const writeOwn = (file, content) => {
      writeFileSync(file, content);
      recordSelfWrite(file, content);
    };
    const appendOwn = (file, content) => {
      appendFileSync(file, content);
      recordSelfWrite(file, readFileSync(file));
    };
    mkdirSync(path.join(showcasesDir, ".studio"), { recursive: true });
    /* Snapshots a studio that stopped mid-export left behind. */
    clearSnapshots(showcasesDir);
    const claudeMdPath = path.join(showcasesDir, "CLAUDE.md");
    const claudeMd = existsSync(claudeMdPath) ? readFileSync(claudeMdPath, "utf8") : null;
    writeFileSync(
      path.join(showcasesDir, ".studio", "GUIDE.md"),
      studioGuide({
        version,
        srcDir: sourceDir,
        ffmpegPath,
        whisperPath: whisperPath(),
        showcasesDir,
        staleClaudeMd: claudeMd != null && hasStaleInlineGuide(claudeMd),
      }),
    );
    /* The field reference beside the guide: what a session reads for
     * the fields, their types and where each one goes. */
    writeFileSync(
      path.join(showcasesDir, ".studio", "showcase.schema.json"),
      JSON.stringify(SHOWCASE_SCHEMA, null, 2) + "\n",
    );
    /* And theme.yaml's and cover.yaml's, the same way. */
    writeFileSync(
      path.join(showcasesDir, ".studio", "theme.schema.json"),
      JSON.stringify(THEME_SCHEMA, null, 2) + "\n",
    );
    writeFileSync(
      path.join(showcasesDir, ".studio", "cover.schema.json"),
      JSON.stringify(COVER_SCHEMA, null, 2) + "\n",
    );
    writeMcpConfig();
    /* The settings file marks the folder as a library. An older
     * library's had the same name as a showcase's script; rename it. */
    try {
      ensureLibrarySettings(showcasesDir);
      const settingsPath = path.join(showcasesDir, SETTINGS_FILE);
      if (existsSync(settingsPath)) recordSelfWrite(settingsPath, readFileSync(settingsPath));
    } catch (error) {
      console.warn(`[studio] couldn't set up showcase_settings.yaml: ${error.message}`);
    }
    /* Older showcases' flat Polly settings, moved into their voice block
     * (meta.voiceover.polly). */
    try {
      migrateLibraryVoiceovers(showcasesDir, writeOwn);
    } catch (error) {
      console.warn(`[studio] couldn't update older voiceover settings: ${error.message}`);
    }
    /* Older showcases made from a template that was since merged into
     * another (feature-tour, now feature-explainer). */
    try {
      migrateLibraryTemplates(showcasesDir, writeOwn);
    } catch (error) {
      console.warn(`[studio] couldn't update older template names: ${error.message}`);
    }
    const readmePath = path.join(showcasesDir, "README.md");
    if (!existsSync(readmePath)) {
      writeOwn(readmePath, FOLDER_README);
    } else {
      const readme = readFileSync(readmePath, "utf8");
      if (readme.includes(OLD_README_SETTINGS)) {
        writeOwn(readmePath, readme.replace(OLD_README_SETTINGS, README_SETTINGS));
      }
    }
    const gitignorePath = path.join(showcasesDir, ".gitignore");
    if (!existsSync(gitignorePath)) {
      writeOwn(gitignorePath, `.DS_Store\n.studio/\n`);
    } else if (!readFileSync(gitignorePath, "utf8").includes(".studio/")) {
      appendOwn(gitignorePath, `.studio/\n`);
    }
    removeLaunchConfigs();
    if (claudeMd == null) {
      writeOwn(
        claudeMdPath,
        `# Showcases folder

${GUIDE_IMPORT}

The line above imports the studio's always-current instructions
(regenerated on every launch — keep it). The rest of this file is yours:
add notes specific to this library below, and the studio won't touch them.
`,
      );
    } else if (!claudeMd.includes(GUIDE_IMPORT)) {
      appendOwn(
        claudeMdPath,
        `\n${GUIDE_IMPORT}\n<!-- The studio's always-current instructions (regenerated every launch) — keep this import. -->\n`,
      );
    }
  }

  /* Removes the launch.json files an earlier studio wrote (see
   * LAUNCH_MARKER), and their .claude folder when nothing else is in it. */
  function removeLaunchConfigs() {
    let ids;
    try {
      ids = showcaseIndex(showcasesDir).showcases.map((showcase) => showcase.id);
    } catch {
      return;
    }
    for (const id of ids) {
      const dir = path.join(showcasesDir, id, ".claude");
      const file = path.join(dir, "launch.json");
      try {
        if (!readFileSync(file, "utf8").startsWith(LAUNCH_MARKER)) continue;
        unlinkSync(file);
        if (readdirSync(dir).length === 0) rmdirSync(dir);
      } catch {
        /* No file, or one we can't read or remove: leave it. */
      }
    }
  }

  /* The studio's MCP tools at this studio's URL; embedded terminals load
   * this via --mcp-config, and a user-started `claude` can point at it. */
  function writeMcpConfig() {
    if (!url) return;
    writeFileSync(
      path.join(showcasesDir, ".studio", "mcp.json"),
      JSON.stringify(
        { mcpServers: { "showcase-studio": { type: "http", url: `${url}/mcp` } } },
        null,
        2,
      ) + "\n",
    );
  }

  /* ---------- watching for outside changes ---------- */

  /* In-app edits are already applied to the page's model, so their file
   * writes must not come back as a full page reload (the "flash"). Each
   * such write records the content hash it produced; when every file in a
   * change burst still matches its recorded hash, the burst is the echo of
   * our own writes and is swallowed. Anything else — Claude's edits, hand
   * edits, git checkouts — reloads the pages. */
  const selfWrites = new Map();
  const recordSelfWrite = (file, content) =>
    selfWrites.set(file, { hash: contentHash(content), at: Date.now() });
  const isSelfWriteEcho = (file) => {
    const entry = selfWrites.get(file);
    if (!entry || Date.now() - entry.at > 10_000) return false;
    try {
      return contentHash(readFileSync(file)) === entry.hash;
    } catch {
      return false;
    }
  };

  /* The automatic media build (below): the watcher and the change log
   * both tell it about changes. */
  let autoBuild = null;

  let watcher;
  let reloadTimer;
  function watchLibrary() {
    watcher?.close();
    clearTimeout(reloadTimer);
    if (features.watch === false) return;
    const pending = new Set();
    try {
      watcher = watch(showcasesDir, { recursive: true }, (_event, filename) => {
        /* The studio's own bookkeeping, git, and Claude Code's settings
         * (.claude/ at any level) never change what pages show. */
        if (filename != null && /^(\.studio|\.git)([/\\]|$)/.test(filename)) return;
        if (filename != null && /(^|[/\\])\.claude([/\\]|$)/.test(filename)) return;
        pending.add(filename == null ? null : path.join(showcasesDir, filename));
        autoBuild?.noteChange(filename);
        clearTimeout(reloadTimer);
        reloadTimer = setTimeout(() => {
          const changed = [...pending].filter((file) => !(file != null && isSelfWriteEcho(file)));
          pending.clear();
          if (changed.length === 0) return;
          /* What is left was changed outside the studio — an editor, a
           * git checkout, another program, a Claude session's own file
           * tools. Each file in a showcase folder starts that showcase's
           * longer quiet period before a commit (server/showcase-history.mjs).
           * The studio's own writes reach the history through the change
           * log instead (onAppend below), with the shorter one. So do a
           * media build's: its files are written as it goes, and its log
           * line at the end starts the commit, so a half-built showcase
           * is never committed. */
          const job = buildJobs.current();
          const buildingNow = job?.status === "running" ? job.showcaseId : null;
          for (const file of changed) {
            if (file == null) continue;
            const relative = path.relative(showcasesDir, file);
            if (buildingNow && relative.split(path.sep)[0] === buildingNow) continue;
            history.noteOutsideChange(relative);
          }
          const byShowcase = changesByShowcase(showcasesDir, changed);
          if (!byShowcase) {
            /* With what changed, relative to the library, so a page's
             * console (and a failing test) can say why. */
            emit("reload", {
              files: changed.map((file) =>
                file == null ? null : path.relative(showcasesDir, file).split(path.sep).join("/"),
              ),
            });
            return;
          }
          for (const [showcaseId, files] of byShowcase) {
            templateEvents.noteOutside(showcaseId);
            emit("showcase-changed", { showcaseId, files });
          }
        }, 250);
      });
    } catch (error) {
      log(`studio: not watching ${showcasesDir} (${error.message})`);
    }
  }

  /* ---------- exports ---------- */

  /* The videos, full quality and draft, are recorded
   * (server/export-records.mjs), so the Share page knows whether the file
   * on disk still matches the showcase, and about how long a new one
   * takes. The fingerprint is taken as the export starts: an edit made
   * while it renders leaves the new file stale, as it should. */
  const exportRecords = createExportRecords({
    getLibrary: () => showcasesDir,
    appVersion: version,
  });
  const share = createShare({ getLibrary: () => showcasesDir, exportRecords });

  /* Template events (server/telemetry/scenes.mjs, docs/telemetry.md):
   * where each scene came from, edits, snapshots. A post link recorded,
   * by the page or by Claude's share_record, is one. */
  const templateEvents = createTemplateEvents({
    getLibrary: () => showcasesDir,
    /* studioTelemetry, below: it checks the policy and the off switch. */
    emit: (type, event) => studioTelemetry.emit(type, event),
    log,
  });
  {
    const recordPostUrl = share.recordPostUrl;
    share.recordPostUrl = (request) => {
      const record = recordPostUrl(request);
      templateEvents.shareRecorded(record.showcaseId, record.destination, {
        serverFacts: statusFacts(record.showcaseId),
      });
      return record;
    };
  }

  /* ---------- licensing (server/license.mjs) ---------- */

  /* Every change to what the page should show — a check, a checkout
   * paid, a free video used — goes to every page as the "license" event. */
  /* The outbox's sender and the diagnostic events. It names this
   * computer as the license does, and the license sends the outbox
   * before a free full-quality export. */
  let license;
  const studioTelemetry = makeTelemetry({
    settings,
    appVersion: version,
    mode,
    device: () => license.device(),
    log,
  });
  /* A page that failed to render on the server, as a diagnostic. */
  const stopPageErrors = onPageError((pageError) =>
    studioTelemetry.error("page", { code: "render", message: pageError.message }),
  );
  license = licensing({
    settings,
    openUrl,
    onChange: (status) => emit("license", status),
    telemetry: studioTelemetry.sender,
  });

  /** Where a showcase's exports go: the library's own export_dir when its
   *  settings name one, else the studio's export folder. */
  function exportFolder(showcaseId) {
    return path.join(libraryExportDir(showcasesDir) ?? exportDir, showcaseId);
  }

  async function recordedExport(kind, showcaseId, { onProgress, signal, by, jobId, report } = {}) {
    /* Full-quality videos need a license or the free plan's sharing; the
     * page asks first, so this refusal is what Claude's export tool (and
     * --export) meet. A free export says whether what it shared went now
     * or waits for the studio to be online. */
    /* The snapshot goes first: a free full-quality export sends it with
     * the rest of the outbox before /export (docs/telemetry.md). */
    const reason = snapshotReason(kind);
    if (reason) {
      templateEvents.snapshot(showcaseId, reason, { serverFacts: statusFacts(showcaseId) });
    }
    const verdict = await license.beforeExport(kind);
    if (!verdict.allowed) throw new LicenseRequired(verdict.message, verdict.code);
    if (verdict.sharing) report?.({ sharing: verdict.sharing });
    /* Stale clips or a stale voiceover would render into the video:
     * build first, and wait (server/auto-build.mjs). */
    await autoBuild.ensureBuilt(showcaseId, {
      by: by ?? "user",
      why: `${showcaseId}'s media was out of date before its ${exportLabel(kind)} export`,
      onProgress: (label) => onProgress?.(label),
    });
    const recorded = RECORDED_KINDS.includes(kind);
    /* A video renders for minutes, from a copy of the showcase taken now
     * (server/export-snapshot.mjs): an edit or a build meanwhile changes
     * the library, not the video. The fingerprint is the copy's, so the
     * Share page still says when the video no longer matches. */
    const snapshot = recorded
      ? takeSnapshot(showcasesDir, showcaseId, snapshotId(jobId ?? `export-${Date.now()}`))
      : null;
    try {
      const from = snapshot?.dir ?? showcasesDir;
      const fingerprint = recorded ? exportRecords.fingerprintOf(from, showcaseId) : undefined;
      const durationMs = recorded ? showcaseDurationMs(from, showcaseId) : undefined;
      const started = Date.now();
      const out = await runExport({
        renderer,
        appUrl: url,
        showcasesDir: from,
        kind,
        showcaseId,
        outDir: exportFolder(showcaseId),
        snapshot: snapshot?.id,
        onProgress,
        signal,
      });
      if (recorded) {
        try {
          exportRecords.add({
            showcaseId,
            kind,
            file: out,
            fingerprint,
            durationMs,
            frames: Math.round((durationMs / 1000) * videoFps(kind)),
            renderMs: Date.now() - started,
          });
        } catch (error) {
          log(`studio: couldn't record the export of ${showcaseId} (${error.message})`);
        }
      }
      return out;
    } finally {
      snapshot?.remove();
    }
  }

  /* ---------- the Actions list ---------- */

  /* Every export, build and commit as one kind of record
   * (server/actions-log.mjs): running, pending, done or failed, with who
   * started it and why, and what the user can do about it. Pages hear
   * each change as the "action" event and read the list over
   * GET /studio/api/actions; the top bar's activity slot shows it. */
  const actions = createActionsLog(() => showcasesDir, {
    log,
    onChange: (record) => emit("action", record),
  });

  /* Every job change goes to every page as the "export" event — the job's
   * status (export-jobs.mjs), whether the page, the MCP tools, or
   * --export started it — and into the Actions list, where a failed
   * export offers to run again and a finished one to be revealed. */
  const exportJobs = createExportJobs(recordedExport, {
    onChange: (status) => {
      emit("export", status);
      studioTelemetry.exportChanged(status);
      actions.job(status, {
        kind: "export",
        label: exportLabel(status.kind),
        handlers: {
          cancel: () => exportJobs.cancel(status.jobId),
          retry: () =>
            exportJobs.start(status.kind, status.showcaseId, {
              by: "user",
              why: "Tried again from the Actions list",
            }),
          reveal: () => revealExport({ showcaseId: status.showcaseId, jobId: status.jobId }),
        },
      });
    },
  });

  /* ---------- media builds ---------- */

  /* Building a recorded pitch from its cut list (server/build-media.mjs):
   * the voiceover, the clips, the words file, and every scene's
   * durationMs, all derived from the spans in showcase.yaml. Its own job
   * lane, so a build and an export don't block each other, reported to
   * pages as the "build" event. */
  /* A showcase voiced by Polly (meta.voiceover, server/voiceover.mjs)
   * builds in the same lane: "voiceover" asks for it by name, and a plain
   * "build" of such a showcase (the automatic build, a Try again) picks
   * it. */
  const buildJobs = createExportJobs(
    (kind, showcaseId, { onProgress, signal, force, only }) =>
      (kind === "voiceover" || hasVoiceover(showcasesDir, showcaseId)
        ? buildVoiceover({
            showcasesDir,
            showcaseId,
            force,
            only,
            onProgress,
            signal,
            beforeWrite: recordSelfWrite,
            aws,
            ...(synthesize ? { synthesize } : {}),
          })
        : buildMedia({
            showcasesDir,
            showcaseId,
            force,
            only,
            onProgress,
            signal,
            beforeWrite: recordSelfWrite,
          })
      ).then((result) => {
        if (!result.ok) throw new Error(result.error);
        logUi(showcaseId, "build", {
          built: result.built,
          file: "showcase.yaml",
          version: result.version,
        });
        return result;
      }),
    {
      onChange: (status) => {
        emit("build", status);
        studioTelemetry.buildChanged(status);
        const again = (force) => () =>
          buildJobs.start(status.kind, status.showcaseId, {
            force,
            by: "user",
            why: force ? "Rebuilt from the Actions list" : "Tried again from the Actions list",
          });
        actions.job(status, {
          kind: "build",
          label: status.kind === "voiceover" ? "Build voiceover" : "Build media",
          handlers: {
            cancel: () => buildJobs.cancel(status.jobId),
            retry: again(false),
            rebuild: again(true),
          },
        });
        if (status.status !== "running") autoBuild?.jobEnded(status);
      },
      name: "build",
      poll: "build_status",
    },
  );

  /* The build runs on its own when a built showcase's inputs change
   * (issue #37, server/auto-build.mjs): the change log and the watcher
   * tell it, it waits a quiet period, asks mediaStatus whether anything
   * is out of date, and starts the job above as "studio". The switch
   * under the gear button turns it off. */
  autoBuild = createAutoBuild({
    buildJobs,
    actions,
    status: (showcaseId) => mediaStatus({ showcasesDir, showcaseId, aws }),
    enabled: () => settings.load()?.autoBuild !== false,
    delayMs: buildDelayMs,
    log,
  });

  /** A showcase id from a request, checked to name one folder: no path
   *  separators, no "..", no hidden folder. Null when it doesn't. */
  const plainShowcaseId = (value) => {
    const id = String(value ?? "");
    return id && id === path.basename(id) && !id.startsWith(".") ? id : null;
  };

  /** The newest export of `kind` for a showcase, or null when there is
   *  none. The path is the studio's own (exportOutputPath), never one
   *  from the request. */
  function latestExportOf(showcaseId, kind) {
    const id = plainShowcaseId(showcaseId);
    if (!id) return null;
    const file = exportOutputPath(exportFolder(id), String(kind ?? ""), id);
    return file && existsSync(file) ? file : null;
  }

  /** Opens the file manager on a showcase's exports: the job's output
   *  when `jobId` names a finished job, the newest export of `kind` when
   *  one is named (the Export menu's Show in Finder), else the
   *  showcase's export folder. Paths come from the studio, never from
   *  the request. */
  function revealExport({ showcaseId, jobId, kind } = {}) {
    const job = jobId ? exportJobs.status(String(jobId)) : undefined;
    if (job?.status === "done" && job.out && existsSync(job.out)) {
      reveal(job.out);
      return { ok: true, path: job.out };
    }
    const id = plainShowcaseId(showcaseId ?? job?.showcaseId);
    if (!id) return { ok: false, error: `No showcase named "${showcaseId ?? ""}"` };
    if (kind != null) {
      const file = latestExportOf(id, kind);
      if (!file) return { ok: false, error: `${id} has no ${exportLabel(String(kind))} export` };
      reveal(file);
      return { ok: true, path: file };
    }
    const dir = exportFolder(id);
    if (!existsSync(dir)) return { ok: false, error: `${id} has no exports yet` };
    reveal(dir);
    return { ok: true, path: dir };
  }

  /* ---------- terminals and MCP ---------- */

  const terminals = terminalsOn
    ? createTerminals({
        getLibrary: () => showcasesDir,
        /* Facts every Claude session should have on hand, computed at
         * spawn so they track the running studio. .studio/GUIDE.md
         * explains each one. */
        getEnv: () => ({
          SHOWCASE_STUDIO_ROOT: showcasesDir,
          /* With SHOWCASE_STUDIO_SRC set, the plugin's launcher runs the
           * checkout's MCP script with SHOWCASE_STUDIO_NODE, else the node
           * on PATH, which in a terminal here can be an ancient one (a
           * Node 12 shim made the plugin's server exit, and the session
           * started with "Connection closed", issue #58). The Node this
           * studio runs on is 22 or later, so it is the one to name. */
          ...(sourceDir
            ? { SHOWCASE_STUDIO_SRC: sourceDir, SHOWCASE_STUDIO_NODE: process.execPath }
            : {}),
          ...(ffmpegPath ? { SHOWCASE_STUDIO_FFMPEG: ffmpegPath } : {}),
          ...(whisperPath() ? { SHOWCASE_STUDIO_WHISPER: whisperPath() } : {}),
        }),
        getMcpConfig: () => path.join(showcasesDir, ".studio", "mcp.json"),
        settings,
        emit,
      })
    : null;

  /* Every write made on someone's behalf — page actions here, MCP edits
   * in mcp.mjs — lands in <library>/.studio/changes.jsonl
   * (server/change-log.mjs), so a Claude session can follow the user's
   * edits, which the watcher above deliberately doesn't announce. */
  /* Commits each showcase's changes to git after a quiet period, when the
   * library is in a git repository. Logged writes (the studio's own)
   * start the short quiet period; the watcher reports every other change
   * in a showcase folder, which starts the longer one. */
  const history = createShowcaseHistory({
    getLibrary: () => showcasesDir,
    settings,
    autoCommitDefault: features.autoCommit !== false,
    delayMs: commitDelayMs,
    outsideDelayMs: outsideCommitDelayMs,
    actions,
    log,
  });
  const changeLog = createChangeLog(() => showcasesDir, {
    log,
    telemetry: templateEvents,
    onAppend: (entry) => {
      history.noteShowcase(entry.showcaseId, entry.kind);
      autoBuild.noteShowcase(entry.showcaseId, entry.kind, entry.file);
    },
  });

  const transcribeJobs = createTranscribeJobs({ getShowcasesDir: () => showcasesDir, changeLog });
  /** The server's half of a showcase's status (showcase-status.mjs). */
  const statusFacts = (showcaseId) => {
    const job = buildJobs.current();
    return serverStatusFacts({
      showcasesDir,
      showcaseId,
      mediaStatus: (id) => mediaStatus({ showcasesDir, showcaseId: id, aws }),
      share,
      exportRecords,
      building: job?.status === "running" && job.showcaseId === showcaseId,
    });
  };
  const mcpContext = {
    statusFacts,
    info,
    license,
    createShowcase,
    getUrl: () => url,
    getShowcasesDir: () => showcasesDir,
    renderer,
    exportJobs,
    buildJobs,
    transcribeJobs,
    autoBuild,
    mediaStatus: (showcaseId) => mediaStatus({ showcasesDir, showcaseId, aws }),
    mediaSummary: () => mediaSummary(showcasesDir, { aws }),
    changeLog,
    actions,
    history,
    share,
    openUrl,
    copyText,
    reveal,
    onTool: (name) => studioTelemetry.featureUsed(`tool:${name}`),
  };
  const mcp = createMcpHandler({ version, context: mcpContext });

  /* ---------- page actions ---------- */

  /** Scaffolds a new showcase folder (the "+" card and the /new page,
   *  and create_showcase). `template` is a video template's id
   *  (server/showcase-templates.mjs) or "other"; `purpose` is the user's
   *  answer to "what is this video for?"; `view` is where the user said
   *  the video goes; `audience` and `goal` say who watches it and what it
   *  is meant to do. The page passes none of them. */
  function createShowcase(name, { template: templateId, purpose, view, audience, goal } = {}) {
    /* Creating opens the new showcase, which would leave this one. */
    if (lock?.kind === "showcase") {
      return { ok: false, error: "This studio is locked to one showcase" };
    }
    const title = String(name ?? "").trim();
    const id = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (!id) return { ok: false, error: "Give the showcase a name" };
    if (existsSync(path.join(showcasesDir, id))) {
      return { ok: false, error: `A showcase named "${id}" already exists` };
    }
    let template;
    if (templateId != null && templateId !== OTHER_TEMPLATE) {
      template = findTemplate(showcasesDir, String(templateId));
      if (!template) {
        const known = listTemplates(showcasesDir).templates.map((t) => t.id);
        return {
          ok: false,
          error: `No template named "${templateId}"${mergedTemplateNote(String(templateId))}. Pick one of: ${[...known, OTHER_TEMPLATE].join(", ")}`,
        };
      }
    }
    mkdirSync(path.join(showcasesDir, id, "assets"), { recursive: true });
    writeFileSync(
      path.join(showcasesDir, id, "showcase.yaml"),
      starterShowcaseYaml(title, { template, purpose, view, audience, goal }),
    );
    templateEvents.created(id, template);
    /* A --new studio is now locked to the showcase it created. */
    if (lock?.kind === "new") {
      lock = { kind: "showcase", showcaseId: id };
      emit("info", info());
    }
    return { ok: true, id, ...(template ? { template } : {}) };
  }

  /* Renames an asset file and updates every YAML reference to it — the
   * bare key and the full file name, in showcase.yaml's asset:/src:/cover:
   * fields and cover.yaml's picture: fields only, so narration text
   * mentioning the same word is left alone. Besides the
   * page's answer, returns the references it rewrote and showcase.yaml's
   * hash before and after, for the change log. */
  function renameAsset({ showcaseId, from, to } = {}) {
    const id = String(showcaseId ?? "");
    const oldName = String(from ?? "");
    if (badName(id) || badName(oldName)) return { ok: false, error: "Bad name" };
    let newName = String(to ?? "").trim();
    if (!newName) return { ok: false, error: "Give the asset a name" };
    if (!path.extname(newName)) newName += path.extname(oldName);
    if (badName(newName)) return { ok: false, error: "Bad name" };
    const dir = path.join(showcasesDir, id, "assets");
    if (!existsSync(path.join(dir, oldName))) {
      return { ok: false, error: `No file named "${oldName}" in ${id}/assets` };
    }
    if (newName !== oldName && existsSync(path.join(dir, newName))) {
      return { ok: false, error: `"${newName}" already exists` };
    }
    let references = [];
    let previousHash;
    let hash;
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const strip = (s) => s.replace(/\.[^.]+$/, "");
    /* The full file name and, when it has an extension, the bare key —
     * matched in one pass, so offsets point into the original text.
     * When files share a bare name, it means the first of them (see
     * assetMap in src/content/source.ts). So the bare key is rewritten
     * only when it means the renamed file, and it becomes the full new
     * name when the new bare name already means another file. */
    const files = readdirSync(dir).filter((f) => !f.startsWith("."));
    const means = (key, except) =>
      files.find((f) => f !== except && (f === key || strip(f) === key));
    const names = new Map([[oldName, newName]]);
    if (strip(oldName) !== oldName && means(strip(oldName)) === oldName) {
      const newKey = strip(newName);
      names.set(strip(oldName), means(newKey, oldName) ? newName : newKey);
    }
    const referenceTo = (fields) =>
      new RegExp(
        `(^\\s*(?:${fields}):\\s*["']?)(${[...names.keys()].map(esc).join("|")})(["']?\\s*(?:#.*)?)$`,
        "gm",
      );
    const yamlPath = path.join(showcasesDir, id, "showcase.yaml");
    if (existsSync(yamlPath)) {
      const text = readFileSync(yamlPath, "utf8");
      const re = referenceTo("asset|src|cover");
      const found = [];
      const next = text.replace(re, (_all, head, value, tail, offset) => {
        found.push({ at: offset + head.length, from: value, to: names.get(value) });
        return `${head}${names.get(value)}${tail}`;
      });
      if (found.length > 0) {
        references = locateReferences(text, found);
        previousHash = contentHash(text);
        hash = contentHash(next);
        writeFileSync(yamlPath, next);
      }
    }
    /* The cover's picture, in cover.yaml (the default and each
     * destination's own), follows the file too. */
    const coverPath = path.join(showcasesDir, id, "cover.yaml");
    let coverReferences = 0;
    if (existsSync(coverPath)) {
      const text = readFileSync(coverPath, "utf8");
      const next = text.replace(referenceTo("picture"), (_all, head, value, tail) => {
        coverReferences += 1;
        return `${head}${names.get(value)}${tail}`;
      });
      if (coverReferences > 0) writeFileSync(coverPath, next);
    }
    renameSync(path.join(dir, oldName), path.join(dir, newName));
    return {
      ok: true,
      name: newName,
      updatedReferences: references.length + coverReferences,
      references,
      previousHash,
      hash,
    };
  }

  /* Adds files to the showcase's assets/ folder — the drop target on the
   * assets page. All files arrive in one request (base64) and are all
   * written before the watcher's reload can interrupt; names are
   * de-duplicated (name-2.png), never overwritten. */
  /* The page's drop target: files arrive as base64 in the request. The
   * MCP add_asset tool writes the same folder from paths on disk; both
   * go through server/asset-files.mjs. */
  const addAssets = (body) => addAssetData(showcasesDir, body);

  /* Deletes one asset file (the page confirms first). YAML references are
   * left alone — a dangling key shows up in the assets page's "referenced
   * but missing" list, which is the honest state. */
  function deleteAsset({ showcaseId, name } = {}) {
    const id = String(showcaseId ?? "");
    const fileName = String(name ?? "");
    if (badName(id) || badName(fileName)) return { ok: false, error: "Bad name" };
    const file = path.join(showcasesDir, id, "assets", fileName);
    if (!existsSync(file)) {
      return { ok: false, error: `No file named "${fileName}" in ${id}/assets` };
    }
    unlinkSync(file);
    return { ok: true };
  }

  /* Shares a showcase's script as a phone teleprompter: derives the
   * snapshot (server/prompter-script.mjs) and POSTs it to the prompter
   * site's publish endpoint (cdk/lambda/publish-core.mjs). Anyone may
   * publish. The first publish gets back the link's token and an edit
   * key, saved in settings under the showcase folder's full path, so
   * publishing again updates the link the narrator already has:
   *
   *   prompterLinks: { "<showcase folder>": { token, editKey } }
   *
   * A folder that was moved or renamed keeps its link when exactly one
   * saved folder of the same name no longer exists. A link that can't be
   * updated any more (expired, or the key no longer matches) is replaced
   * by a new one, and the result says so. The endpoint defaults to the
   * production site; prompterPublishUrl in settings.json or
   * PROMPTER_PUBLISH_URL in the environment points it elsewhere. */
  async function publishPrompter({ showcaseId } = {}) {
    const id = String(showcaseId ?? "");
    if (badName(id)) return { ok: false, error: "Bad showcase id" };
    let folder;
    try {
      folder = realpathSync(path.join(showcasesDir, id));
    } catch {
      return { ok: false, error: `No showcase named "${id}"` };
    }
    const saved = settings.load();
    const publishUrl =
      process.env.PROMPTER_PUBLISH_URL ?? saved.prompterPublishUrl ?? PROMPTER_PUBLISH_URL;
    const links = { ...saved.prompterLinks };
    let movedFrom;
    if (!links[folder]) {
      const moved = Object.keys(links).filter(
        (other) => path.basename(other) === id && !existsSync(other),
      );
      if (moved.length === 1) {
        movedFrom = moved[0];
        links[folder] = links[movedFrom];
        delete links[movedFrom];
      }
    }
    const script = prompterScript(showcasesDir, id, { publishedAt: new Date().toISOString() });
    const post = async (body) => {
      const response = await fetch(publishUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      return [response.status, await response.json().catch(() => ({}))];
    };

    let replaced = false;
    let [status, result] = links[folder]
      ? await post({ ...links[folder], script })
      : await post({ script });
    if (links[folder] && (status === 403 || status === 404)) {
      replaced = true;
      [status, result] = await post({ script });
    }
    if (status !== 200) {
      return { ok: false, error: result.error ?? `Publish failed (${status})` };
    }
    if (result.token) links[folder] = { token: result.token, editKey: result.editKey };
    /* Merged into the links the save reads, not the ones read before the
     * publish: another studio may have saved its own link meanwhile. */
    settings.save((current) => {
      const merged = { ...current.prompterLinks };
      if (movedFrom) delete merged[movedFrom];
      if (links[folder]) merged[folder] = links[folder];
      return { prompterLinks: merged };
    });
    return { ok: true, url: result.url, replaced };
  }

  /** Switches the library folder (File > Open Folder in the desktop app).
   *  Remembered as the saved library and in Open Recent. A locked studio
   *  never switches. */
  async function setLibrary({ dir } = {}) {
    if (lock) return { ok: false, error: "This studio is locked to one showcase" };
    const target = path.resolve(String(dir ?? ""));
    if (!dir || !isDirectory(target)) return { ok: false, error: `${target} is not a folder` };
    const problem = libraryProblem(target);
    if (problem) return { ok: false, error: problem };
    const other = await runningStudio(target, { exceptUrl: url });
    if (other) return { ok: false, error: alreadyOpen(target, other.url) };
    release();
    showcasesDir = target;
    settings.save((current) => ({
      showcasesDir: target,
      recentFolders: [target, ...(current.recentFolders ?? []).filter((d) => d !== target)].slice(
        0,
        8,
      ),
    }));
    scaffold();
    watchLibrary();
    claiming = claim();
    emit("info", info());
    return { ok: true, library: target };
  }

  /* ---------- one studio per library (server/studio-presence.mjs) ---------- */

  /* The library this studio has recorded itself as having open. */
  let claimed = null;
  let claiming = Promise.resolve();

  /** Records this studio in the library's .studio/studio.json — unless a
   *  live studio already holds it, whose record must stand. (Starting
   *  anyway is the launcher's choice, e.g. a headless export; it just
   *  doesn't take the record over.) */
  async function claim() {
    if (!url) return;
    const library = showcasesDir;
    try {
      if (await runningStudio(library, { exceptUrl: url })) return;
      if (library !== showcasesDir) return; // switched while asking
      writePresence(library, { url });
      claimed = library;
    } catch (error) {
      log(`studio: couldn't record the studio in ${library} (${error.message})`);
    }
  }

  function release() {
    if (claimed) clearPresence(claimed, { url });
    claimed = null;
  }

  const exportJob = (kind, showcaseId) => {
    if (!EXPORT_KINDS.includes(kind)) {
      return { ok: false, error: `Unknown export kind "${kind}"` };
    }
    try {
      return { ok: true, job: exportJobs.start(kind, String(showcaseId ?? "")) };
    } catch (error) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  };

  /* ---------- sharing (server/share.mjs) ---------- */

  const shareAction = (work) => (body) => {
    try {
      return { ok: true, ...work(body ?? {}) };
    } catch (error) {
      return { ok: false, error: String(error?.message ?? error) };
    }
  };

  /** A recorded export's video, by the ids the page names — the path
   *  comes from the studio's own record, never from the request. */
  const exportVideo = (showcaseId, id) => {
    const record = exportRecords.get(String(showcaseId ?? ""), String(id ?? ""));
    if (!record) throw new Error(`No export "${id}" of "${showcaseId}" (was the file moved?)`);
    return record;
  };

  /** Streams a video with byte-range support: a <video> seeks by asking
   *  for ranges, and exports are too big to read whole per request. */
  function sendVideo(req, res, file) {
    const size = statSync(file).size;
    const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
    res.setHeader("Content-Type", "video/mp4");
    res.setHeader("Accept-Ranges", "bytes");
    if (!match || (match[1] === "" && match[2] === "")) {
      res.setHeader("Content-Length", String(size));
      createReadStream(file).pipe(res);
      return;
    }
    const start = match[1] === "" ? Math.max(0, size - Number(match[2])) : Number(match[1]);
    const end =
      match[1] !== "" && match[2] !== "" ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (start > end || start >= size) {
      res.statusCode = 416;
      res.setHeader("Content-Range", `bytes */${size}`);
      res.end();
      return;
    }
    res.statusCode = 206;
    res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
    res.setHeader("Content-Length", String(end - start + 1));
    createReadStream(file, { start, end }).pipe(res);
  }

  const terminalAction = (method) => (body) =>
    terminals ? terminals[method](body) : { ok: false, error: "Terminals are off in this studio" };

  /** The "Commit changes to git" switch. Saved studio-wide in settings,
   *  and in effect at once: the history reads the setting before every
   *  commit. Turning it off also drops the commits still waiting for their
   *  quiet period. Logged as a "setting" change, so a Claude session
   *  following the change log hears about it. */
  async function setAutoCommit({ on } = {}) {
    if (typeof on !== "boolean") return { ok: false, error: "Send on: true or on: false" };
    settings.save({ autoCommit: on });
    if (!on) history.cancelPending();
    changeLog.append({
      source: "ui",
      showcaseId: null,
      kind: "setting",
      name: "autoCommit",
      value: on,
    });
    return { ok: true, history: await history.status() };
  }

  /** The "Build media when it changes" switch, beside the commit one.
   *  Studio-wide, in effect at once: off drops the builds still waiting
   *  for their quiet period, and the build tools still run on request.
   *  Logged as a "setting" change too. */
  function setAutoBuild({ on } = {}) {
    if (typeof on !== "boolean") return { ok: false, error: "Send on: true or on: false" };
    settings.save({ autoBuild: on });
    if (!on) autoBuild.cancelPending();
    changeLog.append({
      source: "ui",
      showcaseId: null,
      kind: "setting",
      name: "autoBuild",
      value: on,
    });
    emit("info", info());
    return { ok: true, autoBuild: on };
  }

  /* The actions that write a showcase's files log each successful write
   * as a "ui" change. */
  const logUi = (showcaseId, kind, details) =>
    changeLog.append({ source: "ui", showcaseId: String(showcaseId), kind, ...details });

  const ACTIONS = {
    /* Data sharing in the settings, and "See what's sent"
     * (server/telemetry/page-actions.mjs, docs/telemetry.md). */
    ...telemetryActions({ settings, device: () => license.device() }),
    /* An error the page met (src/lib/page-error.mjs), as a diagnostic. */
    "telemetry-error": ({ code, message } = {}) => {
      studioTelemetry.error("page", { code, message });
      return { ok: true };
    },
    "scene-edit": (body) => {
      const result = applySceneEditToFolder(showcasesDir, body, { beforeWrite: recordSelfWrite });
      if (result.ok) {
        logUi(body.showcaseId, "edit", {
          file: result.file,
          previousVersion: result.previousHash,
          version: result.hash,
          edits: [editForLog(body)],
        });
      }
      return result;
    },
    "showcase-create": ({ name }) => {
      const result = createShowcase(name);
      if (result.ok) logUi(result.id, "showcase.create", { title: String(name).trim() });
      return result;
    },
    "asset-rename": (body) => {
      const { references, previousHash, hash, ...result } = renameAsset(body);
      if (result.ok) {
        logUi(body.showcaseId, "asset.rename", {
          from: String(body.from),
          to: result.name,
          references,
          ...(hash ? { file: "showcase.yaml", previousVersion: previousHash, version: hash } : {}),
        });
      }
      return result;
    },
    "asset-add": (body) => {
      const result = addAssets(body);
      if (result.ok) logUi(body.showcaseId, "asset.add", { names: result.names });
      return result;
    },
    /* The cover's picture from a moment of the video: a frame of the
     * clip, the scene's image, or the whole scene as drawn — the same
     * rule as Claude's save_cover_picture (server/cover-frame.mjs). The
     * page then points the cover at it with an ordinary cover edit. */
    "cover-picture": async (body) => {
      const result = await saveCoverPicture(showcasesDir, body, {
        capture: renderer
          ? (options) => screenshotFrame(renderer, url, showcasesDir, options)
          : undefined,
      });
      const entry = result.ok ? coverPictureLog(result) : undefined;
      if (entry) {
        const { kind, ...fields } = entry;
        logUi(body.showcaseId, kind, fields);
      }
      return result;
    },
    "asset-delete": (body) => {
      const result = deleteAsset(body);
      if (result.ok) logUi(body.showcaseId, "asset.delete", { name: String(body.name) });
      return result;
    },
    "prompter-publish": publishPrompter,
    "history-auto-commit": setAutoCommit,
    "media-auto-build": setAutoBuild,
    /* Whether a showcase's built media is up to date (media-status.mjs). */
    "media-status": ({ showcaseId }) => ({
      ok: true,
      status: mediaStatus({ showcasesDir, showcaseId: String(showcaseId ?? ""), aws }),
    }),
    /* The server's half of the showcase status (showcase-status.mjs). */
    "showcase-status": shareAction(({ showcaseId }) => ({
      facts: statusFacts(String(showcaseId ?? "")),
    })),
    export: ({ kind, showcaseId }) => exportJob(String(kind ?? ""), showcaseId),
    "export-status": ({ jobId }) => {
      const job = exportJobs.status(String(jobId ?? ""));
      return job ? { ok: true, job } : { ok: false, error: `No export job named "${jobId}"` };
    },
    "export-cancel": ({ jobId }) => {
      const job = exportJobs.cancel(String(jobId ?? ""));
      return job ? { ok: true, job } : { ok: false, error: `No export job named "${jobId}"` };
    },
    "export-current": () => ({ ok: true, job: exportJobs.current() ?? null }),
    "license-status": async ({ refresh } = {}) => ({
      ok: true,
      status: await license.refresh({ force: refresh === true }),
    }),
    "license-checkout": () => license.startCheckout(),
    "license-checkout-cancel": () => license.cancelCheckout(),
    "license-key": ({ key } = {}) => license.enterKey(key),
    "license-portal": () => license.openPortal(),
    "license-remove": () => license.removeKey(),
    "license-key-get": () => ({ ok: true, key: license.savedKey() }),
    "export-reveal": revealExport,
    /* The newest export of each kind, for the Export menu's list of
     * finished files (server/export-output.mjs latestExports). */
    "export-latest": ({ showcaseId } = {}) => {
      const id = plainShowcaseId(showcaseId);
      if (!id) return { ok: false, error: `No showcase named "${showcaseId ?? ""}"` };
      return { ok: true, exports: latestExports(exportFolder(id), id) };
    },
    "share-status": shareAction(({ showcaseId }) => ({
      status: share.status(String(showcaseId ?? "")),
    })),
    /* A hand-off "from this computer" also opens the destination's
     * upload page in the user's browser; one "to the phone" opens the
     * AirDrop window on the video, where the Mac has one. Both run here,
     * on the studio's machine, so they work the same from the desktop
     * window, a browser, and Claude Code's preview. */
    "share-handoff": shareAction(({ showcaseId, destination, method, quality }) => {
      if (method === "phone" && !sendToPhone) {
        throw new Error("Sending to the phone needs AirDrop, which only a Mac has");
      }
      const result = share.handOff({
        showcaseId: String(showcaseId ?? ""),
        destination: String(destination ?? ""),
        method: String(method ?? ""),
        quality: quality == null ? "full" : String(quality),
      });
      if (result.record.method === "computer") openUrl(result.uploadUrl);
      if (result.record.method === "phone") sendToPhone(result.record.file);
      return { handoff: result.record, uploadUrl: result.uploadUrl };
    }),
    /* The page copies with the browser's clipboard; an embedded preview
     * may refuse it, so the studio copies instead. */
    "share-copy": async ({ text }) => {
      if (typeof text !== "string") return { ok: false, error: "Nothing to copy" };
      return (await copyText(text))
        ? { ok: true }
        : { ok: false, error: "No clipboard program here (install wl-copy or xclip)" };
    },
    "share-post-link": shareAction(({ showcaseId, destination, url: link, handoffId }) => ({
      handoff: share.recordPostUrl({
        showcaseId: String(showcaseId ?? ""),
        destination: destination == null ? undefined : String(destination),
        url: link,
        handoffId: handoffId == null ? undefined : String(handoffId),
      }),
    })),
    /* Only a link the studio kept (checked to be on the platform's site)
     * is opened — never a URL from the request. */
    "share-open-post": shareAction(({ showcaseId, handoffId }) => {
      const handoff = share.handoff(String(showcaseId ?? ""), String(handoffId ?? ""));
      if (!handoff?.postUrl) throw new Error("That hand-off has no post link");
      openUrl(handoff.postUrl);
      return {};
    }),
    "share-reveal": shareAction(({ showcaseId, exportId }) => {
      const record = exportVideo(showcaseId, exportId);
      reveal(record.file);
      return { path: record.file };
    }),
    build: ({ showcaseId, force, only }) => {
      try {
        return {
          ok: true,
          job: buildJobs.start("build", String(showcaseId ?? ""), {
            force: force === true,
            only: Array.isArray(only) ? only.map(String) : undefined,
          }),
        };
      } catch (error) {
        return { ok: false, error: String(error?.message ?? error) };
      }
    },
    voiceover: ({ showcaseId, force }) => {
      try {
        return {
          ok: true,
          job: buildJobs.start("voiceover", String(showcaseId ?? ""), { force: force === true }),
        };
      } catch (error) {
        return { ok: false, error: String(error?.message ?? error) };
      }
    },
    "build-cancel": ({ jobId }) => {
      const job = buildJobs.cancel(String(jobId ?? ""));
      return job ? { ok: true, job } : { ok: false, error: `No build job named "${jobId}"` };
    },
    "build-current": () => ({ ok: true, job: buildJobs.current() ?? null }),
    /* One of a record's offers in the Actions list: skip, cancel, retry,
     * rebuild, reveal, dismiss. */
    "actions-offer": ({ id, offer }) => actions.perform(String(id ?? ""), String(offer ?? "")),
    library: setLibrary,
    "terminal-available": () =>
      terminals ? terminals.available() : { ptyReady: false, claude: false },
    "terminal-start": terminalAction("start"),
    "terminal-status": (body) => (terminals ? terminals.status(body) : { running: false }),
    "terminal-external": terminalAction("external"),
    "terminal-input": terminalAction("input"),
    "terminal-resize": terminalAction("resize"),
    "terminal-stop": terminalAction("stop"),
  };

  /* ---------- the request handler ---------- */

  function openEventStream(req, res) {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    });
    res.write(`event: info\ndata: ${JSON.stringify(info())}\n\n`);
    listeners.add(res);
    const heartbeat = setInterval(() => res.write(": keep-alive\n\n"), 25_000);
    req.on("close", () => {
      clearInterval(heartbeat);
      listeners.delete(res);
    });
  }

  async function handle(req, res, next) {
    const pathname = (req.url ?? "").split("?")[0] ?? "";
    try {
      const isData = pathname === "/showcase-data" || pathname.startsWith("/showcase-data/");
      const snapshotMatch = /^\/showcase-data-snapshot\/([^/]+)(\/.*)?$/.exec(pathname);
      const isApi = pathname.startsWith("/studio/api/");
      if (!isData && !snapshotMatch && !isApi && pathname !== "/mcp") {
        next();
        return;
      }
      if (!isLocalRequest(req)) {
        sendJson(res, 403, {
          ok: false,
          error: "The studio only answers requests from this machine",
        });
        return;
      }
      if (isData || snapshotMatch) {
        /* A snapshot is served exactly like the library; one that is gone
         * (its export ended) is a 404 like any missing file. */
        const dir = snapshotMatch ? snapshotDir(showcasesDir, snapshotMatch[1]) : showcasesDir;
        const result = dir
          ? await handleShowcaseRequest(
              dir,
              (snapshotMatch ? snapshotMatch[2] : pathname.slice("/showcase-data".length)) || "/",
              { range: req.headers.range },
            )
          : null;
        if (!result) {
          res.statusCode = 404;
          res.end("not found");
          return;
        }
        res.statusCode = result.status;
        res.setHeader("Content-Type", result.type);
        for (const [name, value] of Object.entries(result.headers ?? {})) {
          res.setHeader(name, value);
        }
        res.end(result.body);
        return;
      }
      if (pathname === "/mcp") {
        await mcp(req, res);
        return;
      }
      const action = pathname.slice("/studio/api/".length);
      if (req.method === "GET" && action === "info") {
        sendJson(res, 200, info());
        return;
      }
      if (req.method === "GET" && action === "history") {
        sendJson(res, 200, await history.status());
        return;
      }
      if (req.method === "GET" && action === "actions") {
        sendJson(res, 200, { ok: true, actions: actions.list() });
        return;
      }
      if (req.method === "GET" && action === "events") {
        openEventStream(req, res);
        return;
      }
      if (req.method === "GET" && action === "export-video") {
        const query = new URLSearchParams((req.url ?? "").split("?")[1] ?? "");
        let record;
        try {
          record = exportVideo(query.get("showcase"), query.get("id"));
        } catch (error) {
          sendJson(res, 404, { ok: false, error: error.message });
          return;
        }
        sendVideo(req, res, record.file);
        return;
      }
      /* The newest video of a kind, by showcase and kind (the Export
       * menu's Play): unlike export-video it needs no record, so a
       * video from before records were kept plays too. */
      if (req.method === "GET" && action === "export-file") {
        const query = new URLSearchParams((req.url ?? "").split("?")[1] ?? "");
        const kind = query.get("kind") ?? "";
        const file = kind.startsWith("video") ? latestExportOf(query.get("showcase"), kind) : null;
        if (!file) {
          sendJson(res, 404, { ok: false, error: "No such export" });
          return;
        }
        sendVideo(req, res, file);
        return;
      }
      if (req.method === "GET" && action === "frame") {
        const query = new URLSearchParams((req.url ?? "").split("?")[1] ?? "");
        const showcaseId = query.get("showcase") ?? "";
        const view = query.get("view") === "43" ? "43" : "tiktok";
        const atMs = Number(query.get("at"));
        const result = await screenshotFrame(renderer, url, showcasesDir, {
          showcaseId,
          atMs: query.get("at") == null ? undefined : atMs,
          view,
          safeArea: query.get("safeArea") === "1",
          size: "full",
        });
        const png = Buffer.from(result.frames[0].png, "base64");
        res.writeHead(200, {
          "Content-Type": "image/png",
          "Content-Length": String(png.length),
          "Content-Disposition": `attachment; filename="${frameFileName(showcaseId, view, atMs)}"`,
        });
        res.end(png);
        return;
      }
      if (req.method === "GET" && action === "cover") {
        const query = new URLSearchParams((req.url ?? "").split("?")[1] ?? "");
        const showcaseId = query.get("showcase") ?? "";
        const destination = query.get("destination") || undefined;
        const image = await screenshotCover(renderer, url, showcasesDir, {
          showcaseId,
          destination,
        });
        const fileName = coverFileName(showcaseId, destination);
        res.writeHead(200, {
          "Content-Type": fileName.endsWith(".jpg") ? "image/jpeg" : "image/png",
          "Content-Length": String(image.length),
          "Content-Disposition": `attachment; filename="${fileName}"`,
        });
        res.end(image);
        return;
      }
      if (req.method !== "POST" || !Object.hasOwn(ACTIONS, action)) {
        sendJson(res, 404, { ok: false, error: `No studio action "${action}"` });
        return;
      }
      studioTelemetry.featureUsed(`page:${action}`);
      sendJson(res, 200, await ACTIONS[action](await readJson(req)));
    } catch (error) {
      studioTelemetry.error("studio-server", error);
      if (!res.headersSent) {
        sendJson(res, 500, { ok: false, error: String(error?.message ?? error) });
      } else {
        res.end();
      }
    }
  }

  scaffold();
  watchLibrary();
  studioTelemetry.start();

  return {
    handle,
    info,

    /** Records where the studio is served (once its server listens) and
     *  rewrites .studio/mcp.json to match. */
    setUrl(next) {
      url = String(next).replace(/\/$/, "");
      writeMcpConfig();
      claiming = claim();
    },

    /** The library's git history facts (server/showcase-history.mjs status()). */
    historyStatus: () => history.status(),

    /** Runs one MCP tool in-process (the studio Claude Code starts). */
    callTool: (params) => callTool(mcpContext, params),

    /** Runs one export now and resolves with its output (--export). */
    exportNow: (kind, showcaseId, { onProgress } = {}) =>
      recordedExport(kind, showcaseId, { onProgress }),

    async close() {
      unregisterStudio();
      stopPageErrors();
      transcribeJobs.close();
      license.close();
      await studioTelemetry.close();
      await claiming;
      release();
      if (watcher) {
        /* fs.watch's close() returns before the handle is released; the
         * "close" event follows. A test deleting the library right after
         * this would otherwise find it still open on Windows. */
        const closed = new Promise((resolve) => watcher.once("close", resolve));
        watcher.close();
        await closed;
      }
      /* A reload still waiting would fire after close. */
      clearTimeout(reloadTimer);
      await codeWatch?.close();
      autoBuild.close();
      await history.close();
      terminals?.dispose();
      for (const res of listeners) res.end();
      listeners.clear();
      await renderer?.dispose?.();
    },
  };
}
