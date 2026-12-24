/* A subscriber's template data, end to end, against a real DynamoDB.
 *
 *   studio (server/license.mjs,          Lambdas (handler, core and
 *   server/telemetry/*)                   store, as deployed)
 *     sender ── POST /telemetry ───────►  telemetry.mjs ──┐
 *     license ─ POST /check, /export ──►  license.mjs ────┤
 *                                                         ▼
 *                                      DynamoDB Local (dynamodb-local.mjs),
 *                                      with the tables LicenseStack defines
 *
 * The unit tests run each side against an in-memory stand-in for the
 * tables. This runs the real store code against a real DynamoDB API, so
 * a wrong key, index or query fails here instead of in production. The
 * delete matters most: the license Lambda logs a failed delete and still
 * allows the export, so nothing else would show it.
 *
 * Stripe is the one stand-in: subscription events go to the license
 * core's webhook() with a test secret, the same code the Lambda runs
 * after it reads its secrets from SSM.
 *
 * It needs aws-cdk-lib and the AWS SDK, which only cdk/ installs (the
 * repo root's own test run skips it), and DynamoDB Local. */
import { createHmac } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const load = async () => {
  try {
    return {
      cdk: await import("aws-cdk-lib"),
      ddb: await import("@aws-sdk/client-dynamodb"),
      doc: await import("@aws-sdk/lib-dynamodb"),
      ssm: await import("@aws-sdk/client-ssm"), // the license Lambda imports it
    };
  } catch {
    return null;
  }
};
const deps = await load();
const local = deps && (await import("./dynamodb-local.mjs"));
const missing = !deps ? "cdk's packages aren't installed" : local.unavailable();
if (deps && missing) console.warn(`subscriber.test.mjs skipped: ${missing}`);

const SECRET = "whsec_integration";
const DAY = 24 * 60 * 60 * 1000;
const STUDIO_ENV = {}; // not CI, telemetry on, whatever the machine running the tests says

/* ---------- the tables, from the stack itself ---------- */

/** The DynamoDB tables LicenseStack synthesizes, by their logical ID
 *  prefix ("Licenses", "Events"), as CreateTable inputs. */
async function tablesFromStack(cdk, outdir) {
  const { LicenseStack } = await import("../lib/license-stack.ts");
  const app = new cdk.App({ outdir });
  const stack = new LicenseStack(app, "IntegrationStack", { environment: "dev" });
  const template = app.synth().getStackByName(stack.stackName).template;
  const tables = {};
  for (const [logicalId, resource] of Object.entries(template.Resources)) {
    if (resource.Type !== "AWS::DynamoDB::Table") continue;
    const p = resource.Properties;
    const name = logicalId.replace(/[0-9A-F]{8}$/, "");
    tables[name] = {
      TableName: `${name}-it`,
      KeySchema: p.KeySchema,
      AttributeDefinitions: p.AttributeDefinitions,
      BillingMode: "PAY_PER_REQUEST",
      ...(p.GlobalSecondaryIndexes && {
        GlobalSecondaryIndexes: p.GlobalSecondaryIndexes.map((index) => ({
          IndexName: index.IndexName,
          KeySchema: index.KeySchema,
          Projection: index.Projection,
        })),
      }),
    };
  }
  return tables;
}

/* ---------- a Function URL, called in-process ---------- */

/** A fetch that hands each request to a Lambda handler as a Function URL
 *  event, the way AWS does. */
const functionUrl =
  (handler) =>
  async (url, { method = "GET", headers = {}, body } = {}) => {
    const { pathname, host } = new URL(url);
    const response = await handler({
      rawPath: pathname,
      requestContext: { http: { method }, domainName: host },
      headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])),
      body,
      isBase64Encoded: false,
    });
    return {
      status: response.statusCode,
      json: async () => JSON.parse(response.body),
    };
  };

/* ---------- Stripe, as the webhook sees it ---------- */

const subscription = (now, fields = {}) => ({
  id: "sub_it",
  status: "active",
  customer: "cus_it",
  cancel_at_period_end: false,
  items: { data: [{ current_period_end: Math.floor((now + 30 * DAY) / 1000) }] },
  ...fields,
});

function signed(type, object, at) {
  const body = JSON.stringify({ created: Math.floor(at / 1000), type, data: { object } });
  const t = Math.floor(at / 1000);
  const v1 = createHmac("sha256", SECRET).update(`${t}.${body}`).digest("hex");
  return [body, `t=${t},v1=${v1}`];
}

const fakeStripe = (now) => ({
  getSubscription: async () => subscription(now),
  tagCustomer: async () => {},
});

/* ---------- the studio's settings.json, in memory ---------- */

