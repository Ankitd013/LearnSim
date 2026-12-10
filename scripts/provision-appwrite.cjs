/**
 * Full initial Appwrite provisioning and deployment for LearnSim.
 * For an existing installation use docs/BACKEND_UPGRADE.md and the narrow permissions migration.
 * Uses APPWRITE_ENDPOINT, APPWRITE_PROJECT_ID, APPWRITE_API_KEY from environment (.env.local).
 */
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  Client,
  TablesDB,
  Functions,
  Sites,
  Proxy,
  ID,
  Permission,
  Role,
  Runtime,
  Framework,
  BuildRuntime,
  Adapter,
} = require("node-appwrite");
const { InputFile } = require("node-appwrite/file");

const ENDPOINT = process.env.APPWRITE_ENDPOINT || "https://api.clawiz.com/v1";
const PROJECT_ID = process.env.APPWRITE_PROJECT_ID || "learnsim";
const API_KEY = process.env.APPWRITE_API_KEY;
const DATABASE_ID = process.env.APPWRITE_DATABASE_ID || "learnsim_db";
const FUNCTION_ID =
  process.env.APPWRITE_VERIFY_FUNCTION_ID || "verify-activity";
const SITE_ID = process.env.APPWRITE_SITE_ID || "learnsim-app";

if (!API_KEY) {
  console.error("Missing APPWRITE_API_KEY in environment.");
  process.exit(1);
}

const client = new Client()
  .setEndpoint(ENDPOINT)
  .setProject(PROJECT_ID)
  .setKey(API_KEY);
const tablesDB = new TablesDB(client);
const functions = new Functions(client);
const sites = new Sites(client);
const proxy = new Proxy(client);

async function ignoreConflict(fn) {
  try {
    return await fn();
  } catch (err) {
    if (err.code === 409) return null;
    throw err;
  }
}

