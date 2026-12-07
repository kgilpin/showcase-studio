// Marks the current folder as trusted in Claude Code's ~/.claude.json, so
// `claude mcp list` checks the plugin's MCP server there. Claude Code skips
// that check in a folder nobody has trusted ("Not checked (folder not
// trusted; run `claude` here)"), and CI can't answer the trust question.
// CI only: desktop-build.yml runs it before `claude mcp list`.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const file = path.join(os.homedir(), ".claude.json");
let config = {};
try {
  config = JSON.parse(fs.readFileSync(file, "utf8"));
} catch {
  // No file yet: start one.
}
config.projects ??= {};
const folder = process.cwd();
// Windows paths are written both ways, and the shell's own spelling of the
// folder too, since any of them may be the key.
const keys = [folder, folder.replaceAll("\\", "/"), process.env.PWD].filter(Boolean);
for (const key of new Set(keys)) {
  config.projects[key] = { ...config.projects[key], hasTrustDialogAccepted: true };
}
fs.writeFileSync(file, JSON.stringify(config, null, 2));
console.log(`trusted ${folder} in ${file}`);
