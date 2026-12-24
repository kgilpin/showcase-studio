/* DynamoDB Local, AWS's own copy of DynamoDB that runs on this computer,
 * for the integration tests. It supports what the stores use, transactions
 * included.
 *
 *   DYNAMODB_ENDPOINT set    use it (CI runs the amazon/dynamodb-local
 *                            image as a service: .github/workflows/checks.yml)
 *   else                     run the jar in cdk/.dynamodb-local with Java,
 *                            in memory, on a free port
 *
 * `npm run fetch:dynamodb-local` (in cdk/) downloads the jar once, checked
 * against AWS's published SHA-256. The folder is gitignored. */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const FOLDER = path.join(here, "..", ".dynamodb-local");
const JAR = path.join(FOLDER, "DynamoDBLocal.jar");
const URL_BASE = "https://d1ni2b6xgvw0s0.cloudfront.net/v2.x/dynamodb_local_latest.tar.gz";

/** Why no DynamoDB can be had here, or null when one can. */
export function unavailable(env = process.env) {
  if (env.DYNAMODB_ENDPOINT) return null;
  if (!existsSync(JAR)) return "no DynamoDB Local: run `npm run fetch:dynamodb-local` in cdk/";
  if (spawnSync("java", ["-version"]).status !== 0) return "no Java to run DynamoDB Local";
  return null;
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

async function waitForPort(endpoint, child, ms = 30_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (child.exitCode !== null) throw new Error(`DynamoDB Local exited (${child.exitCode})`);
    try {
      // Any answer means it's listening; it refuses an unsigned request.
      await fetch(endpoint, { method: "POST" });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error("DynamoDB Local didn't start");
}

/** { endpoint, stop() }. */
export async function startDynamoDb(env = process.env) {
  if (env.DYNAMODB_ENDPOINT) return { endpoint: env.DYNAMODB_ENDPOINT, stop: async () => {} };
  const port = await freePort();
  const child = spawn(
    "java",
    [
      `-Djava.library.path=${path.join(FOLDER, "DynamoDBLocal_lib")}`,
      "-jar",
      JAR,
      "-inMemory",
      "-port",
      String(port),
    ],
    { cwd: FOLDER, stdio: "ignore" },
  );
  const endpoint = `http://127.0.0.1:${port}`;
  try {
    await waitForPort(endpoint, child);
  } catch (error) {
    child.kill();
    throw error;
  }
  return {
    endpoint,
    stop: () =>
      new Promise((resolve) => {
        if (child.exitCode !== null) return resolve();
        child.once("exit", () => resolve());
        child.kill();
      }),
  };
}

/** Downloads and unpacks the jar, checked against AWS's SHA-256. */
export async function fetchDynamoDbLocal() {
  if (existsSync(JAR)) return console.log(`DynamoDB Local is already in ${FOLDER}`);
  const get = async (url) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: status ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  };
  const archive = await get(URL_BASE);
  const expected = (await get(`${URL_BASE}.sha256`)).toString("utf8").trim().split(/\s+/)[0];
  const actual = createHash("sha256").update(archive).digest("hex");
  if (actual !== expected) throw new Error(`checksum mismatch: ${actual}, expected ${expected}`);
  rmSync(FOLDER, { recursive: true, force: true });
  mkdirSync(FOLDER, { recursive: true });
  const file = path.join(FOLDER, "dynamodb_local_latest.tar.gz");
  writeFileSync(file, archive);
  const untar = spawnSync("tar", ["-xzf", file, "-C", FOLDER], { stdio: "inherit" });
  rmSync(file);
  if (untar.status !== 0 || !existsSync(JAR)) throw new Error("couldn't unpack DynamoDB Local");
  writeFileSync(path.join(FOLDER, "SHA256"), `${expected}\n`);
  console.log(`DynamoDB Local is in ${FOLDER} (sha256 ${expected})`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await fetchDynamoDbLocal();
}
