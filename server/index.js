const express = require("express");
const morgan = require("morgan");
const path = require("node:path");

const { installPublicBoundary } = require("./public-boundary");
const { workspaceSessionMiddleware } = require("./workspace-session");
const { workspaceCookieSecret } = require("./workspace-secret");
const { createStageIdentityVerifier } = require("./stage-identity");
const { registerShareRoutes } = require("./shareRoutes");
const { registerProgressRoutes } = require("./progressRoutes");
const { createRuntime } = require("./runtime-factory");
const { registerRuntimeRoutes } = require("./runtime-routes");
const { capabilities } = require("./assignment-service");
const {
  APPWRITE_ENDPOINT,
  APPWRITE_PROJECT_ID,
  DATABASE_ID,
  VERIFY_FUNCTION_ID,
  syncUserProfile,
  loginUser,
  loginTeacher,
  registerUser,
} = require("./appwrite-sync");
const { createAppwriteSessionHandlers } = require("./appwrite-session-route");
const { createCloudSyncHandlers } = require("./cloud-sync-route");

function createApp(options = {}) {
  const app = express();
  const runtime = options.runtime || createRuntime();
  const workspaceRoot =
    options.workspaceRoot ||
    (runtime.demoEnabled
      ? path.join(
          process.env.LEARNSIM_DEMO_DATA_ROOT ||
            path.join(__dirname, "../data/demo"),
          "workspaces",
        )
      : process.env.LEARNSIM_DATA_ROOT ||
        path.join(__dirname, "../data/workspaces"));
  const secureCookies = process.env.LEARNSIM_SECURE_COOKIES === "true";
  if (process.env.NODE_ENV === "production" && !secureCookies)
    throw new Error(
      "Production Express requires LEARNSIM_SECURE_COOKIES=true and HTTPS.",
    );
  const sharesRoot =
    process.env.LEARNSIM_SHARES_ROOT || path.join(__dirname, "../data/shares");

  installPublicBoundary(app);
  app.use("/api/progress", express.json({ limit: "300kb" }));
  app.use(express.json({ limit: "100kb" }));
  morgan.token("safe-url", (req) =>
    req.originalUrl
      .split("?")[0]
      .replace(
        /(\/api\/share\/|\/share\/|\/api\/teacher\/drafts\/)[^/]+/g,
        "$1:id",
      ),
  );
  if (!options.quiet)
    app.use(
      morgan(
        ":method :safe-url :status :response-time ms - :res[content-length]",
      ),
    );

  const verifyIdentity =
    options.verifyIdentity || createStageIdentityVerifier();
  const sessionIdentity = workspaceSessionMiddleware({
    verifyIdentity,
    secret: workspaceCookieSecret(workspaceRoot),
    secureCookies,
    demoBroker: runtime.broker,
    environment: runtime.environment,
  });

  app.get("/api/session", sessionIdentity, (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      ready: true,
      verified: req.workspace.verified,
      identity: req.workspace.tenantId,
    });
  });

  app.get("/api/config", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({
      endpoint: APPWRITE_ENDPOINT,
      projectId: APPWRITE_PROJECT_ID,
      databaseId: DATABASE_ID,
      functionId: VERIFY_FUNCTION_ID,
      enabled:
        !runtime.demoEnabled &&
        Boolean(APPWRITE_ENDPOINT && APPWRITE_PROJECT_ID),
      demoEnabled: runtime.demoEnabled,
      transport: "express",
      profileId: require("../client/js/product-profile").PROFILE_ID,
    });
  });

  app.get("/api/health", (req, res) => {
    res.json({
      status: "online",
      platform: "LearnSim",
      version: require("./release-version"),
    });
  });

  app.get("/api/version", (req, res) => {
    res.json({ version: require("./release-version") });
  });

  // Progress & Deterministic Verification Routes
  registerProgressRoutes(app, {
    root: workspaceRoot,
    identity: sessionIdentity,
  });

  // Teacher Activities & Student Experiment Share Routes (registered before static)
  registerShareRoutes(app, {
    root: sharesRoot,
    identity: sessionIdentity,
    service: runtime.lessons,
  });

  // Capability discovery is public and contains no secrets or account data.
  app.get("/api/capabilities", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(capabilities());
  });

  registerRuntimeRoutes(app, {
    runtime,
    identity: sessionIdentity,
    secureCookies,
  });

  // Demo mode never authenticates against production accounts or syncs demo work.
  app.use("/api/appwrite", (req, res, next) =>
    runtime.demoEnabled
      ? res.status(403).json({
          success: false,
          error:
            "Production account services are disabled in this isolated demo.",
        })
      : next(),
  );

  // Appwrite Auth & Cloud Sync Routes
  const appwriteSessions = createAppwriteSessionHandlers({
    loginPublic: loginUser,
  });
  const cloudSyncHandlers = createCloudSyncHandlers({
    syncUserProfile,
    verifyIdentity,
  });

  app.post("/api/appwrite/connect-account", async (req, res) => {
    const { email, password, name } = req.body || {};
    if (
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      password.length < 8
    ) {
      return res.status(400).json({
        success: false,
        error: "Valid email and password (min 8 chars) are required.",
      });
    }
    const result = await registerUser({ email: email.trim(), password, name });
    if (!result.success) {
      return res
        .status(result.code === 409 ? 409 : 400)
        .json({ success: false, error: result.error });
    }
    const cookieName = "a_session_" + APPWRITE_PROJECT_ID;
    const prefix = cookieName + "=";
    if (result.sessionCookie?.startsWith(prefix)) {
      res.cookie(
        cookieName,
        decodeURIComponent(result.sessionCookie.slice(prefix.length)),
        {
          httpOnly: true,
          secure: process.env.LEARNSIM_SECURE_COOKIES === "true",
          sameSite: "strict",
          path: "/",
        },
      );
    }
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, user: result.user });
  });

  app.post("/api/appwrite/login", appwriteSessions.login);
  app.post("/api/appwrite/teacher-login", async (req, res) => {
    const { username, password } = req.body || {};
    const result = await loginTeacher({ username, password });
    if (!result.success) {
      return res
        .status(result.status || 401)
        .json({ success: false, error: result.error });
    }
    const cookieName = "a_session_" + APPWRITE_PROJECT_ID;
    const prefix = cookieName + "=";
    if (result.sessionCookie?.startsWith(prefix)) {
      res.cookie(
        cookieName,
        decodeURIComponent(result.sessionCookie.slice(prefix.length)),
        {
          httpOnly: true,
          secure: process.env.LEARNSIM_SECURE_COOKIES === "true",
          sameSite: "strict",
          path: "/",
        },
      );
    }
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, user: result.user });
  });
  app.get("/api/appwrite/session", appwriteSessions.current);
  app.post("/api/appwrite/token", appwriteSessions.token);
  app.post("/api/appwrite/logout", appwriteSessions.logout);
  app.post("/api/appwrite/sync-profile", cloudSyncHandlers.profile);

  // No-cache header for dynamic client iteration
  app.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    next();
  });

  app.get("/teacher", (req, res) => {
    res.sendFile(path.join(__dirname, "../client/teacher.html"));
  });

  app.use(
    "/.well-known",
    express.static(path.join(__dirname, "../client/.well-known")),
  );
  app.use(express.static(path.join(__dirname, "../client")));

  app.use((error, _req, res, _next) => {
    const tooLarge = error?.type === "entity.too.large";
    const malformed = error?.type === "entity.parse.failed";
    res.status(tooLarge ? 413 : malformed ? 400 : 503).json({
      success: false,
      code: tooLarge
        ? "BODY_TOO_LARGE"
        : malformed
          ? "INVALID_JSON"
          : "SERVICE_UNAVAILABLE",
      error: tooLarge
        ? "Request body exceeds the size limit."
        : malformed
          ? "Provide a valid JSON request body."
          : "The request could not be completed. Please retry.",
    });
  });

  return app;
}

const app = createApp();
if (require.main === module) {
  const PORT = Number(process.env.PORT) || 18900;
  const httpServer = app.listen(PORT, process.env.HOST || "0.0.0.0", () => {
    console.log(
      `⚡ LearnSim Physics Discovery Lab listening on http://localhost:${PORT}`,
    );
  });

  let shuttingDown = false;
  function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    httpServer.close(() => process.exit(0));
    httpServer.closeIdleConnections?.();
  }
  process.once("SIGTERM", shutdown);
  process.once("SIGINT", shutdown);
}

module.exports = { app, createApp };
