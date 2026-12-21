/* The showcase data-folder shape, shared by every server that exposes a
 * folder of showcases to the app's httpSource (src/content/source.ts):
 * the studio server (studio-server.mjs) serves it in every mode, and the
 * Electron shell (electron/main.mjs) reads showcaseIndex from it.
 *
 *   GET <base>/index.json               → { showcases: [{ id, hasTheme, hasCover, assets, graphics,
 *                                                     modifiedMs }] }
 *                                         (modifiedMs: showcase.yaml's
 *                                         modified time, for the home
 *                                         page's order)
 *   GET <base>/<id>/showcase.yaml
 *   GET <base>/<id>/theme.yaml
 *   GET <base>/<id>/cover.yaml
 *   GET <base>/<id>/assets/<file>
 *   GET <base>/<id>/graphics/<key>.tsx  → raw source
 *   GET <base>/<id>/graphics/<key>.js   → the source compiled with esbuild
 *                                         (CJS, automatic JSX), with the files
 *                                         it imports from graphics/ bundled
 *                                         in (graphic-imports.mjs), for the
 *                                         app's graphics runtime; compile
 *                                         errors return 500 with the message
 *
 * A file in graphics/ whose name starts with _ holds shared code: it is
 * not listed as a graphic. A graphic's version is the newest of its own
 * file and the files it imports, so a change to a shared file reloads
 * every graphic that uses it.
 *
 * Assets answer byte-range requests, which media elements need to seek.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { isSharedGraphicFile } from "../src/content/graphic-imports-rules.mjs";
import {
  GRAPHIC_EXTENSIONS,
  compileGraphic,
  graphicSourceFile,
  graphicVersion,
} from "./graphic-imports.mjs";

export const MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".m4v": "video/x-m4v",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".json": "application/json",
  ".yaml": "text/yaml; charset=utf-8",
  ".tsx": "text/plain; charset=utf-8",
  ".jsx": "text/plain; charset=utf-8",
};

/** The index.json payload for a folder of showcase folders. */
export function showcaseIndex(dir) {
  const showcases = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .filter((id) => existsSync(path.join(dir, id, "showcase.yaml")))
    .map((id) => {
      const assets = existsSync(path.join(dir, id, "assets"))
        ? readdirSync(path.join(dir, id, "assets")).filter((f) => !f.startsWith("."))
        : [];
      const graphics = existsSync(path.join(dir, id, "graphics"))
        ? readdirSync(path.join(dir, id, "graphics")).filter(
            (f) => GRAPHIC_EXTENSIONS.includes(path.extname(f)) && !isSharedGraphicFile(f),
          )
        : [];
      return {
        id,
        hasTheme: existsSync(path.join(dir, id, "theme.yaml")),
        hasCover: existsSync(path.join(dir, id, "cover.yaml")),
        assets,
        graphics,
        modifiedMs: statSync(path.join(dir, id, "showcase.yaml")).mtimeMs,
        versions: {
          ...fileVersions(
            path.join(dir, id),
            assets.map((f) => `assets/${f}`),
          ),
          ...Object.fromEntries(
            graphics.map((f) => {
              const graphicsDir = path.join(dir, id, "graphics");
              return [`graphics/${f}`, graphicVersion(graphicsDir, path.join(graphicsDir, f))];
            }),
          ),
        },
      };
    });
  return { showcases };
}

/** Each file's modified time, keyed by its path inside the showcase
 *  folder ("assets/voiceover.m4a"). The page puts it in the file's URL,
 *  so a file the studio rebuilds — a voiceover, a clip, a graphic — gets
 *  a new URL, and the media element or module cache holding the old one
 *  loads the new file instead of keeping what it had. A file that
 *  vanished between the listing and the stat is left out. */
function fileVersions(folder, files) {
  const versions = {};
  for (const file of files) {
    try {
      versions[file] = Math.round(statSync(path.join(folder, file)).mtimeMs);
    } catch {
      /* gone already */
    }
  }
  return versions;
}

/* The YAML files a showcase folder may hold at its top level. */
const YAML_FILES = ["showcase.yaml", "theme.yaml", "cover.yaml"];

/** Maps a data-shape URL path (no query) to a file under `dir`, or
 *  undefined when the path is not part of the shape or doesn't exist. */
export function showcaseFile(dir, urlPath) {
  const parts = urlPath.split("/").filter(Boolean).map(decodeURIComponent);
  if (parts.some((part) => part === "..")) return undefined;
  const file =
    parts.length === 2 && YAML_FILES.includes(parts[1])
      ? path.join(dir, parts[0], parts[1])
      : parts.length === 3 && (parts[1] === "assets" || parts[1] === "graphics")
        ? path.join(dir, parts[0], parts[1], parts[2])
        : undefined;
  return file && existsSync(file) ? file : undefined;
}

/** Byte-range slice of a media file. Media elements seek by issuing Range
 *  requests — without 206 responses, audio/video served here would play
 *  from the start but never seek (a timeline-synced voiceover goes silent
 *  the moment the player jumps to a later scene). */
function rangeResponse(body, type, range) {
  const size = body.length;
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (match[1] === "" && match[2] === "")) {
    return {
      status: 416,
      type: "text/plain; charset=utf-8",
      body: "invalid range",
      headers: { "Content-Range": `bytes */${size}` },
    };
  }
  const start = match[1] === "" ? Math.max(0, size - Number(match[2])) : Number(match[1]);
  const end = match[1] !== "" && match[2] !== "" ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start > end || start >= size) {
    return {
      status: 416,
      type: "text/plain; charset=utf-8",
      body: "range not satisfiable",
      headers: { "Content-Range": `bytes */${size}` },
    };
  }
  return {
    status: 206,
    type,
    body: body.subarray(start, end + 1),
    headers: {
      "Accept-Ranges": "bytes",
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Content-Length": String(end - start + 1),
    },
  };
}

/** Handles one data-shape request against `dir`. Returns undefined when the
 *  path is not part of the shape (callers fall through to their 404).
 *  `range` is the request's Range header, honoured for files; results may
 *  carry extra `headers` for the caller to set. */
export async function handleShowcaseRequest(dir, urlPath, { range } = {}) {
  if (urlPath === "/index.json") {
    return {
      status: 200,
      type: "application/json",
      body: JSON.stringify(showcaseIndex(dir)),
    };
  }
  const parts = urlPath.split("/").filter(Boolean).map(decodeURIComponent);
  if (parts.some((part) => part === "..")) return undefined;

  // Compiled TSX graphics: <id>/graphics/<key>.js compiles <key>.tsx|.jsx.
  if (parts.length === 3 && parts[1] === "graphics" && parts[2].endsWith(".js")) {
    const key = parts[2].slice(0, -3);
    const graphicsDir = path.join(dir, parts[0], "graphics");
    const source = isSharedGraphicFile(key) ? undefined : graphicSourceFile(graphicsDir, key);
    if (!source) return undefined;
    try {
      const code = await compileGraphic(graphicsDir, source);
      return { status: 200, type: "text/javascript; charset=utf-8", body: code };
    } catch (error) {
      return {
        status: 500,
        type: "text/plain; charset=utf-8",
        body: String(error.message ?? error),
      };
    }
  }

  const file = showcaseFile(dir, urlPath);
  if (!file) return undefined;
  const type = MIME[path.extname(file)] ?? "application/octet-stream";
  const body = readFileSync(file);
  if (range) return rangeResponse(body, type, range);
  return {
    status: 200,
    type,
    body,
    headers: { "Accept-Ranges": "bytes", "Content-Length": String(body.length) },
  };
}
