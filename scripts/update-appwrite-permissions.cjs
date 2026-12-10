/**
 * One narrowly scoped migration for an existing LearnSim installation.
 * Default: offline plan only. --apply: read current table metadata, then at most
 * one update of that table's permissions. Never creates users, tables or rows.
 */
const fs = require("node:fs");
const path = require("node:path");

function withoutDirectCreate(permissions) {
  if (
    !Array.isArray(permissions) ||
    permissions.some((permission) => typeof permission !== "string")
  ) {
    throw new Error(
      "Table permissions were not returned in the expected format. No changes made.",
    );
  }
  return permissions.filter((permission) => !/^create\(/.test(permission));
}

async function migratePermissions(
  tables,
  databaseId,
  tableId = "classroom_activities",
  { privateLegacy = false } = {},
) {
  if (tableId !== "classroom_activities")
    throw new Error("This migration is limited to classroom_activities.");
  const current = await tables.getTable({ databaseId, tableId });
  const permissions = privateLegacy
    ? []
    : withoutDirectCreate(current.$permissions);
  const removed = current.$permissions.filter(
    (permission) => !permissions.includes(permission),
  );
  if (!removed.length && (!privateLegacy || current.rowSecurity === false))
    return { changed: false, removed: [], permissions };
  // Update only permissions. Existing name, row security, data and other rights remain unchanged.
  await tables.updateTable({
    databaseId,
    tableId,
    permissions,
    ...(privateLegacy ? { rowSecurity: false } : {}),
  });
  return { changed: true, removed, permissions };
}

async function main() {
  const args = process.argv.slice(2);
  if (
    args.some((arg) => !["--apply", "--help", "--private-legacy"].includes(arg))
  )
    throw new Error(
      "Use --apply, --private-legacy, or no flags for an offline plan.",
    );
  const config = JSON.parse(
    fs.readFileSync(path.join(__dirname, "../appwrite.config.json"), "utf8"),
  );
  const databaseId =
    process.env.APPWRITE_DATABASE_ID ||
    config.tablesDB?.[0]?.$id ||
    "learnsim_db";
  if (!args.includes("--apply") || args.includes("--help")) {
    console.log("Offline migration plan — no server has been contacted.");
    console.log("Target table: " + databaseId + "/classroom_activities");
    console.log(
      args.includes("--private-legacy")
        ? "Remove all client table permissions and disable row-level access on the legacy table. Server API-key access and existing data remain. Deploy Function read-share before this change."
        : 'Remove direct client create permissions (including create("any")). Keep existing read, update and delete permissions and row settings.',
    );
    console.log(
      "The deployed verify-activity Function will create validated activities and snapshots using its scoped server key.",
    );
    console.log("After deploying the updated Function and client, run:");
    console.log(
      "node --env-file=.env.local scripts/update-appwrite-permissions.cjs --apply" +
        (args.includes("--private-legacy") ? " --private-legacy" : ""),
    );
    console.log(
      "The configured server API key needs tables.read and tables.write for this one migration.",
    );
    return;
  }
  const apiKey = process.env.APPWRITE_API_KEY;
  if (!apiKey)
    throw new Error(
      "APPWRITE_API_KEY is not configured. Load your server environment file. No changes made.",
    );
  const endpoint = process.env.APPWRITE_ENDPOINT || config.endpoint;
  const projectId = process.env.APPWRITE_PROJECT_ID || config.projectId;
  if (!endpoint || !projectId)
    throw new Error("Appwrite endpoint and project must be configured.");
  const { Client, TablesDB } = require("node-appwrite");
  const tables = new TablesDB(
    new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey),
  );
  const result = await migratePermissions(
    tables,
    databaseId,
    "classroom_activities",
    { privateLegacy: args.includes("--private-legacy") },
  );
  console.log(
    result.changed
      ? "Updated classroom_activities permissions. All existing data was retained."
      : "No change needed: direct client create permissions are already absent.",
  );
  console.log("Removed: " + (result.removed.join(", ") || "none"));
  console.log(
    "Remaining permissions: " + (result.permissions.join(", ") || "none"),
  );
}

if (require.main === module)
  main().catch((error) => {
    // Do not print request objects or credentials from SDK errors.
    const status = Number(error?.code);
    console.error(
      Number.isInteger(status) && status >= 400
        ? `Appwrite returned HTTP ${status}. The migration did not complete; verify access in the console before retrying.`
        : error.message,
    );
    process.exitCode = 1;
  });

module.exports = { withoutDirectCreate, migratePermissions };
