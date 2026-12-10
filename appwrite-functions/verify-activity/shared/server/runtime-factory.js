"use strict";
const path = require("node:path");
const { FileStateStore, AppwriteStateStore } = require("./state-store");
const { DemoBroker } = require("./demo-broker");
const { BudgetService } = require("./budget-service");
const { LessonService } = require("./lesson-service");
const { GenerationService } = require("./generation-service");
const { hasAIConfiguration } = require("./ai-provider");
const { ServiceError } = require("./service-errors");

function createRuntime({
  env = process.env,
  store,
  appwrite = false,
  tables,
  callModel,
  generate,
  aiConfigured = hasAIConfiguration(env),
} = {}) {
  const enabled = env.LEARNSIM_DEMO_ENABLED === "true";
  const demoAIEnabled = env.LEARNSIM_DEMO_AI_ENABLED === "true";
  if (!store && appwrite) {
    const prefix = enabled ? "DEMO_" : "";
    const project = enabled
      ? env.DEMO_APPWRITE_PROJECT_ID
      : env.APPWRITE_FUNCTION_PROJECT_ID || env.APPWRITE_PROJECT_ID;
    if (
      enabled &&
      (!project || project === (env.APPWRITE_PROJECT_ID || "learnsim"))
    )
      throw new ServiceError(
        "DEMO_ISOLATION_REQUIRED",
        "A separate Appwrite demo project is required.",
        503,
      );
    const databaseId = env[prefix + "APPWRITE_DATABASE_ID"];
    const tableId = env[prefix + "APPWRITE_STATE_TABLE_ID"];
    if (!databaseId || !tableId)
      throw new ServiceError(
        "PRIVATE_STORAGE_REQUIRED",
        "Configure the private runtime database and table before enabling cloud authoring.",
        503,
      );
    store = new AppwriteStateStore({
      tables,
      databaseId,
      tableId,
      transactionsConfirmed:
        env.LEARNSIM_APPWRITE_TRANSACTIONS_CONFIRMED === "true",
    });
  }
  if (!store) {
    const root = enabled
      ? env.LEARNSIM_DEMO_DATA_ROOT || path.join(__dirname, "../data/demo")
      : env.LEARNSIM_PRIVATE_DATA_ROOT ||
        path.join(__dirname, "../data/private");
    if (
      enabled &&
      env.LEARNSIM_PRIVATE_DATA_ROOT &&
      path.resolve(root) === path.resolve(env.LEARNSIM_PRIVATE_DATA_ROOT)
    )
      throw new ServiceError(
        "DEMO_ISOLATION_REQUIRED",
        "Demo and production storage roots must be different.",
        503,
      );
    store = new FileStateStore(root);
  }
  const broker = new DemoBroker({
    store,
    enabled,
    sessionHours: env.LEARNSIM_DEMO_SESSION_HOURS || 8,
    aiEnabled: demoAIEnabled,
    aiConfigured,
  });
  const budget = new BudgetService({
    store,
    runLimit: env.LEARNSIM_AI_CALLS_PER_RUN,
    ipLimit: env.LEARNSIM_AI_CALLS_PER_IP,
    eventLimit: env.LEARNSIM_AI_CALLS_PER_EVENT,
  });
  const lessons = new LessonService({ store, shareHours: 24 });
  const generation = new GenerationService({
    budget,
    ...(callModel ? { callModel } : {}),
    ...(generate ? { generate } : {}),
    aiConfigured,
    demoAIEnabled,
  });
  return {
    store,
    broker,
    budget,
    lessons,
    generation,
    demoEnabled: enabled,
    environment: enabled ? "demo" : "production",
    appwrite,
  };
}

module.exports = { createRuntime };
