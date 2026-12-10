/** Cross-platform local demo launcher. Never edits the owner's configuration. */
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const root = path.resolve(__dirname, "..");
for (const name of [".env", ".env.local"]) {
  const file = path.join(root, name);
  if (fs.existsSync(file)) process.loadEnvFile(file);
}
const env = {
  ...process.env,
  LEARNSIM_DEMO_ENABLED: "true",
  NODE_ENV: "development",
  HOST: "127.0.0.1",
  LEARNSIM_SECURE_COOKIES: "false",
  LEARNSIM_TRUST_PROXY: "",
  LEARNSIM_PUBLIC_ORIGIN: "",
};
// Provider access is opt-in; a public judge login never enables paid AI implicitly.
env.LEARNSIM_DEMO_AI_ENABLED =
  process.env.LEARNSIM_DEMO_AI_ENABLED === "true" ? "true" : "false";
console.log(
  "LearnSim judge demo: http://" + env.HOST + ":" + (env.PORT || "18900"),
);
const child = spawn(process.execPath, [path.join(root, "server/index.js")], {
  env,
  cwd: root,
  stdio: "inherit",
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));
child.on("error", (error) => {
  console.error("Could not start LearnSim:", error.message);
  process.exitCode = 1;
});
child.on("exit", (code) => {
  process.exitCode = code || 0;
});
