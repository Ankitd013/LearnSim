"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { ServiceError, withDeadline } = require("./service-errors");

const emptyState = () => ({
  schemaVersion: 1,
  sessions: {},
  drafts: {},
  shares: {},
  quota: { event: 0, runs: {}, ips: {}, reservations: {} },
  writes: {},
  loginAttempts: {},
});
const clone = (value) => JSON.parse(JSON.stringify(value));
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Transactions must be synchronous/pure. Never call a provider while holding a lock. */
class FileStateStore {
  constructor(root, { lockTimeoutMs = 5000, maxBytes = 4000000 } = {}) {
    fs.mkdirSync(root, { recursive: true, mode: 0o700 });
    this.root = fs.realpathSync(root);
    this.file = path.join(this.root, "private-state.json");
    this.lock = path.join(this.root, "state.lock");
    this.lockTimeoutMs = lockTimeoutMs;
    this.maxBytes = maxBytes;
  }

  async transaction(change) {
    const deadline = Date.now() + this.lockTimeoutMs;
    let fd;
    while (fd === undefined) {
      try {
        fd = fs.openSync(this.lock, "wx", 0o600);
      } catch (error) {
        if (error.code !== "EEXIST")
          throw new ServiceError(
            "STORAGE_UNAVAILABLE",
            "Private lesson storage is unavailable.",
            503,
          );
        if (Date.now() >= deadline)
          throw new ServiceError(
            "STORAGE_BUSY",
            "Private lesson storage is busy. Please retry.",
            503,
          );
        await pause(10 + Math.floor(Math.random() * 15));
      }
    }
    // A crashed process leaves a lock and therefore fails closed. The offline recovery
    // script verifies that the recorded process is gone before removing that lock.
    fs.writeFileSync(
      fd,
      JSON.stringify({ pid: process.pid, createdAt: new Date().toISOString() }),
    );
    try {
      let state;
      try {
        state = JSON.parse(fs.readFileSync(this.file, "utf8"));
      } catch (error) {
        if (error.code === "ENOENT") state = emptyState();
        else
          throw new ServiceError(
            "STORAGE_INVALID",
            "Private storage needs administrator recovery.",
            503,
          );
      }
      const result = change(state);
      if (result && typeof result.then === "function")
        throw new Error(
          "State transactions must not perform asynchronous work.",
        );
      const bytes = JSON.stringify(state);
      if (Buffer.byteLength(bytes) > this.maxBytes)
        throw new ServiceError(
          "STORAGE_FULL",
          "Demo storage is full. Existing work has been preserved.",
          507,
        );
      const temp = path.join(
        this.root,
        ".state-" + crypto.randomBytes(12).toString("hex"),
      );
      try {
        const out = fs.openSync(temp, "wx", 0o600);
        try {
          fs.writeFileSync(out, bytes);
          fs.fsyncSync(out);
        } finally {
          fs.closeSync(out);
        }
        fs.renameSync(temp, this.file);
      } finally {
        try {
          fs.unlinkSync(temp);
        } catch {
          /* renamed or not created */
        }
      }
      return clone(result === undefined ? null : result);
    } finally {
      fs.closeSync(fd);
      fs.unlinkSync(this.lock);
    }
  }
}

class MemoryStateStore {
  constructor() {
    this.state = emptyState();
    this.queue = Promise.resolve();
  }
  transaction(change) {
    const work = this.queue.then(() => {
      const draft = clone(this.state);
      const result = change(draft);
      if (result && typeof result.then === "function")
        throw new Error("State transactions must be synchronous.");
      this.state = draft;
      return clone(result === undefined ? null : result);
    });
    this.queue = work.catch(() => {});
    return work;
  }
}

/** Dedicated private row; optimistic Appwrite transactions serialize reservations.
 * Bootstrap creates the row. Missing tables/features never fall back to memory.
 */
class AppwriteStateStore {
  constructor({
    tables,
    databaseId,
    tableId = "private_runtime",
    rowId = "runtime_state",
    transactionsConfirmed = false,
  }) {
    if (
      !transactionsConfirmed ||
      !tables ||
      ![
        "createTransaction",
        "updateTransaction",
        "getTable",
        "getRow",
        "updateRow",
      ].every((key) => typeof tables[key] === "function")
    ) {
      throw new ServiceError(
        "ATOMIC_STORAGE_REQUIRED",
        "Appwrite transactional storage must be configured and verified before enabling this service.",
        503,
      );
    }
    Object.assign(this, { tables, databaseId, tableId, rowId });
  }
  async transaction(change) {
    for (let attempt = 0; attempt < 5; attempt++) {
      let transactionId;
      let step = "getTable";
      try {
        if (!this.privacyChecked) {
          const table = await withDeadline(
            this.tables.getTable({
              databaseId: this.databaseId,
              tableId: this.tableId,
            }),
          );
          if (
            !Array.isArray(table.$permissions) ||
            table.$permissions.length ||
            table.rowSecurity !== true
          )
            throw new ServiceError(
              "PRIVATE_STORAGE_REQUIRED",
              "The runtime table must have no client permissions and row security enabled.",
              503,
            );
          this.privacyChecked = true;
        }
        step = "createTransaction";
        const tx = await withDeadline(
          this.tables.createTransaction({ ttl: 60 }),
        );
        transactionId = tx.$id;
        const location = {
          databaseId: this.databaseId,
          tableId: this.tableId,
          rowId: this.rowId,
          transactionId,
        };
        step = "getRow";
        const row = await withDeadline(this.tables.getRow(location));
        if (!Array.isArray(row.$permissions) || row.$permissions.length)
          throw new ServiceError(
            "PRIVATE_STORAGE_REQUIRED",
            "The private runtime row must not grant client permissions.",
            503,
          );
        step = "applyChange";
        const originalJson = row.payloadJson;
        const state = JSON.parse(originalJson);
        const result = change(state);
        if (result && typeof result.then === "function")
          throw new Error("State transactions must be synchronous.");
        const payloadJson = JSON.stringify(state);
        if (payloadJson !== originalJson) {
          if (Buffer.byteLength(payloadJson) > 1000000)
            throw new ServiceError(
              "STORAGE_FULL",
              "Demo storage is full. Existing work has been preserved.",
              507,
            );
          step = "updateRow";
          await withDeadline(
            this.tables.updateRow({ ...location, data: { payloadJson } }),
          );
          step = "commit";
          await withDeadline(
            this.tables.updateTransaction({ transactionId, commit: true }),
          );
        } else {
          step = "rollbackReadOnly";
          await withDeadline(
            this.tables.updateTransaction({ transactionId, rollback: true }),
          );
          transactionId = null;
        }
        return clone(result === undefined ? null : result);
      } catch (error) {
        if (transactionId)
          await withDeadline(
            this.tables.updateTransaction({ transactionId, rollback: true }),
            2000,
          ).catch(() => {});
        if (error instanceof ServiceError) throw error;
        if (Number(error.code) === 409 && attempt < 4) {
          await pause(10 * (attempt + 1));
          continue;
        }
        throw new ServiceError(
          "ATOMIC_STORAGE_UNAVAILABLE",
          "The private transactional store is unavailable. No AI request was authorized.",
          503,
          {
            debugMeta: `step=${step};code=${String(error?.code || "")};type=${String(error?.type || "")};msg=${String(error?.message || "").slice(0, 180)}`,
          },
        );
      }
    }
  }
}

module.exports = {
  FileStateStore,
  MemoryStateStore,
  AppwriteStateStore,
  emptyState,
};
