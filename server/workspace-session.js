const crypto = require("node:crypto");
const { createStageIdentityVerifier } = require("./stage-identity");
const { demoToken } = require("./demo-broker");
const { normalizePrincipal } = require("./access-policy");

function workspaceSessionMiddleware({
  secret,
  verifyIdentity = createStageIdentityVerifier(),
  secureCookies = false,
  demoBroker = null,
  environment = "production",
}) {
  if (!Buffer.isBuffer(secret) || secret.length < 32) {
    throw new Error("Workspace cookie secret must be at least 32 bytes.");
  }
  const signature = (id) =>
    crypto.createHmac("sha256", secret).update(id).digest("hex");

  return async (req, res, next) => {
    try {
      let identity;
      const demo = demoToken(req);
      if (demo && demoBroker) {
        identity = await demoBroker.authenticate(demo);
      } else if (req.headers.authorization) {
        if (demoBroker?.enabled)
          throw Object.assign(
            new Error(
              "Production account authentication is disabled in this isolated demo. Use the demo broker.",
            ),
            { status: 403 },
          );
        const verified = await verifyIdentity(req);
        identity = {
          ...verified,
          tenantId: verified.userId,
          verified: verified.verified !== false,
          isTeacher: Boolean(verified.isTeacher),
        };
      } else {
        const cookies = String(req.headers.cookie || "")
          .split(";")
          .map((s) => s.trim());
        const raw =
          cookies
            .find((s) => s.startsWith("learnsim_workspace="))
            ?.slice("learnsim_workspace=".length) || "";
        const [candidate, provided] = raw.split(".");
        let id;
        if (
          /^[a-f0-9]{32}$/.test(candidate || "") &&
          /^[a-f0-9]{64}$/.test(provided || "") &&
          crypto.timingSafeEqual(
            Buffer.from(provided, "hex"),
            Buffer.from(signature(candidate), "hex"),
          )
        ) {
          id = candidate;
        } else {
          id = crypto.randomBytes(16).toString("hex");
          res.append(
            "Set-Cookie",
            `learnsim_workspace=${id}.${signature(id)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${
              secureCookies ? "; Secure" : ""
            }`,
          );
        }
        identity = {
          owner: crypto
            .createHash("sha256")
            .update("guest\0" + id)
            .digest("hex"),
          tenantId: "guest_" + id,
          verified: false,
        };
      }
      req.workspace = normalizePrincipal(identity, { environment });
      next();
    } catch (error) {
      res
        .status(error.statusCode || error.status || 503)
        .json({
          success: false,
          code: error.code || "SESSION_UNAVAILABLE",
          error:
            error.statusCode || error.status
              ? error.message
              : "Your session could not be verified. Please sign in again.",
        });
    }
  };
}

module.exports = { workspaceSessionMiddleware };
