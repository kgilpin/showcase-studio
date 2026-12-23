/* Runs before every test file (vite.config.ts, test.setupFiles). No test
 * may reach a paid service: a test that builds a voice passes a stand-in
 * for Polly or ElevenLabs. This is the guard behind that: it takes away
 * this machine's AWS sign-in and ElevenLabs key, for the tests and every
 * command they start, so a test that forgets its stand-in fails instead
 * of spending the user's money. */
import os from "node:os";
import path from "node:path";

for (const name of [
  "AWS_PROFILE",
  "AWS_DEFAULT_PROFILE",
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_SESSION_TOKEN",
  "AWS_REGION",
  "AWS_DEFAULT_REGION",
  "AWS_CONTAINER_CREDENTIALS_FULL_URI",
  "AWS_CONTAINER_CREDENTIALS_RELATIVE_URI",
  "AWS_WEB_IDENTITY_TOKEN_FILE",
  "ELEVENLABS_API_KEY",
]) {
  delete process.env[name];
}
/* The aws command reads its profiles from these files: point both at one
 * that isn't there, so it has no profile to sign in with. */
const nowhere = path.join(os.tmpdir(), "showcase-studio-tests-no-aws-config");
process.env.AWS_CONFIG_FILE = nowhere;
process.env.AWS_SHARED_CREDENTIALS_FILE = nowhere;
/* No instance metadata either (an EC2 machine's own role). */
process.env.AWS_EC2_METADATA_DISABLED = "true";
/* No telemetry from tests: the policy (server/telemetry/outbox.mjs
 * telemetryPolicy) sends nothing on CI, as on GitHub's runners, so no
 * test writes this machine's real outbox. A test of telemetry passes its
 * own folder and policy. */
process.env.CI = "true";
