/* Where the ElevenLabs API key comes from (issue #114). The studio reads
 * it, and never writes it anywhere: not to a setting, the library, a
 * log, the manifest or an error.
 *
 *   ELEVENLABS_API_KEY in the environment          used first
 *          │ not set
 *          ▼
 *   ELEVENLABS_API_KEY= in a .env file             the library folder's,
 *   that git ignores                               then the top folder of
 *                                                  the git repository the
 *                                                  library is in, then, in
 *                                                  a git worktree, the main
 *                                                  checkout's top folder
 *
 * The .env is what ElevenLabs' own setup command
 * (`npx @elevenlabs/cli onboard init`) writes. A library is usually a
 * shared git repository, so a .env that git does NOT ignore could be
 * committed with the key in it: the studio won't read that one, and the
 * problem says to add .env to .gitignore. A folder that isn't in a git
 * repository has nothing to commit, so its .env is read.
 *
 * A library in a git worktree (a second checkout of the same repository,
 * such as one under .claude/worktrees/) has no .env of its own, since git
 * ignores it and so never copies it. The main checkout's is the same
 * repository's key, so it is read too. Folders above the repository are
 * never read: a .env there could be another project's, and so another
 * account, which is the user's to choose.
 *
 * Only the ELEVENLABS_API_KEY line is read; every other line in the file
 * is left alone. The answers are kept for 30 s, since the status asks on
 * every logged write and git costs a few milliseconds a question. */
import { spawnSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { gitProgram } from "./git-program.mjs";

export const ELEVENLABS_KEY_VARIABLE = "ELEVENLABS_API_KEY";
export const ENV_FILE = ".env";

const CACHE_MS = 30_000;
let cache = new Map();

/** The value of ELEVENLABS_API_KEY in a .env file's text, or undefined.
 *  Takes `KEY=value`, `export KEY=value`, and a value in single or double
 *  quotes; a `#` after an unquoted value starts a comment. */
export function keyInEnvText(text) {
  for (const line of String(text).split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?ELEVENLABS_API_KEY\s*=\s*(.*)$/);
    if (!match) continue;
    let value = match[1].trim();
    const quoted = value.match(/^(["'])(.*)\1$/);
    value = quoted ? quoted[2] : value.replace(/\s+#.*$/, "");
    return value.trim() || undefined;
  }
  return undefined;
}

/** What git says about a folder and a file in it: the repository's top
 *  folder (undefined when the folder isn't in one), the main checkout's
 *  top folder when the folder is in a git worktree (else undefined), and
 *  whether git ignores the file. Tests pass their own. */
export function gitAnswers(folder, file) {
  const git = gitProgram();
  const top = spawnSync(git, ["rev-parse", "--show-toplevel"], {
    cwd: folder,
    encoding: "utf8",
    timeout: 5_000,
  });
  if (top.status !== 0) return { top: undefined, main: undefined, ignored: false };
  const dirs = spawnSync(
    git,
    ["rev-parse", "--path-format=absolute", "--git-dir", "--git-common-dir"],
    { cwd: folder, encoding: "utf8", timeout: 5_000 },
  );
  const [gitDir, commonDir] = dirs.status === 0 ? dirs.stdout.trim().split(/\r?\n/) : [];
  /* A worktree's own git folder is inside the main one's (.git/worktrees/<name>);
   * the main checkout is the folder holding the shared .git. A bare
   * repository has no checkout to look in. */
  const main =
    gitDir &&
    commonDir &&
    path.resolve(gitDir) !== path.resolve(commonDir) &&
    path.basename(commonDir) === ".git"
      ? path.dirname(path.resolve(commonDir))
      : undefined;
  const ignored =
    file != null &&
    spawnSync(git, ["check-ignore", "-q", file], { cwd: folder, timeout: 5_000 }).status === 0;
  return { top: top.stdout.trim(), main, ignored };
}

/** The .env files to look in for a library, nearest first. */
function envFiles(showcasesDir, git) {
  const own = path.resolve(showcasesDir);
  const { top, main } = git(own);
  const folders = [own];
  for (const folder of [top, main]) {
    if (folder && !folders.includes(path.resolve(folder))) folders.push(path.resolve(folder));
  }
  return folders.map((folder) => path.join(folder, ENV_FILE));
}

const mtimeOf = (file) => {
  try {
    return statSync(file).mtimeMs;
  } catch {
    return undefined;
  }
};

/** The ElevenLabs key: `{key, from}` where `from` says where it was found
 *  (the variable's name, or the .env file's path; never the key), or
 *  `{key: undefined, problem?}`, with `problem` when a .env holds a key
 *  that isn't safe to read. `showcasesDir` unset looks at the
 *  environment only. */
export function findElevenLabsKey({
  env = process.env,
  showcasesDir,
  git = gitAnswers,
  now = Date.now,
} = {}) {
  const fromEnv = env?.[ELEVENLABS_KEY_VARIABLE]?.trim();
  if (fromEnv) return { key: fromEnv, from: ELEVENLABS_KEY_VARIABLE };
  if (!showcasesDir) return { key: undefined };
  const cacheKey = path.resolve(showcasesDir);
  const hit = cache.get(cacheKey);
  if (hit && now() - hit.at < CACHE_MS && hit.git === git) {
    const same = hit.files.every(([file, mtime]) => mtimeOf(file) === mtime);
    if (same) return hit.answer;
  }
  const files = envFiles(showcasesDir, git);
  let answer = { key: undefined };
  for (const file of files) {
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    const key = keyInEnvText(text);
    if (!key) continue;
    const { top, ignored } = git(path.dirname(file), ENV_FILE);
    if (top && !ignored) {
      answer = {
        key: undefined,
        problem:
          `${file} has ${ELEVENLABS_KEY_VARIABLE}, but git doesn't ignore that file, so the key ` +
          `could be committed with the library. The studio won't read it until ${ENV_FILE} is in ` +
          ".gitignore (the user's change to make), or the key is set in the environment instead.",
      };
      break;
    }
    answer = { key, from: file };
    break;
  }
  cache.set(cacheKey, {
    at: now(),
    git,
    files: files.map((file) => [file, mtimeOf(file)]),
    answer,
  });
  return answer;
}

/** Forgets the kept answers (tests). */
export function clearElevenLabsKeyCache() {
  cache = new Map();
}
