const { test } = require("node:test");
const assert = require("node:assert/strict");
const { demoPlan, bootstrap } = require("../scripts/bootstrap-demo.cjs");
const {
  migratePermissions,
} = require("../scripts/update-appwrite-permissions.cjs");
const { boundedJson, safeProviderError } = require("../server/ai-provider");
const { createRuntime } = require("../server/runtime-factory");
const { MemoryStateStore } = require("../server/state-store");

test("Demo bootstrap rejects production destination and never resets an existing event budget", async () => {
  assert.throws(
    () =>
      demoPlan({
        APPWRITE_PROJECT_ID: "production",
        DEMO_APPWRITE_PROJECT_ID: "production",
      }),
    /different/,
  );
  const plan = demoPlan({ DEMO_APPWRITE_PROJECT_ID: "isolated-fixture" });
  const existing = JSON.stringify({
    quota: { event: 42 },
    marker: "keep-current-event",
  });
  const calls = [];
  const tables = {
    get: async () => ({}),
    getTable: async () => ({ $permissions: [], rowSecurity: true }),
    getColumn: async () => ({ status: "available" }),
    getRow: async () => ({ $permissions: [], payloadJson: existing }),
    createTransaction: async () => ({ $id: "fixture-transaction" }),
    updateRow: async (args) => {
      calls.push(args);
      assert.equal(args.data.payloadJson, existing);
      assert.equal(args.transactionId, "fixture-transaction");
    },
    updateTransaction: async (args) => {
      assert.deepEqual(args, {
        transactionId: "fixture-transaction",
        rollback: true,
      });
    },
  };
  const result = await bootstrap(tables, plan, { pause: async () => {} });
  assert.equal(result.existingStatePreserved, true);
  assert.equal(
    calls.length,
    1,
    "only a rolled-back no-op compatibility update occurs",
  );
  await assert.rejects(
    bootstrap(
      {
        ...tables,
        getTable: async () => ({
          $permissions: ['read("any")'],
          rowSecurity: true,
        }),
      },
      plan,
    ),
    /not private/,
  );
});

test("Explicit legacy privacy migration closes table and row client access without deleting data", async () => {
  let change;
  const result = await migratePermissions(
    {
      getTable: async () => ({
        $permissions: ['read("any")', 'create("any")'],
        rowSecurity: true,
      }),
      updateTable: async (args) => {
        change = args;
      },
    },
    "fixture",
    "classroom_activities",
    { privateLegacy: true },
  );
  assert.equal(result.changed, true);
  assert.deepEqual(change, {
    databaseId: "fixture",
    tableId: "classroom_activities",
    permissions: [],
    rowSecurity: false,
  });
});

test("Provider response bytes are bounded and arbitrary upstream secret text is never returned", async () => {
  assert.deepEqual(await boundedJson(new Response('{"ok":true}')), {
    ok: true,
  });
  await assert.rejects(
    boundedJson(new Response("x".repeat(100)), 50),
    /exceeds/,
  );
  for (const error of [
    new Error("Authorization: Bearer PRIVATE_FIXTURE_SECRET"),
    new Error("AI provider returned HTTP 503. PRIVATE_FIXTURE_SECRET"),
    Object.assign(new Error("PRIVATE_FIXTURE_SECRET"), { status: 401 }),
  ]) {
    assert.equal(
      safeProviderError(error).includes("PRIVATE_FIXTURE_SECRET"),
      false,
    );
  }
});

test("Per-IP budget cannot be expanded by signing into another demo run", async () => {
  const rt = createRuntime({
    store: new MemoryStateStore(),
    env: {
      LEARNSIM_DEMO_ENABLED: "true",
      LEARNSIM_AI_CALLS_PER_IP: "2",
      LEARNSIM_AI_CALLS_PER_EVENT: "20",
    },
    aiConfigured: false,
  });
  const credentials = { username: "judge", password: "LearnSim-Judge-2026!" };
  const a = (await rt.broker.login(credentials, "same-address")).principal;
  const b = (await rt.broker.login(credentials, "same-address")).principal;
  await rt.budget.reserve(a, "same-address");
  await assert.rejects(
    rt.budget.reserve(b, "same-address"),
    (error) =>
      error.code === "AI_BUDGET_EXHAUSTED" &&
      error.quota.ipCallsRemaining === 0,
  );
  const different = (await rt.broker.login(credentials, "other-address"))
    .principal;
  assert.ok((await rt.budget.reserve(different, "other-address")).id);
});

test("Cloud runtime fails closed without an isolated configured transactional project", () => {
  assert.throws(
    () =>
      createRuntime({
        appwrite: true,
        env: {
          LEARNSIM_DEMO_ENABLED: "true",
          APPWRITE_PROJECT_ID: "production",
          DEMO_APPWRITE_PROJECT_ID: "production",
        },
      }),
    /separate/,
  );
  assert.throws(
    () =>
      createRuntime({
        appwrite: true,
        env: {
          LEARNSIM_DEMO_ENABLED: "true",
          DEMO_APPWRITE_PROJECT_ID: "fixture",
        },
      }),
    /private runtime/,
  );
  assert.throws(
    () =>
      createRuntime({
        appwrite: true,
        env: {
          LEARNSIM_DEMO_ENABLED: "true",
          DEMO_APPWRITE_PROJECT_ID: "fixture",
          DEMO_APPWRITE_DATABASE_ID: "fixture",
          DEMO_APPWRITE_STATE_TABLE_ID: "private_runtime",
        },
        tables: {},
      }),
    /transactional/,
  );
});
