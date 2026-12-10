"use strict";
/** Fast release checks for syntax and local HTML references; no credentials are loaded. */
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const root = path.resolve(__dirname, "..");
const ignored = new Set([
  "node_modules",
  ".git",
  "vendor",
  "shared",
  "data",
  "screenshots",
]);
function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (ignored.has(entry.name)) return [];
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? files(file) : [file];
  });
}
const all = [
  "client",
  "server",
  "scripts",
  "tests",
  "appwrite-functions",
].flatMap((directory) => files(path.join(root, directory)));
const failures = [];
let scripts = 0,
  pages = 0;
for (const file of all) {
  if (/\.(?:js|cjs|mjs)$/.test(file)) {
    const result = spawnSync(process.execPath, ["--check", file], {
      encoding: "utf8",
    });
    if (result.status !== 0)
      failures.push(path.relative(root, file) + ": " + result.stderr.trim());
    scripts++;
  }
  if (!file.endsWith(".html")) continue;
  pages++;
  const html = fs.readFileSync(file, "utf8"),
    ids = new Set();
  for (const match of html.matchAll(/\bid="([^"]+)"/g)) {
    if (ids.has(match[1]))
      failures.push(path.relative(root, file) + ": duplicate ID " + match[1]);
    ids.add(match[1]);
  }
  for (const match of html.matchAll(
    /<(?:script|link|img)\b[^>]*\b(?:src|href)="([^"]+)"/g,
  )) {
    const ref = match[1].split(/[?#]/)[0];
    if (!ref || /^(?:https?:|data:|blob:|\/\/)/.test(ref)) continue;
    const target = ref.startsWith("/")
      ? path.join(root, "client", ref)
      : path.resolve(path.dirname(file), ref);
    if (!fs.existsSync(target))
      failures.push(
        path.relative(root, file) + ": missing local reference " + ref,
      );
  }
}
if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else
  console.log(
    `PASS: ${scripts} source files parse; ${pages} HTML pages have unique IDs and existing local assets.`,
  );
