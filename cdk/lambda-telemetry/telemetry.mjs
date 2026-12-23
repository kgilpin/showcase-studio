/* The telemetry Lambda behind its own Function URL: POST /telemetry.
 * telemetry-core.mjs holds the rules; this file routes the request and
 * wires in the tables (telemetry-store.mjs). */
import { receive } from "./telemetry-core.mjs";
import { createTelemetryStore } from "./telemetry-store.mjs";

const store = createTelemetryStore({
  eventsTable: process.env.EVENTS_TABLE,
  licenseTable: process.env.LICENSE_TABLE,
});

const respond = (statusCode, body) => ({
  statusCode,
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});

export const handler = async (event) => {
  const route = `${event.requestContext?.http?.method} ${event.rawPath}`;
  if (route !== "POST /telemetry") return respond(404, { error: `no route for ${route}` });
  let payload;
  try {
    const raw = event.isBase64Encoded
      ? Buffer.from(event.body ?? "", "base64").toString("utf8")
      : (event.body ?? "");
    payload = JSON.parse(raw);
  } catch {
    return respond(400, { error: "body must be JSON" });
  }
  try {
    return respond(...(await receive(payload, { store, now: Date.now() })));
  } catch (error) {
    console.error(route, error);
    return respond(500, { error: "something went wrong" });
  }
};