function memorySettings(initial = {}) {
  let data = structuredClone(initial);
  return {
    load: () => structuredClone(data),
    save: (patch) => {
      const change = typeof patch === "function" ? patch(structuredClone(data)) : patch;
      data = JSON.parse(JSON.stringify({ ...data, ...change }));
    },
  };
}

describe.skipIf(Boolean(missing))("a subscriber's template data, against DynamoDB", () => {
  const { cdk, ddb, doc } = deps ?? {};
  let dynamo;
  let scratch;
  let tables;
  let db;
  let licenseStore;
  let licenseFetch;
  let telemetryFetch;
  let core;
  let studio;

  beforeAll(async () => {
    scratch = mkdtempSync(path.join(tmpdir(), "subscriber-it-"));
    tables = await tablesFromStack(cdk, path.join(scratch, "cdk.out"));
    expect(Object.keys(tables).sort()).toEqual(["Events", "Licenses"]);

    dynamo = await local.startDynamoDb();
    const { endpoint } = dynamo;

    /* Every DynamoDB client, the Lambdas' own included, goes to DynamoDB Local,
     * with credentials that work nowhere else. */
    for (const name of ["AWS_PROFILE", "AWS_DEFAULT_PROFILE", "AWS_SESSION_TOKEN"]) {
      delete process.env[name];
    }
    Object.assign(process.env, {
      AWS_ENDPOINT_URL_DYNAMODB: endpoint,
      AWS_REGION: "us-east-1",
      AWS_ACCESS_KEY_ID: "integration",
      AWS_SECRET_ACCESS_KEY: "integration",
      TABLE: tables.Licenses.TableName,
      LICENSE_TABLE: tables.Licenses.TableName,
      EVENTS_TABLE: tables.Events.TableName,
      CONFIG_PREFIX: "/nowhere",
    });

    const client = new ddb.DynamoDBClient({});
    for (const table of Object.values(tables)) {
      await client.send(new ddb.CreateTableCommand(table));
    }
    db = doc.DynamoDBDocumentClient.from(client);

    const license = await import("../lambda-license/license.mjs");
    const telemetry = await import("../lambda-telemetry/telemetry.mjs");
    const { createStore } = await import("../lambda-license/license-store.mjs");
    core = await import("../lambda-license/license-core.mjs");
    licenseStore = createStore(tables.Licenses.TableName, {
      eventsTable: tables.Events.TableName,
      client,
    });
    licenseFetch = functionUrl(license.handler);
    telemetryFetch = functionUrl(telemetry.handler);
    studio = {
      ...(await import("../../server/license.mjs")),
      ...(await import("../../server/telemetry/studio-telemetry.mjs")),
      ...(await import("../../server/telemetry/sender.mjs")),
    };
  }, 60_000);

  afterAll(async () => {
    await dynamo?.stop();
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  });

  /** Every event the table holds for one device, as its kind and type. */
  async function stored(deviceId) {
    const { Items = [] } = await db.send(
      new doc.QueryCommand({
        TableName: tables.Events.TableName,
        KeyConditionExpression: "pk = :d",
        ExpressionAttributeValues: { ":d": deviceId },
      }),
    );
    return Items.map((item) => `${item.kind}:${item.type}`).sort();
  }

  /** A studio on one computer, wired the way studio-server.mjs wires it,
   *  with its own telemetry folder and settings. */
  function startStudio(hardwareId) {
    const settings = memorySettings({ telemetryUrl: "https://telemetry.test/" });
    let license;
    const telemetry = studio.createStudioTelemetry({
      settings,
      appVersion: "1.4.0",
      mode: "desktop",
      device: () => license.device(),
      dir: mkdtempSync(path.join(scratch, "telemetry-")),
      env: STUDIO_ENV,
      fetchImpl: telemetryFetch,
    });
    license = studio.createLicense({
      settings,
      serviceUrl: "https://license.test/",
      fetchImpl: licenseFetch,
      hardwareId: () => hardwareId,
      env: STUDIO_ENV,
      telemetry: telemetry.sender,
    });
    /* A showcase edited and exported: template data, and a diagnostic. */
    const work = () => [
      telemetry.emit("edit", {
        showcase: "demo",
        data: { scene: "intro", field: "captions", source: "ui" },
      }),
      telemetry.emit("snapshot", {
        showcase: "demo",
        data: { reason: "video", snapshot: { scenes: [] } },
      }),
      telemetry.emit("studio_started", {
        data: { os: "darwin", arch: "arm64", mode: "desktop" },
      }),
    ];
    return { settings, license, telemetry, work };
  }

  /** A subscription Stripe reports, through the license core's webhook. */
  async function subscribe(type, object, at) {
    const [body, signature] = signed(type, object, at);
    const [status, result] = await core.webhook(body, signature, {
      secret: SECRET,
      store: licenseStore,
      stripe: fakeStripe(at),
      now: at,
    });
    expect(status).toBe(200);
    return result.licenseKey;
  }

  it("is shared on the free plan, deleted when the computer subscribes, and refused after", async () => {
    const laptop = startStudio("HW-LAPTOP");
    const other = startStudio("HW-OTHER");
    const device = laptop.license.device();

    // Free: the work is sent before the full-quality export is allowed.
    expect(laptop.work()).toEqual([null, null, null]);
    expect(other.work()).toEqual([null, null, null]);
    for (const computer of [laptop, other]) {
      expect(await computer.license.beforeExport("video")).toMatchObject({
        allowed: true,
        licensed: false,
        sharing: "sent",
      });
    }
    expect(await stored(device)).toEqual([
      "diagnostics:studio_started",
      "templates:edit",
      "templates:snapshot",
    ]);

    // The user subscribes and enters the key.
    const key = await subscribe(
      "customer.subscription.created",
      subscription(Date.now()),
      Date.now(),
    );
    expect(await laptop.license.enterKey(key)).toMatchObject({ ok: true });

    // The studio writes no more template data...
    expect(laptop.work()).toEqual(["not allowed", "not allowed", null]);

    // ...and the first export with the key deletes what the service holds.
    expect(await laptop.license.beforeExport("video")).toMatchObject({
      allowed: true,
      licensed: true,
    });
    await laptop.telemetry.sender.flush();
    expect(await stored(device)).toEqual([
      "diagnostics:studio_started",
      "diagnostics:studio_started",
    ]);
    // Another computer, not on the license, keeps its data.
    expect(await stored(other.license.device())).toEqual([
      "diagnostics:studio_started",
      "templates:edit",
      "templates:snapshot",
    ]);

    // An older studio that still sends template data is refused.
    const old = studio.toSentForm(
      {
        id: "old-studio-edit-00000001",
        at: new Date().toISOString(),
        type: "edit",
        appVersion: "1.4.0",
        showcase: "demo",
        data: { scene: "intro", field: "captions", source: "ui" },
      },
      device,
    );
    const response = await telemetryFetch("https://telemetry.test/telemetry", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ events: [old] }),
    });
    expect(await response.json()).toMatchObject({
      ids: [],
      rejected: [{ reason: "template data isn't taken from a device with a license" }],
    });
    expect(await stored(device)).not.toContain("templates:edit");
  });

  it("is deleted from every computer on the license when it turns on again", async () => {
    const t0 = Date.now();
    const key = await subscribe("customer.subscription.created", subscription(t0), t0);
    const devices = [studio.deviceIdFor("HW-DESK"), studio.deviceIdFor("HW-STUDIO")];
    for (const deviceId of devices) {
      const response = await licenseFetch("https://license.test/export", {
        method: "POST",
        body: JSON.stringify({ deviceId, kind: "video", licenseKey: key }),
      });
      expect(await response.json()).toMatchObject({ allowed: true, licensed: true });
    }

    // The payment fails: both computers are on the free plan again, and
    // send template data. More than one batch of deletes' worth (25).
    await subscribe(
      "customer.subscription.updated",
      subscription(t0, { status: "unpaid" }),
      t0 + 1000,
    );
    for (const deviceId of devices) {
      const events = Array.from({ length: 30 }, (_, i) =>
        studio.toSentForm(
          {
            id: `again-${deviceId.slice(0, 8)}-${String(i).padStart(4, "0")}`,
            at: new Date(Date.now() + i).toISOString(),
            type: "edit",
            appVersion: "1.4.0",
            showcase: "demo",
            data: { scene: `scene${i}`, field: "captions", source: "mcp" },
          },
          deviceId,
        ),
      );
      events.push(
        studio.toSentForm(
          {
            id: `again-${deviceId.slice(0, 8)}-started`,
            at: new Date().toISOString(),
            type: "studio_started",
            appVersion: "1.4.0",
            data: { os: "linux", arch: "x64", mode: "linux" },
          },
          deviceId,
        ),
      );
      const response = await telemetryFetch("https://telemetry.test/telemetry", {
        method: "POST",
        body: JSON.stringify({ events }),
      });
      expect((await response.json()).ids).toHaveLength(31);
    }
    for (const deviceId of devices) expect(await stored(deviceId)).toHaveLength(31);

    // The card is fixed: the license turns on again.
    const back = t0 + 2000;
    await subscribe("customer.subscription.updated", subscription(back), back);
    for (const deviceId of devices) {
      expect(await stored(deviceId)).toEqual(["diagnostics:studio_started"]);
    }
  });
});
