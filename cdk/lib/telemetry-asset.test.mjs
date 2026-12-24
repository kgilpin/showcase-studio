/* The telemetry Lambda's asset is the repo's top folder with everything
 * left out but its own code and the two shared files it imports
 * (docs/telemetry.md, "How the Lambda gets the shared code"). This copies
 * the folder the way `cdk synth` does and checks what's in it, so a
 * change to the exclude list can't ship the repo, or a .env, to AWS.
 *
 * It needs aws-cdk-lib, which only cdk/ installs: the repo root's own
 * test run, which has no cdk/node_modules in CI, skips it. */
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, "..", "..");
const cdk = await import("aws-cdk-lib").catch(() => null);

describe.skipIf(!cdk)("the telemetry Lambda's asset", () => {
  it("holds only the Lambda's own code and the two shared files", async () => {
    const { TELEMETRY_ASSET_EXCLUDE } = await import("./license-stack.ts");
    const out = mkdtempSync(path.join(tmpdir(), "telemetry-asset-"));
    try {
      cdk.FileSystem.copyDirectory(repoRoot, out, {
        exclude: TELEMETRY_ASSET_EXCLUDE,
        ignoreMode: cdk.IgnoreMode.GLOB,
      });
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => path.relative(out, path.join(entry.parentPath, entry.name)))
        .sort();
      expect(files).toEqual([
        "cdk/lambda-telemetry/telemetry-core.mjs",
        "cdk/lambda-telemetry/telemetry-store.mjs",
        "cdk/lambda-telemetry/telemetry.mjs",
        "src/content/telemetry-clean.mjs",
        "src/content/telemetry-rules.mjs",
      ]);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});
