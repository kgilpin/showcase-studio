/* Template telemetry, prototype: a local SQLite file standing in for the
 * Telemetry table in DynamoDB (docs/telemetry.md). The two tables hold
 * the same records the service would: nothing here names the showcase
 * or the person, only the device hash and showcaseKey.
 *
 *   snapshots   one per full-quality export (hypothetical = 1 for "if
 *               exported now", which the real service never stores)
 *   prompts     one per prompt, with the snapshot it was sent with
 *
 * node:sqlite is built into Node 22; it prints an "experimental"
 * warning, which is harmless here. */
import { DatabaseSync } from "node:sqlite";

export function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE IF NOT EXISTS snapshots (
      device TEXT NOT NULL,
      showcase_key TEXT NOT NULL,
      at TEXT NOT NULL,
      kind TEXT NOT NULL,
      hypothetical INTEGER NOT NULL DEFAULT 0,
      template TEXT NOT NULL,
      template_version TEXT,
      app_version TEXT,
      plugin_version TEXT,
      data TEXT NOT NULL,
      PRIMARY KEY (device, showcase_key, at)
    );
    CREATE TABLE IF NOT EXISTS prompts (
      id TEXT PRIMARY KEY,
      device TEXT NOT NULL,
      showcase_key TEXT NOT NULL,
      at TEXT NOT NULL,
      session TEXT NOT NULL,
      template TEXT NOT NULL,
      text TEXT NOT NULL,
      redactions INTEGER NOT NULL,
      tools TEXT NOT NULL,
      sent_with TEXT
    );
    CREATE INDEX IF NOT EXISTS snapshots_by_template ON snapshots (template, at);
    CREATE INDEX IF NOT EXISTS prompts_by_template ON prompts (template, at);
  `);
  return db;
}
