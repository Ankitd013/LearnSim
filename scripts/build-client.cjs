"use strict";
/**
 * Builds and verifies minified browser bundles in client/dist/ from the modular client sources.
 * Keeps individual source modules untouched for Node, Express, and Appwrite Function parity.
 */
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const esbuild = require("esbuild");

const ROOT = path.resolve(__dirname, "..");
const CLIENT = path.join(ROOT, "client");
const DIST = path.join(CLIENT, "dist");

const BUNDLES = {
  student: {
    css: ["vendor/tailwind.css", "style.css", "student-focus.css"],
    js: [
      "backend-config.js",
      "workspace-auth.js",
      "workspace-transport.js",
      "workspace-utils.js",
      "confirm-dialog.js",
      "js/physics/projectile.js",
      "js/physics/forces.js",
      "js/physics/pendulum.js",
      "js/physics/circuits.js",
      "js/physics/waves.js",
      "js/physics/collisions.js",
      "js/physics/extended.js",
      "js/model-registry.js",
      "js/request-audit.js",
      "js/assignment-validator.js",
      "js/curriculum-extended.js",
      "js/curriculum.js",
      "js/product-profile.js",
      "js/learning/experiment-state.js",
      "js/learning/measurements.js",
      "js/learning/lesson-evidence.js",
      "js/learning/setups.js",
      "js/learning/exploration-lessons.js",
      "js/curriculum-focused.js",
      "js/teacher-generator.js",
      "js/canvas-extended.js",
      "js/canvasRenderer.js",
      "js/chartRenderer.js",
      "js/app.js",
    ],
  },
  teacher: {
    css: ["style.css", "teacher-studio.css"],
    js: [
      "backend-config.js",
      "workspace-auth.js",
      "workspace-transport.js",
      "workspace-utils.js",
      "js/physics/projectile.js",
      "js/physics/forces.js",
      "js/physics/pendulum.js",
      "js/physics/circuits.js",
      "js/physics/waves.js",
      "js/physics/collisions.js",
      "js/physics/extended.js",
      "js/model-registry.js",
      "js/product-profile.js",
      "js/learning/measurements.js",
      "js/request-audit.js",
      "js/assignment-validator.js",
      "js/teacher-generator.js",
      "js/canvas-extended.js",
      "js/canvasRenderer.js",
      "js/teacher-view.js",
      "js/teacher-access.js",
      "js/teacher-preview.js",
      "js/teacher-page.js",
    ],
  },
  share: {
    css: ["vendor/tailwind.css", "style.css"],
    js: [
      "backend-config.js",
      "workspace-utils.js",
      "js/physics/projectile.js",
      "js/physics/forces.js",
      "js/physics/pendulum.js",
      "js/physics/circuits.js",
      "js/physics/waves.js",
      "js/physics/collisions.js",
      "js/physics/extended.js",
      "js/model-registry.js",
      "js/request-audit.js",
      "js/assignment-validator.js",
      "js/share-page.js",
    ],
  },
};

const APPWRITE_SDK_SOURCE = "vendor/appwrite/appwrite-14.0.1.js";

function sha256(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

function concatSources(relPaths, separator = "\n") {
  return relPaths
    .map((rel) => fs.readFileSync(path.join(CLIENT, rel), "utf8"))
    .join(separator);
}

async function minifyAsset(code, loader) {
  const result = await esbuild.transform(code, {
    minify: true,
    loader,
    target: "es2022",
    legalComments: "none",
  });
  return result.code;
}

async function generateOutputs() {
  const outputs = {};
  for (const [name, entry] of Object.entries(BUNDLES)) {
    const cssRaw = concatSources(entry.css, "\n");
    const jsRaw = concatSources(entry.js, ";\n");
    outputs[`${name}.min.css`] = await minifyAsset(cssRaw, "css");
    outputs[`${name}.min.js`] = await minifyAsset(jsRaw, "js");
  }
  const sdkRaw = fs.readFileSync(
    path.join(CLIENT, APPWRITE_SDK_SOURCE),
    "utf8",
  );
  outputs["appwrite.min.js"] = await minifyAsset(sdkRaw, "js");
  return outputs;
}

const INLINE_CSS_TARGETS = [
  {
    html: "teacher.html",
    elementId: "teacherBundleCss",
    css: "teacher.min.css",
  },
  { html: "share.html", elementId: "shareBundleCss", css: "share.min.css" },
];

function syncInlineCss(html, elementId, cssCode) {
  const escapedId = elementId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(
    `(<style\\s+id="${escapedId}">)[\\s\\S]*?(</style>)`,
  );
  if (!pattern.test(html)) {
    throw new Error(`Missing <style id="${elementId}"> placeholder.`);
  }
  return html.replace(
    pattern,
    () => `<style id="${elementId}">${cssCode}</style>`,
  );
}

async function run({ check = false } = {}) {
  const outputs = await generateOutputs();
  const manifest = Object.fromEntries(
    Object.entries(outputs)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, code]) => [
        name,
        { bytes: Buffer.byteLength(code, "utf8"), sha256: sha256(code) },
      ]),
  );

  if (check) {
    const manifestPath = path.join(DIST, "manifest.json");
    if (!fs.existsSync(manifestPath))
      throw new Error(
        "Missing client/dist/manifest.json. Run npm run build:client.",
      );
    const currentManifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    for (const [name, code] of Object.entries(outputs)) {
      const target = path.join(DIST, name);
      if (!fs.existsSync(target))
        throw new Error(
          `Missing bundle client/dist/${name}. Run npm run build:client.`,
        );
      const actual = fs.readFileSync(target, "utf8");
      if (sha256(actual) !== manifest[name].sha256)
        throw new Error(
          `Stale bundle client/dist/${name}. Run npm run build:client.`,
        );
    }
    for (const item of INLINE_CSS_TARGETS) {
      const htmlPath = path.join(CLIENT, item.html);
      const html = fs.readFileSync(htmlPath, "utf8");
      const expected = syncInlineCss(html, item.elementId, outputs[item.css]);
      if (sha256(html) !== sha256(expected))
        throw new Error(
          `Stale inline CSS in client/${item.html}. Run npm run build:client.`,
        );
    }
    if (
      sha256(JSON.stringify(currentManifest, null, 2) + "\n") !==
      sha256(JSON.stringify(manifest, null, 2) + "\n")
    )
      throw new Error(
        "Stale client/dist/manifest.json. Run npm run build:client.",
      );
    console.log(
      `Verified ${Object.keys(outputs).length} client bundles in client/dist/.`,
    );
    return;
  }

  fs.mkdirSync(DIST, { recursive: true });
  for (const [name, code] of Object.entries(outputs)) {
    fs.writeFileSync(path.join(DIST, name), code, "utf8");
  }
  for (const item of INLINE_CSS_TARGETS) {
    const htmlPath = path.join(CLIENT, item.html);
    const html = fs.readFileSync(htmlPath, "utf8");
    fs.writeFileSync(
      htmlPath,
      syncInlineCss(html, item.elementId, outputs[item.css]),
      "utf8",
    );
  }
  fs.writeFileSync(
    path.join(DIST, "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
    "utf8",
  );
  console.log("Built client/dist/:", manifest);
}

run({ check: process.argv.includes("--check") }).catch((err) => {
  console.error(err.message);
  process.exit(1);
});
