/** Offline by default. Creates private runtime storage ONLY in an explicitly
 * confirmed, separate demo project. Does not create users or teacher accounts. */
const { emptyState } = require("../server/state-store");

function demoPlan(env = process.env) {
  const projectId = env.DEMO_APPWRITE_PROJECT_ID || "";
  if (projectId && projectId === (env.APPWRITE_PROJECT_ID || "learnsim"))
    throw new Error(
      "The demo project must be different from the production project.",
    );
  return {
    endpoint: env.DEMO_APPWRITE_ENDPOINT || "",
    projectId,
    databaseId: env.DEMO_APPWRITE_DATABASE_ID || "learnsim_demo",
    tableId: env.DEMO_APPWRITE_STATE_TABLE_ID || "private_runtime",
    rowId: "runtime_state",
    permissions: [],
    rowSecurity: true,
    publicAccountCreated: false,
    publicCredentials: "judge / LearnSim-Judge-2026!",
    requiresTransactionCompatibilityCheck: true,
  };
}

async function bootstrap(
  tables,
  plan,
  { pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = {},
) {
  const existsOrCreate = async (read, create) => {
    try {
      return await read();
    } catch (error) {
      if (Number(error.code) !== 404) throw error;
      return create();
    }
  };
  await existsOrCreate(
    () => tables.get({ databaseId: plan.databaseId }),
    () =>
      tables.create({
        databaseId: plan.databaseId,
        name: "LearnSim isolated demo",
      }),
  );
  const table = await existsOrCreate(
    () =>
      tables.getTable({ databaseId: plan.databaseId, tableId: plan.tableId }),
    () =>
      tables.createTable({
        databaseId: plan.databaseId,
        tableId: plan.tableId,
        name: "Private demo runtime",
        permissions: [],
        rowSecurity: true,
      }),
  );
  // Existing public tables must be reviewed, never silently reused or overwritten.
  if (table.$permissions?.length || table.rowSecurity === false)
    throw new Error(
      "The target table is not private. Review its settings before retrying.",
    );
  const columnArgs = {
    databaseId: plan.databaseId,
    tableId: plan.tableId,
    key: "payloadJson",
  };
  await existsOrCreate(
    () => tables.getColumn(columnArgs),
    () =>
      tables.createStringColumn({
        ...columnArgs,
        size: 1000000,
        required: true,
      }),
  );
  let ready = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    const column = await tables.getColumn(columnArgs);
    if (column.status === "available") {
      ready = true;
      break;
    }
    if (column.status === "failed")
      throw new Error(
        "The private payload column could not be created. Inspect its status in Appwrite.",
      );
    await pause(1000);
  }
  if (!ready)
    throw new Error(
      "The payload column is still provisioning. Retry after it becomes available.",
    );
  const rowArgs = {
    databaseId: plan.databaseId,
    tableId: plan.tableId,
    rowId: plan.rowId,
  };
  const row = await existsOrCreate(
    () => tables.getRow(rowArgs),
    () =>
      tables.createRow({
        ...rowArgs,
        data: { payloadJson: JSON.stringify(emptyState()) },
        permissions: [],
      }),
  );
  if (row.$permissions?.length)
    throw new Error(
      "The existing runtime row has client permissions. Review it before enabling demo access.",
    );
  // Roll back a no-op update to prove these installed SDK/server APIs are accepted.
  // It does not spend/reset counters or modify an existing event state.
  const transaction = await tables.createTransaction({ ttl: 60 });
  try {
    const within = await tables.getRow({
      ...rowArgs,
      transactionId: transaction.$id,
    });
    await tables.updateRow({
      ...rowArgs,
      transactionId: transaction.$id,
      data: { payloadJson: within.payloadJson },
    });
  } finally {
    await tables.updateTransaction({
      transactionId: transaction.$id,
      rollback: true,
    });
  }
  return {
    success: true,
    transactionsAccepted: true,
    existingStatePreserved: true,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const plan = demoPlan();
  if (!args.includes("--apply")) {
    console.log(
      JSON.stringify(
        {
          mode: "offline-plan",
          ...plan,
          actions: [
            "Create missing dedicated demo database/table/column/initial row",
            "Keep table and row client permissions empty",
            "Preserve existing runtime state",
            "Check transaction API acceptance with rolled-back no-op update",
          ],
          next: "Set DEMO_APPWRITE_* server variables; then run --apply --confirm-demo-project=<exact separate project ID> only after reviewing the destination.",
        },
        null,
        2,
      ),
    );
    return;
  }
  const confirm = args
    .find((arg) => arg.startsWith("--confirm-demo-project="))
    ?.split("=")
    .slice(1)
    .join("=");
  if (
    !plan.projectId ||
    confirm !== plan.projectId ||
    !plan.endpoint ||
    !process.env.DEMO_APPWRITE_API_KEY
  )
    throw new Error(
      "Apply requires explicit DEMO_APPWRITE_ENDPOINT, PROJECT_ID, API_KEY and matching --confirm-demo-project. No changes made.",
    );
  const { Client, TablesDB } = require("node-appwrite");
  const tables = new TablesDB(
    new Client()
      .setEndpoint(plan.endpoint)
      .setProject(plan.projectId)
      .setKey(process.env.DEMO_APPWRITE_API_KEY),
  );
  const result = await bootstrap(tables, plan);
  console.log(JSON.stringify(result));
  console.log(
    "After isolated integration checks, set LEARNSIM_APPWRITE_TRANSACTIONS_CONFIRMED=true and explicitly enable the demo. No real teacher account was created.",
  );
}

if (require.main === module)
  main().catch((error) => {
    console.error(
      Number(error?.code) >= 400
        ? "Appwrite bootstrap failed. Inspect the selected demo project; credentials and upstream response details were withheld."
        : error.message,
    );
    process.exitCode = 1;
  });
module.exports = { demoPlan, bootstrap };
