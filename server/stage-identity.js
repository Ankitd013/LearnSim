const crypto = require("node:crypto");

function createStageIdentityVerifier({
  endpoint = process.env.APPWRITE_ENDPOINT || "https://api.clawiz.com/v1",
  project = process.env.APPWRITE_PROJECT_ID || "learnsim",
  makeAccount,
  fetchImpl = fetch,
} = {}) {
  return async (req) => {
    const authorization = req.headers.authorization || "";
    const match = /^Bearer ([^\s]+)$/.exec(authorization);
    if (!match) {
      const error = new Error(
        "Connect your account to access synced resources.",
      );
      error.status = 401;
      throw error;
    }
    try {
      let user;
      if (makeAccount) user = await makeAccount(match[1]).get();
      else {
        const response = await fetchImpl(
          endpoint.replace(/\/$/, "") + "/account",
          {
            headers: {
              "X-Appwrite-Project": project,
              "X-Appwrite-JWT": match[1],
            },
            signal: AbortSignal.timeout(8000),
          },
        );
        if (!response.ok)
          throw Object.assign(new Error("Account identity unavailable."), {
            code: response.status,
          });
        user = await response.json();
      }
      if (!user || typeof user.$id !== "string" || !user.$id) {
        throw new Error("Missing verified account identity.");
      }
      const labels = Array.isArray(user.labels) ? user.labels : [];
      const emailVerified = Boolean(user.emailVerification);
      return {
        userId: user.$id,
        name:
          typeof user.name === "string"
            ? user.name.slice(0, 80)
            : "Verified Teacher",
        owner: crypto
          .createHash("sha256")
          .update(project + "\0" + user.$id)
          .digest("hex"),
        verified: emailVerified,
        labels,
        isTeacher: Boolean(emailVerified && labels.includes("teacher")),
      };
    } catch (cause) {
      const error = new Error(
        "Your account session could not be verified. Sign in again and retry.",
      );
      error.status = cause.code === 401 || cause.code === 403 ? 401 : 503;
      throw error;
    }
  };
}

module.exports = { createStageIdentityVerifier };
