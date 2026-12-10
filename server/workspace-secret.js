const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
function workspaceCookieSecret(directory) {
  fs.mkdirSync(directory, { recursive: true });
  const filename = path.join(directory, ".cookie-secret");
  try {
    fs.writeFileSync(filename, crypto.randomBytes(32), {
      flag: "wx",
      mode: 0o600,
    });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
  }
  if (fs.lstatSync(filename).isSymbolicLink())
    throw new Error("Workspace secret cannot be a link.");
  const secret = fs.readFileSync(filename);
  if (secret.length !== 32) throw new Error("Invalid workspace cookie secret.");
  return secret;
}
module.exports = { workspaceCookieSecret };
