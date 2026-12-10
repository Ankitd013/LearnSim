const { rateLimit } = require("express-rate-limit");

const accountRoutes = new Set(
  [
    "session",
    "login",
    "teacher-login",
    "token",
    "logout",
    "connect-account",
    "sync-profile",
    "progress",
  ].map((route) => "/api/appwrite/" + route),
);

function installPublicBoundary(app) {
  app.disable("x-powered-by");
  // Forwarded IPs are untrusted unless an administrator names verified proxies.
  // A missing proxy configuration shares a conservative IP bucket, never expands it.
  app.set(
    "trust proxy",
    process.env.LEARNSIM_TRUST_PROXY
      ? process.env.LEARNSIM_TRUST_PROXY.split(",").map((value) => value.trim())
      : false,
  );

  app.use(
    "/api",
    rateLimit({
      windowMs: 60000,
      limit: 600,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: { error: "Too many requests. Wait a minute and retry." },
    }),
  );

  app.use(
    "/api/appwrite",
    rateLimit({
      windowMs: 60000,
      limit: 30,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: { error: "Too many account requests. Wait a minute and retry." },
    }),
  );

  app.use((req, res, next) => {
    res.setHeader("X-LearnSim-Release", require("./release-version"));
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader(
      "Content-Security-Policy",
      "frame-ancestors 'self'; object-src 'none'; base-uri 'self'",
    );

    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.headers.origin
    ) {
      try {
        const expectedOrigin =
          process.env.LEARNSIM_PUBLIC_ORIGIN ||
          req.protocol + "://" + req.headers.host;
        if (
          new URL(req.headers.origin).origin !== new URL(expectedOrigin).origin
        ) {
          return res
            .status(403)
            .json({ error: "Cross-origin writes are not allowed." });
        }
      } catch {
        return res.status(403).json({ error: "Invalid request origin." });
      }
    }

    const url = new URL(req.url, "http://learnsim.invalid");
    const pathname = url.pathname.replace(/\/+$/, "").toLowerCase();
    if (pathname.startsWith("/api/appwrite/") && !accountRoutes.has(pathname)) {
      return res.status(410).json({ error: "This endpoint is not available." });
    }
    next();
  });
}

module.exports = { installPublicBoundary };
