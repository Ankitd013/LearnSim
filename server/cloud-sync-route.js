const { createStageIdentityVerifier } = require("./stage-identity");

function createCloudSyncHandlers({
  syncUserProfile,
  verifyIdentity = createStageIdentityVerifier(),
}) {
  async function profile(req, res) {
    try {
      if (!req.headers.authorization) {
        return res
          .status(401)
          .json({ success: false, error: "Sign in to sync cloud progress." });
      }
      const identity = await verifyIdentity(req);
      const body = req.body;
      if (!body || typeof body !== "object" || Array.isArray(body)) {
        return res
          .status(400)
          .json({ success: false, error: "Provide a sync object." });
      }
      if (body.userId && body.userId !== identity.userId) {
        return res.status(403).json({
          success: false,
          error: "Cloud data must belong to the current account.",
        });
      }
      if (
        (body.progress !== undefined &&
          body.progress !== null &&
          !Array.isArray(body.progress)) ||
        (body.preferences !== undefined &&
          body.preferences !== null &&
          (typeof body.preferences !== "object" ||
            Array.isArray(body.preferences)))
      ) {
        return res.status(400).json({
          success: false,
          error: "Invalid profile progress or preferences.",
        });
      }
      for (const field of ["email", "displayName"]) {
        if (
          body[field] !== undefined &&
          body[field] !== null &&
          typeof body[field] !== "string"
        ) {
          return res
            .status(400)
            .json({ success: false, error: "Invalid profile " + field + "." });
        }
      }
      const result = await syncUserProfile(
        { ...body, userId: identity.userId },
        req.headers.authorization,
      );
      res.setHeader("Cache-Control", "no-store");
      res.status(result.success ? 200 : 502).json(result);
    } catch (error) {
      res.status(error.status || 503).json({
        success: false,
        error: "Cloud progress could not be synced. Sign in again or retry.",
      });
    }
  }

  return { profile };
}

module.exports = { createCloudSyncHandlers };
