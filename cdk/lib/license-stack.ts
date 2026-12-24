/* The license service (docs/licensing.md has the design) and the
 * telemetry it now depends on (docs/telemetry.md, section 4):
 *
 *   LicenseStack
 *   ├── Licenses table   ◄── License Lambda    (/checkout, /webhook, /check, /export, …)
 *   │                             │ reads snapshots, deletes template events
 *   ├── Events table     ◄────────┘
 *   │        ▲ writes             ▲ Query only (TelemetryReader role, for the analysis)
 *   └── Telemetry Lambda (its own Function URL: POST /telemetry)
 *
 *   Licenses   licenses, subscription → license, each device's free
 *              exports, and USE rows (a device that exported with a
 *              license; index byDevice finds them from the device)
 *   Events     one item per telemetry event; TTL drops it after
 *              KEEP_DAYS for its kind
 *   SSM        the Stripe keys and price id, put there by hand once per
 *              environment — never in this template
 *
 * The telemetry Lambda is its own function so a bug or a burst of events
 * can't touch licensing, which handles money.
 */
import * as cdk from "aws-cdk-lib";
import * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { Construct } from "constructs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(here, "..", "..");

/** The only files the telemetry Lambda's asset holds: its own folder and
 *  the two shared files it imports by relative path. `cdk synth` shows
 *  the asset; see cdk/lib/telemetry-asset.test.mjs. */
export const TELEMETRY_ASSET_EXCLUDE = [
  "**",
  // A folder is let back in by its own name (no trailing slash), so the
  // copy goes down into it.
  "!cdk",
  "!cdk/lambda-telemetry",
  "!cdk/lambda-telemetry/**",
  "!src",
  "!src/content",
  "!src/content/telemetry-rules.mjs",
  "!src/content/telemetry-clean.mjs",
  "**/*.test.*",
  // Last, so nothing above lets one back in: "**" doesn't match names
  // that start with a dot (.git, .env).
  ".*",
  "**/.*",
];

export interface LicenseStackProps extends cdk.StackProps {
  environment: "dev" | "prod";
}

export class LicenseStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: LicenseStackProps) {
    super(scope, id, props);
    const prod = props.environment === "prod";

    const table = new dynamodb.Table(this, "Licenses", {
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: "expiresAt",
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: prod },
      // Paying customers' licenses: never delete the prod table with the stack.
      removalPolicy: prod ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
    });
    // USE#<key>#<device> rows carry `device`, so the telemetry Lambda can
    // ask "does this device use a license?" without a scan.
    table.addGlobalSecondaryIndex({
      indexName: "byDevice",
      partitionKey: { name: "device", type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.INCLUDE,
      nonKeyAttributes: ["licenseKey"],
    });

    /* One item per event (docs/telemetry.md, "The events table"):
     *   pk          <device>               delete everything from a device
     *   sk          <at>#<id>              a device's events in time order
     *   dayKey      <kind>#<yyyy-mm-dd>    byDay: the analysis pull
     *   showcaseKey, typeAt <type>#<at>    byShowcase: one showcase's events, for the analysis
     *   expiresAt   TTL, from KEEP_DAYS */
    const events = new dynamodb.Table(this, "Events", {
      partitionKey: { name: "pk", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "sk", type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: "expiresAt",
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: prod },
      removalPolicy: prod ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
    });
    events.addGlobalSecondaryIndex({
      indexName: "byDay",
      partitionKey: { name: "dayKey", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "sk", type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });
    events.addGlobalSecondaryIndex({
      indexName: "byShowcase",
      partitionKey: { name: "showcaseKey", type: dynamodb.AttributeType.STRING },
      sortKey: { name: "typeAt", type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.INCLUDE,
      nonKeyAttributes: ["receivedAt"],
    });

    const configPrefix = `/showcase-studio/license/${props.environment}`;

    const fn = new lambda.Function(this, "LicenseFunction", {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: "license.handler",
      code: lambda.Code.fromAsset(path.join(here, "..", "lambda-license"), {
        exclude: ["*.test.mjs"],
      }),
      timeout: cdk.Duration.seconds(15),
      memorySize: 256,
      environment: {
        TABLE: table.tableName,
        EVENTS_TABLE: events.tableName,
        CONFIG_PREFIX: configPrefix,
      },
    });
    table.grantReadWriteData(fn);
    // Reads the newest snapshot for /export; deletes a subscriber's
    // template events. Never writes an event.
    events.grant(fn, "dynamodb:Query", "dynamodb:DeleteItem", "dynamodb:BatchWriteItem");
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["ssm:GetParameters"],
        resources: [`arn:aws:ssm:${this.region}:${this.account}:parameter${configPrefix}/*`],
      }),
    );

    const url = fn.addFunctionUrl({
      // Open: Stripe signs its webhooks, license keys and device ids are
      // checked in code, and /checkout only ever sends a buyer to Stripe.
      authType: lambda.FunctionUrlAuthType.NONE,
    });

    const telemetryFn = new lambda.Function(this, "TelemetryFunction", {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: "cdk/lambda-telemetry/telemetry.handler",
      code: lambda.Code.fromAsset(repoRoot, { exclude: TELEMETRY_ASSET_EXCLUDE }),
      timeout: cdk.Duration.seconds(15),
      memorySize: 256,
      environment: {
        EVENTS_TABLE: events.tableName,
        LICENSE_TABLE: table.tableName,
      },
    });
    events.grant(telemetryFn, "dynamodb:PutItem");
    // Only what "is this device's license active?" needs.
    table.grant(telemetryFn, "dynamodb:GetItem", "dynamodb:Query");
    const telemetryUrl = telemetryFn.addFunctionUrl({
      // Open, like the license URL: every event is checked in code, and a
      // device can only ever add events, never read them.
      authType: lambda.FunctionUrlAuthType.NONE,
    });

    // The analysis (docs/telemetry.md, section 6) reads through this role:
    // Query on the events table and its indexes, nothing else. Whoever
    // runs it assumes the role with their own AWS profile.
    const reader = new iam.Role(this, "TelemetryReader", {
      assumedBy: new iam.AccountRootPrincipal(),
      description: "Read-only access to telemetry events, for the monthly analysis",
    });
    reader.addToPolicy(
      new iam.PolicyStatement({
        actions: ["dynamodb:Query"],
        resources: [events.tableArn, `${events.tableArn}/index/*`],
      }),
    );

    new cdk.CfnOutput(this, "TelemetryApiUrl", {
      value: telemetryUrl.url,
      description: "The studio's telemetryUrl setting; it posts events to <this>telemetry",
    });
    new cdk.CfnOutput(this, "EventsTableName", { value: events.tableName });
    new cdk.CfnOutput(this, "TelemetryReaderRoleArn", { value: reader.roleArn });
    new cdk.CfnOutput(this, "LicenseApiUrl", { value: url.url });
    new cdk.CfnOutput(this, "CheckoutUrl", {
      value: cdk.Fn.join("", [url.url, "checkout"]),
      description: "A Buy button posts here (<form method=post>)",
    });
    new cdk.CfnOutput(this, "WebhookUrl", {
      value: cdk.Fn.join("", [url.url, "webhook"]),
      description: "Give this to Stripe as the webhook endpoint",
    });
    new cdk.CfnOutput(this, "ConfigPrefix", { value: configPrefix });
  }
}
