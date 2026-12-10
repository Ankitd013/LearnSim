/** Build one dependency closure for both server and Function execution. */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const root = path.resolve(__dirname, "..");
const destination = path.join(
  root,
  "appwrite-functions/verify-activity/shared",
);
const checking = process.argv.includes("--check");
const sources = new Set();
const seed = [
  "server/gemini-teacher.js",
  "server/assignment-service.js",
  "server/answer-service.js",
  "server/runtime-factory.js",
  "server/release-version.js",
  "client/js/model-registry.js",
  "client/js/request-audit.js",
  "client/js/assignment-validator.js",
  "client/js/teacher-generator.js",
  "client/js/curriculum.js",
  "client/js/curriculum-extended.js",
  "client/js/curriculum-focused.js",
  "client/js/product-profile.js",
];
function collect(relative) {
  const normalized = relative.split(path.sep).join("/");
  if (normalized === "package.json") return; // A small runtime-only package descriptor is generated below.
  if (sources.has(normalized)) return;
  const absolute = path.resolve(root, normalized);
  if (!absolute.startsWith(root + path.sep) || !fs.existsSync(absolute))
    throw new Error("Missing or unsafe shared dependency: " + normalized);
  sources.add(normalized);
  const content = fs.readFileSync(absolute, "utf8");
  for (const match of content.matchAll(/require\(['"]([^'"]+)['"]\)/g)) {
    if (!match[1].startsWith(".")) continue;
    let dep = path.resolve(path.dirname(absolute), match[1]);
    if (!path.extname(dep)) dep += ".js";
    collect(path.relative(root, dep));
  }
}
seed.forEach(collect);
const digest = (bytes) =>
  crypto.createHash("sha256").update(bytes).digest("hex");
const manifest = {};
for (const relative of [...sources].sort()) {
  const bytes = fs.readFileSync(path.join(root, relative));
  const target = path.join(destination, relative);
  if (checking) {
    if (
      !fs.existsSync(target) ||
      digest(fs.readFileSync(target)) !== digest(bytes)
    )
      throw new Error(
        "Stale Function module: " + relative + ". Run npm run build:function.",
      );
  } else {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
  }
  manifest[relative] = digest(bytes);
}
const descriptor = {
  private: true,
  type: "commonjs",
  version: require("../package.json").version,
};
const manifestPath = path.join(destination, "manifest.json");
if (checking) {
  if (
    JSON.stringify(JSON.parse(fs.readFileSync(manifestPath))) !==
    JSON.stringify(manifest)
  )
    throw new Error("Function dependency manifest is stale.");
  if (
    JSON.stringify(
      JSON.parse(fs.readFileSync(path.join(destination, "package.json"))),
    ) !== JSON.stringify(descriptor)
  )
    throw new Error("Function release descriptor is stale.");
} else {
  if (fs.existsSync(manifestPath)) {
    const previous = JSON.parse(fs.readFileSync(manifestPath));
    for (const stale of Object.keys(previous).filter(
      (key) => !sources.has(key),
    )) {
      const target = path.resolve(destination, stale);
      if (target.startsWith(destination + path.sep))
        fs.rmSync(target, { force: true });
    }
  }
  fs.writeFileSync(
    path.join(destination, "package.json"),
    JSON.stringify(descriptor, null, 2) + "\n",
  );
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
}
console.log(
  (checking ? "Verified" : "Bundled") +
    " " +
    sources.size +
    " shared modules for Appwrite.",
);