async function ensureDatabase() {
  await ignoreConflict(() =>
    tablesDB.create({ databaseId: DATABASE_ID, name: "LearnSim Database" }),
  );
  console.log("✓ Database ready:", DATABASE_ID);

  await ignoreConflict(() =>
    tablesDB.createTable({
      databaseId: DATABASE_ID,
      tableId: "user_progress",
      name: "User Progress",
      permissions: [Permission.create(Role.users())],
      rowSecurity: true,
    }),
  );
  await ignoreConflict(() =>
    tablesDB.createStringColumn({
      databaseId: DATABASE_ID,
      tableId: "user_progress",
      key: "userId",
      size: 64,
      required: true,
    }),
  );
  await ignoreConflict(() =>
    tablesDB.createStringColumn({
      databaseId: DATABASE_ID,
      tableId: "user_progress",
      key: "email",
      size: 255,
      required: false,
    }),
  );
  await ignoreConflict(() =>
    tablesDB.createStringColumn({
      databaseId: DATABASE_ID,
      tableId: "user_progress",
      key: "displayName",
      size: 120,
      required: false,
    }),
  );
  await ignoreConflict(() =>
    tablesDB.createStringColumn({
      databaseId: DATABASE_ID,
      tableId: "user_progress",
      key: "progressJson",
      size: 65000,
      required: false,
    }),
  );
  await ignoreConflict(() =>
    tablesDB.createStringColumn({
      databaseId: DATABASE_ID,
      tableId: "user_progress",
      key: "preferencesJson",
      size: 4000,
      required: false,
    }),
  );
  console.log("✓ Table ready: user_progress");

  await ignoreConflict(() =>
    tablesDB.createTable({
      databaseId: DATABASE_ID,
      tableId: "classroom_activities",
      name: "Classroom Activities & Snapshots",
      permissions: [Permission.read(Role.any())],
      rowSecurity: false,
    }),
  );
  await ignoreConflict(() =>
    tablesDB.createStringColumn({
      databaseId: DATABASE_ID,
      tableId: "classroom_activities",
      key: "shareId",
      size: 64,
      required: true,
    }),
  );
  await ignoreConflict(() =>
    tablesDB.createStringColumn({
      databaseId: DATABASE_ID,
      tableId: "classroom_activities",
      key: "kind",
      size: 24,
      required: true,
    }),
  );
  await ignoreConflict(() =>
    tablesDB.createStringColumn({
      databaseId: DATABASE_ID,
      tableId: "classroom_activities",
      key: "conceptId",
      size: 32,
      required: true,
    }),
  );
  await ignoreConflict(() =>
    tablesDB.createStringColumn({
      databaseId: DATABASE_ID,
      tableId: "classroom_activities",
      key: "title",
      size: 120,
      required: true,
    }),
  );
  await ignoreConflict(() =>
    tablesDB.createStringColumn({
      databaseId: DATABASE_ID,
      tableId: "classroom_activities",
      key: "payloadJson",
      size: 32000,
      required: true,
    }),
  );
  console.log("✓ Table ready: classroom_activities");

  await ignoreConflict(() =>
    tablesDB.createTable({
      databaseId: DATABASE_ID,
      tableId: "verification_logs",
      name: "Verification Audit Logs",
      permissions: [],
      rowSecurity: false,
    }),
  );
  await ignoreConflict(() =>
    tablesDB.createStringColumn({
      databaseId: DATABASE_ID,
      tableId: "verification_logs",
      key: "tenantId",
      size: 64,
      required: true,
    }),
  );
  await ignoreConflict(() =>
    tablesDB.createStringColumn({
      databaseId: DATABASE_ID,
      tableId: "verification_logs",
      key: "type",
      size: 24,
      required: true,
    }),
  );
  await ignoreConflict(() =>
    tablesDB.createStringColumn({
      databaseId: DATABASE_ID,
      tableId: "verification_logs",
      key: "conceptId",
      size: 32,
      required: true,
    }),
  );
  await ignoreConflict(() =>
    tablesDB.createStringColumn({
      databaseId: DATABASE_ID,
      tableId: "verification_logs",
      key: "questionId",
      size: 32,
      required: false,
    }),
  );
  await ignoreConflict(() =>
    tablesDB.createBooleanColumn({
      databaseId: DATABASE_ID,
      tableId: "verification_logs",
      key: "correct",
      required: true,
    }),
  );
  await ignoreConflict(() =>
    tablesDB.createStringColumn({
      databaseId: DATABASE_ID,
      tableId: "verification_logs",
      key: "verifiedAt",
      size: 40,
      required: true,
    }),
  );
  console.log("✓ Table ready: verification_logs");
}

function makeTarGz(sourceDir, archivePath, excludeDirs = []) {
  const args = ["-czf", archivePath];
  excludeDirs.forEach((d) => args.push("--exclude", d));
  args.push("-C", sourceDir, ".");
  execFileSync("tar", args, { stdio: "inherit" });
}

