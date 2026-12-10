/** Local crash recovery only. Does not alter lessons, sessions or budgets. */
const fs = require("node:fs");
const path = require("node:path");
const root = process.argv.find((arg) => arg.startsWith("--root="))?.slice(7);
if (!root)
  throw new Error(
    "Pass --root=<private runtime directory>. Use --apply only after stopping LearnSim.",
  );
const file = path.join(path.resolve(root), "state.lock");
if (!fs.existsSync(file)) {
  console.log("No private runtime lock exists.");
  process.exit(0);
}
const lock = JSON.parse(fs.readFileSync(file, "utf8"));
if (!Number.isInteger(lock.pid) || lock.pid <= 0)
  throw new Error("Lock metadata is invalid; inspect it manually.");
let alive = true;
try {
  process.kill(lock.pid, 0);
} catch (error) {
  if (error.code === "ESRCH") alive = false;
}
if (alive)
  throw new Error(
    "The recorded process is still alive or cannot be checked. Stop it before recovery.",
  );
if (!process.argv.includes("--apply"))
  console.log(
    "Offline recovery plan: the recorded process is absent; --apply removes only state.lock, preserving all data and quota counters.",
  );
else {
  fs.unlinkSync(file);
  console.log(
    "Removed the abandoned local lock. Runtime state and all budgets were preserved.",
  );
}