async function waitForDeployment(type, resourceId, deploymentId) {
  for (let i = 0; i < 60; i++) {
    const dep =
      type === "function"
        ? await functions.getDeployment({
            functionId: resourceId,
            deploymentId,
          })
        : await sites.getDeployment({ siteId: resourceId, deploymentId });
    if (dep.status === "ready") return dep;
    if (dep.status === "failed") {
      throw new Error(
        `${type} deployment failed: ${dep.buildLogs || "unknown build error"}`,
      );
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  throw new Error(`Timed out waiting for ${type} deployment ${deploymentId}`);
}

async function deployFunction(tmpDir) {
  await ignoreConflict(() =>
    functions.create({
      functionId: FUNCTION_ID,
      name: "Verify Simulation Prediction & Quiz",
      runtime: Runtime.Node22,
      execute: [Role.any()],
      timeout: 75,
      scopes: [
        "users.read",
        "users.write",
        "tables.read",
        "rows.read",
        "rows.write",
      ],
      enabled: true,
      logging: true,
      entrypoint: "src/main.js",
      commands: "npm install",
    }),
  );

  await functions.update({
    functionId: FUNCTION_ID,
    name: "LearnSim verified lessons",
    timeout: 75,
    scopes: [
      "users.read",
      "users.write",
      "tables.read",
      "rows.read",
      "rows.write",
    ],
  });

  const existingVars = await functions.listVariables({
    functionId: FUNCTION_ID,
  });
  const setVar = async (key, value, secret = false) => {
    const found = existingVars.variables.find((v) => v.key === key);
    if (found) {
      await functions.updateVariable({
        functionId: FUNCTION_ID,
        variableId: found.$id,
        key,
        value,
        secret,
      });
    } else {
      await functions.createVariable({
        functionId: FUNCTION_ID,
        variableId: ID.unique(),
        key,
        value,
        secret,
      });
    }
  };
  await setVar("APPWRITE_DATABASE_ID", DATABASE_ID, false);
  // Runtime uses the scoped ephemeral key; do not copy the broad provisioning key.
  for (const key of [
    "LLM_BASE_URL",
    "LLM_MODEL",
    "LLM_RESPONSE_FORMAT",
    "GEMINI_MODEL",
  ]) {
    if (process.env[key]) await setVar(key, process.env[key], false);
  }
  for (const key of ["LLM_API_KEY", "GEMINI_API_KEY"]) {
    if (process.env[key]) await setVar(key, process.env[key], true);
  }

  const fnDir = path.resolve(
    __dirname,
    "../appwrite-functions/verify-activity",
  );
  const fnArchive = path.join(tmpDir, "verify-activity.tar.gz");
  makeTarGz(fnDir, fnArchive, ["node_modules", ".git"]);

  const dep = await functions.createDeployment({
    functionId: FUNCTION_ID,
    code: InputFile.fromPath(fnArchive, "verify-activity.tar.gz"),
    activate: true,
    entrypoint: "src/main.js",
    commands: "npm install",
  });
  await waitForDeployment("function", FUNCTION_ID, dep.$id);
  console.log("✓ Function deployed & active:", FUNCTION_ID);

  const exec = await functions.createExecution({
    functionId: FUNCTION_ID,
    body: JSON.stringify({ action: "capabilities" }),
    async: false,
  });
  console.log("✓ Function capability check status:", exec.responseStatusCode);
}

async function deploySite(tmpDir) {
  await ignoreConflict(() =>
    sites.create({
      siteId: SITE_ID,
      name: "LearnSim Physics Lab",
      framework: Framework.Other,
      buildRuntime: BuildRuntime.Node22,
      enabled: true,
      logging: true,
      outputDirectory: "./",
      adapter: Adapter.Static,
      fallbackFile: "index.html",
    }),
  );

  const clientDir = path.resolve(__dirname, "../client");
  const siteArchive = path.join(tmpDir, "learnsim-site.tar.gz");
  makeTarGz(clientDir, siteArchive, ["tailwind-input.css"]);

  const dep = await sites.createDeployment({
    siteId: SITE_ID,
    code: InputFile.fromPath(siteArchive, "learnsim-site.tar.gz"),
    outputDirectory: "./",
    activate: true,
  });
  await waitForDeployment("site", SITE_ID, dep.$id);
  console.log("✓ Site deployed & active:", SITE_ID);

  const rules = await proxy.listRules();
  const siteUrls = rules.rules
    .filter(
      (r) =>
        r.deploymentResourceId === SITE_ID ||
        r.resourceId === SITE_ID ||
        r.type === "deployment",
    )
    .map((r) => "https://" + r.domain);
  console.log("✓ Hosted Appwrite Site URLs:", siteUrls);
}

(async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "learnsim-aw-"));
  try {
    execFileSync(
      process.execPath,
      [path.resolve(__dirname, "build-function.cjs")],
      { stdio: "inherit" },
    );
    await ensureDatabase();
    await deployFunction(tmpDir);
    await deploySite(tmpDir);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
})().catch((err) => {
  console.error(
    "Provisioning failed:",
    err.code
      ? "HTTP " + err.code
      : "Check Appwrite configuration and deployment logs.",
  );
  process.exitCode = 1;
});
